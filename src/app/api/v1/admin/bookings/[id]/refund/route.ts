import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { createRazorpayRefund } from "@/server/payments/razorpay";
import {
  allocateRefundAcrossCapturedPayments,
  computeBookingPaymentSummary,
  roundCurrency,
} from "@/server/payments/accounting";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { dispatchNotificationSafe } from "@/server/utils/notify-safe";
import { recordForensicEvent } from "@/server/logging/forensic";

/**
 * POST /api/v1/admin/bookings/[id]/refund
 * Triggers a Razorpay gateway refund (for live Razorpay pay_* payments) or records
 * a verified offline ledger refund (for Cash / POS / UPI / manual settlements).
 *
 * Required RBAC: BOOKINGS_MANAGE or PAYMENTS_MANAGE
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (
      !hasAdminPermission(admin, [
        ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
        ADMIN_PERMISSIONS.PAYMENTS_MANAGE,
      ])
    ) {
      return apiError("Forbidden: You lack permission to issue refunds.", 403);
    }

    const { id } = await context.params;
    const bookingId = parseInt(id, 10);
    if (isNaN(bookingId)) return apiError("Invalid booking ID.", 400);

    const body = await req.json().catch(() => ({}));
    const {
      refundAmount: inputRefundAmount,
      reason = "Admin triggered refund",
      cancelBooking = false,
      penaltyAmount = 0,
      refundChannel = "auto", // "auto" | "offline"
    } = body;

    const cleanReason = String(reason || "").trim() || "Admin triggered refund";

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        payments: {
          orderBy: { created_at: "asc" },
        },
      },
    });

    if (!booking || booking.deleted_at) {
      return apiError("Booking not found.", 404);
    }

    const paymentSummary = computeBookingPaymentSummary(
      booking.payments || [],
      Number(booking.total_amount || 0)
    );
    const refundableBalance = roundCurrency(paymentSummary.remainingRefundableBalance);

    if (paymentSummary.grossCaptured <= 0) {
      return apiError("Cannot issue refund: No captured payments found for this reservation.", 400);
    }

    if (refundableBalance <= 0) {
      return apiError(
        `Cannot issue refund: All captured funds (₹${paymentSummary.grossCaptured.toLocaleString("en-IN")}) have already been refunded.`,
        400
      );
    }

    const parsedInput =
      inputRefundAmount !== undefined && inputRefundAmount !== null && inputRefundAmount !== ""
        ? roundCurrency(Number(inputRefundAmount))
        : refundableBalance;

    if (!Number.isFinite(parsedInput) || parsedInput <= 0) {
      return apiError("Refund amount must be a positive number.", 400);
    }

    // Tolerate 1-paisa IEEE rounding variance
    if (parsedInput > roundCurrency(refundableBalance + 0.01)) {
      return apiError(
        `Refund amount (₹${parsedInput.toLocaleString("en-IN")}) exceeds available refundable balance of ₹${refundableBalance.toLocaleString("en-IN")}.`,
        400
      );
    }

    const refundAmount = Math.min(parsedInput, refundableBalance);

    const allocationResult = allocateRefundAcrossCapturedPayments(
      booking.payments || [],
      refundAmount
    );

    if (!allocationResult.ok) {
      return apiError(allocationResult.error, 400);
    }

    const processedChunks: Array<{
      refundId: string;
      amount: number;
      gateway: string;
      originalPaymentId: number;
      originalPaymentRef: string;
      mode: "razorpay" | "offline";
    }> = [];

    for (const chunk of allocationResult.allocations) {
      const ref = chunk.originalPaymentRef.trim();
      const gw = chunk.gateway.trim().toLowerCase();
      const isRealRazorpayPayment =
        refundChannel !== "offline" &&
        gw === "razorpay" &&
        ref.startsWith("pay_") &&
        !ref.startsWith("pay_sim_") &&
        !ref.startsWith("pay_test_");

      if (isRealRazorpayPayment) {
        try {
          const gatewayRefund = await createRazorpayRefund({
            paymentId: ref,
            amountInRupees: chunk.amount,
            notes: {
              bookingCode: booking.booking_code,
              bookingId: String(booking.id),
              admin: admin.username,
              adminId: String(admin.id),
              reason: cleanReason,
            },
          });

          processedChunks.push({
            refundId: gatewayRefund.id,
            amount: chunk.amount,
            gateway: "razorpay",
            originalPaymentId: chunk.capturedPaymentId,
            originalPaymentRef: ref,
            mode: "razorpay",
          });
        } catch (gatewayErr: any) {
          console.error("[AdminRefund:GatewayError] Razorpay refund failed:", gatewayErr);
          const detail =
            gatewayErr?.error?.description ||
            gatewayErr?.message ||
            "Unknown error from Razorpay gateway";
          return apiError(
            `Razorpay refund failed for payment ${ref} (₹${chunk.amount.toLocaleString("en-IN")}): ${detail}. You can switch to Manual / Offline Refund if this amount was returned directly via bank transfer/cash.`,
            502
          );
        }
      } else {
        const offlineGateway =
          gw === "cash" || gw === "admin_pos" || gw === "upi" ? gw : "offline";
        const offlineRefundId = `RFND_OFF_${Date.now()}_${chunk.capturedPaymentId}`;

        processedChunks.push({
          refundId: offlineRefundId,
          amount: chunk.amount,
          gateway: refundChannel === "offline" ? "offline" : offlineGateway,
          originalPaymentId: chunk.capturedPaymentId,
          originalPaymentRef: ref,
          mode: "offline",
        });
      }
    }

    const remainingBalance = Math.max(0, roundCurrency(refundableBalance - refundAmount));
    const shouldCancel = Boolean(cancelBooking);
    const primaryRefundId = processedChunks.map((c) => c.refundId).join(", ");

    await prisma.$transaction(async (tx) => {
      for (const chunk of processedChunks) {
        await tx.payment.create({
          data: {
            booking_id: bookingId,
            amount: chunk.amount,
            currency: "INR",
            status: "refunded",
            gateway: chunk.gateway,
            transaction_ref: chunk.refundId,
            payment_method: "refund",
            metadata: {
              initiated_by: "admin",
              admin_username: admin.username,
              admin_id: admin.id,
              reason: cleanReason,
              refund_mode: chunk.mode,
              original_payment_id: chunk.originalPaymentId,
              original_payment_ref: chunk.originalPaymentRef,
              gatewayRefundId: chunk.refundId,
              remaining_refundable_balance: remainingBalance,
              refunded_at: new Date().toISOString(),
            },
          },
        });
      }

      if (shouldCancel && booking.status !== "cancelled") {
        await tx.booking.update({
          where: { id: bookingId },
          data: { status: "cancelled" },
        });

        await tx.cancellation.upsert({
          where: { booking_id: bookingId },
          create: {
            booking_id: bookingId,
            reason: cleanReason,
            cancelled_by: "admin",
            refund_amount: refundAmount,
            penalty_amount: Number(penaltyAmount) || 0,
            processed_at: new Date(),
          },
          update: {
            reason: cleanReason,
            cancelled_by: "admin",
            refund_amount: roundCurrency(paymentSummary.completedRefunds + refundAmount),
            penalty_amount: Number(penaltyAmount) || 0,
            processed_at: new Date(),
          },
        });
      }

      await tx.bookingStatusHistory.create({
        data: {
          booking_id: bookingId,
          from_status: booking.status,
          to_status: shouldCancel ? "cancelled" : booking.status,
          changed_by_user_id: admin.id,
          changed_by_role: `admin (${admin.username})`,
          reason: `Admin refund of ₹${refundAmount.toLocaleString("en-IN")} processed (${primaryRefundId}). ${
            shouldCancel ? "Reservation cancelled. " : ""
          }Reason: ${cleanReason}`,
        },
      });

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "ADMIN_REFUND_PROCESSED",
          entity: "Booking",
          entity_id: bookingId,
          before_state: {
            status: booking.status,
            refundableBalance,
          },
          after_state: {
            status: shouldCancel ? "cancelled" : booking.status,
            refundAmount,
            remainingBalance,
            refundRefs: processedChunks.map((c) => c.refundId),
            refundModes: processedChunks.map((c) => c.mode),
            reason: cleanReason,
          },
        },
      });
    });

    recordForensicEvent({
      category: "PAYMENT",
      action: "ADMIN_REFUND_PROCESSED",
      actorType: "admin",
      actorId: admin.id,
      actorLabel: admin.username,
      entity: "Booking",
      entityId: bookingId,
      bookingCode: booking.booking_code,
      paymentRef: primaryRefundId,
      amount: refundAmount,
      summary: `Admin ${admin.username} refunded ₹${refundAmount} on ${booking.booking_code} (${primaryRefundId})`,
      meta: {
        remainingBalance,
        cancelled: shouldCancel,
        reason: cleanReason,
      },
    });

    dispatchNotificationSafe("notifyRefundUpdate", {
      customerId: booking.customer_id ?? undefined,
      customerName: booking.full_name || "Valued Customer",
      customerPhone: booking.phone || "",
      customerEmail: booking.email,
      bookingCode: booking.booking_code,
      amount: refundAmount,
      status: "refunded",
      refundRef: primaryRefundId,
      reason: cleanReason,
    });

    return apiSuccess({
      success: true,
      refundId: primaryRefundId,
      refundAmount,
      remainingBalance,
      bookingStatus: shouldCancel ? "cancelled" : booking.status,
      message: `Successfully processed refund of ₹${refundAmount.toLocaleString("en-IN")} (Ref: ${primaryRefundId}).`,
    });
  } catch (err: any) {
    console.error("[AdminRefund:Exception]", err);
    recordForensicEvent({
      category: "ERROR",
      severity: "critical",
      action: "ADMIN_REFUND_ERROR",
      summary: `Admin refund failed: ${err?.message || "Unknown error"}`,
      meta: { error: err?.message },
    });
    return apiError(err.message || "Failed to process admin refund.", 500);
  }
}
