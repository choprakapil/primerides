import { NextRequest } from "next/server";
import { getCurrentCustomer } from "@/server/auth/customer";
import { cancelBookingForCustomer, validateCoupon } from "@/server/booking";
import { calculateGst } from "@/server/invoicing/gst";
import { getSiteSettings, getSiteSettingsAsync } from "@/server/settings";
import { recordCriticalAuditDb, recordForensicEvent } from "@/server/logging/forensic";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { prisma } from "@/server/db/client";

/**
 * PATCH /api/v1/bookings/[id]
 * Customer updates a pending reservation:
 * - Apply promo/coupon code
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const customer = await getCurrentCustomer(req);
    if (!customer) {
      return apiUnauthorized("Authentication required.");
    }

    const { id } = await context.params;
    const bookingId = parseInt(id, 10);
    if (isNaN(bookingId) || bookingId <= 0) {
      return apiError("Invalid booking ID.", 400);
    }

    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, customer_id: customer.id, deleted_at: null },
      include: { car: true, rental_plan: true, price_snapshot: true },
    });

    if (!booking) {
      return apiError("Booking not found.", 404);
    }

    if (booking.status !== "pending") {
      return apiError("Only pending reservations can be modified or discounted.", 400);
    }

    const body = await req.json().catch(() => ({}));
    const { couponCode, platform: bodyPlatform } = body;
    const rawPlatform = String(
      bodyPlatform || req.headers.get("x-client-platform") || "web"
    )
      .trim()
      .toLowerCase();
    const resolvedPlatform =
      rawPlatform === "android" || rawPlatform === "ios" ? rawPlatform : "web";

    if (couponCode && typeof couponCode === "string") {
      if (booking.coupon_id && booking.coupon_code === couponCode.trim().toUpperCase()) {
        return apiSuccess(booking, `Coupon ${booking.coupon_code} is already applied.`);
      }

      const rentalAmount = Number(booking.base_amount || 0);
      const chauffeurFee = Number(booking.chauffeur_fee || 0);
      const securityDeposit = Number(booking.security_deposit || 0);
      const grossAmount = rentalAmount + chauffeurFee;

      const couponRes = await validateCoupon(couponCode.trim(), grossAmount, {
        customerId: customer.id,
        phone: customer.phone,
        platform: resolvedPlatform,
      });

      if (!couponRes.valid || !couponRes.coupon) {
        return apiError(couponRes.error || "Invalid coupon code.", 400);
      }

      const siteSettings = await getSiteSettingsAsync().catch(() => getSiteSettings());
      const configuredGstRate =
        typeof siteSettings.gstRatePercentage === "number" ? siteSettings.gstRatePercentage : 18;
      const discountAmount = couponRes.discountAmount || 0;
      const gstBreakdown = calculateGst({
        rentalAmount,
        chauffeurFee,
        discountAmount,
        securityDeposit,
        isInterState: false,
        gstRateOverride: configuredGstRate,
      });

      const updated = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM tbl_bookings WHERE id = ${bookingId} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM tbl_coupons WHERE id = ${couponRes.coupon!.id} FOR UPDATE`;

        const freshBooking = await tx.booking.findUnique({
          where: { id: bookingId },
          include: { price_snapshot: true },
        });
        if (!freshBooking || freshBooking.status !== "pending") {
          throw new Error("Booking is no longer pending and cannot be discounted.");
        }

        const freshCoupon = await tx.coupon.findUnique({
          where: { id: couponRes.coupon!.id },
        });
        const now = new Date();
        if (
          !freshCoupon ||
          freshCoupon.deleted_at ||
          !freshCoupon.is_active ||
          (freshCoupon.valid_from && now < new Date(freshCoupon.valid_from)) ||
          (freshCoupon.valid_until && now > new Date(freshCoupon.valid_until)) ||
          (freshCoupon.usage_limit && freshCoupon.used_count >= freshCoupon.usage_limit)
        ) {
          throw new Error("This promo code is expired, inactive, or has reached its redemption limit.");
        }

        if (freshCoupon.new_users_only && freshBooking.coupon_id !== freshCoupon.id) {
          const priorCount = await tx.booking.count({
            where: {
              id: { not: bookingId },
              OR: [{ customer_id: customer.id }, ...(customer.phone ? [{ phone: customer.phone }] : [])],
              status: { notIn: ["cancelled", "expired"] },
            },
          });
          if (priorCount > 0) {
            throw new Error("This promo code is exclusively for first-time customers.");
          }
        }

        if (freshCoupon.per_user_limit && freshBooking.coupon_id !== freshCoupon.id) {
          const userUsedCount = await tx.booking.count({
            where: {
              coupon_id: freshCoupon.id,
              id: { not: bookingId },
              OR: [{ customer_id: customer.id }, ...(customer.phone ? [{ phone: customer.phone }] : [])],
              status: { notIn: ["cancelled", "expired"] },
            },
          });
          if (userUsedCount >= freshCoupon.per_user_limit) {
            throw new Error(`You have already used this promo code the maximum ${freshCoupon.per_user_limit} time(s).`);
          }
        }

        // If replacing a different previous coupon on the pending booking, decrement its used_count safely
        if (freshBooking.coupon_id && freshBooking.coupon_id !== freshCoupon.id) {
          await tx.coupon.updateMany({
            where: { id: freshBooking.coupon_id, used_count: { gt: 0 } },
            data: { used_count: { decrement: 1 } },
          });
        }

        if (freshBooking.coupon_id !== freshCoupon.id) {
          await tx.coupon.update({
            where: { id: freshCoupon.id },
            data: { used_count: { increment: 1 } },
          });
        }

        const existingSnap =
          freshBooking.price_snapshot?.snapshot_data &&
          typeof freshBooking.price_snapshot.snapshot_data === "object"
            ? { ...(freshBooking.price_snapshot.snapshot_data as Record<string, any>) }
            : {};
        const extraChargesList = Array.isArray(existingSnap.extraCharges)
          ? existingSnap.extraCharges
          : [];
        const existingExtraChargesTotal = extraChargesList.reduce(
          (sum: number, c: any) => sum + Number(c?.totalCharge || 0),
          0
        );
        const adjustedGrandTotal = Math.round((gstBreakdown.grandTotal + existingExtraChargesTotal) * 100) / 100;

        const existingPayments = await tx.payment.findMany({
          where: {
            booking_id: bookingId,
            payment_method: { not: "refund" },
            status: { in: ["successful", "captured", "authorized", "pending_verification"] },
          },
          select: { amount: true },
        });
        const settledOrPendingSum = existingPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
        if (settledOrPendingSum > adjustedGrandTotal + 0.01) {
          throw new Error(
            `Cannot apply this promo discount after ₹${settledOrPendingSum.toLocaleString("en-IN")} has already been paid or submitted for this booking.`
          );
        }

        const b = await tx.booking.update({
          where: { id: bookingId },
          data: {
            coupon_id: freshCoupon.id,
            coupon_code: freshCoupon.code,
            discount_amount: discountAmount,
            total_amount: adjustedGrandTotal,
          },
        });

        if (freshBooking.price_snapshot) {
          await tx.priceSnapshot.update({
            where: { id: freshBooking.price_snapshot.id },
            data: {
              coupon_code: freshCoupon.code,
              discount_amount: discountAmount,
              tax_amount: gstBreakdown.totalGst,
              total_calculated: adjustedGrandTotal,
              snapshot_data: {
                ...existingSnap,
                discountAmount,
                couponCode: freshCoupon.code,
                taxableAmount: gstBreakdown.taxableAmount,
                cgstAmount: gstBreakdown.cgstAmount,
                sgstAmount: gstBreakdown.sgstAmount,
                totalGst: gstBreakdown.totalGst,
                grandTotal: gstBreakdown.grandTotal,
              },
            },
          });
        }

        return b;
      });

      recordCriticalAuditDb({
        actorId: null,
        actorType: "customer",
        action: "BOOKING_COUPON_APPLIED",
        entity: "Booking",
        entityId: bookingId,
        afterState: { customerId: customer.id, coupon: couponRes.coupon.code, discountAmount, newTotal: gstBreakdown.grandTotal },
      });
      recordForensicEvent({
        category: "BOOKING",
        action: "BOOKING_COUPON_APPLIED",
        actorType: "customer",
        actorId: customer.id,
        bookingCode: updated.booking_code,
        amount: discountAmount,
        summary: `Applied coupon ${couponRes.coupon.code} (-₹${discountAmount}) to ${updated.booking_code}`,
      });

      return apiSuccess(
        updated,
        `Coupon ${couponRes.coupon.code} applied successfully! Saved ₹${discountAmount.toLocaleString("en-IN")}.`
      );
    }

    return apiError("No valid fields to update.", 400);
  } catch (err: any) {
    console.error("Update booking error:", err);
    return apiError(err.message || "Failed to update reservation.", 500);
  }
}

/**
 * DELETE /api/v1/bookings/[id]
 * Customer self-cancels a booking.
 * Restricted to `pending` and `confirmed` status only.
 */
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      return apiUnauthorized("Authentication required to cancel a reservation.");
    }

    const { id } = await context.params;
    const bookingId = parseInt(id, 10);
    if (isNaN(bookingId) || bookingId <= 0) {
      return apiError("Invalid booking ID.", 400);
    }

    const body = await req.json().catch(() => ({}));
    const reason = typeof body.reason === "string" ? body.reason.trim() : undefined;

    const result = await cancelBookingForCustomer(bookingId, customer.id, reason);

    if (!result.success) {
      return apiError(result.error || "Failed to cancel reservation.", result.statusCode || 400);
    }

    return apiSuccess(
      {
        booking_id: bookingId,
        status: "cancelled",
        refund_amount: result.refundAmount,
        penalty_amount: result.penaltyAmount,
        refund_policy_tier: result.refundPolicyTier,
        refund_gateway_ref: result.refundGatewayRef,
      },
      result.refundAmount && result.refundAmount > 0
        ? `Your reservation has been cancelled. A refund of ₹${result.refundAmount.toLocaleString("en-IN")} has been initiated to your original payment method.`
        : "Your reservation has been cancelled successfully."
    );
  } catch (err: any) {
    console.error("Cancel booking error:", err);
    return apiError(err.message || "Failed to cancel reservation.", 500);
  }
}
