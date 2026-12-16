import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { computeBookingPaymentSummary } from "@/server/payments/accounting";
import { dispatchNotificationSafe } from "@/server/utils/notify-safe";

/**
 * POST /api/v1/admin/payments/[id]/verify
 * Allows an authorized administrator (payments.manage) to independently verify or reject
 * a customer-submitted pending_verification payment (e.g., UPI UTR transfer).
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.PAYMENTS_MANAGE)) {
      return apiError("Forbidden: payments.manage permission required.", 403);
    }

    const { id } = await context.params;
    const paymentId = parseInt(id, 10);
    if (!Number.isSafeInteger(paymentId) || paymentId <= 0) {
      return apiError("Invalid payment ID.", 400);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return apiError("Invalid verification request payload.", 400);
    }

    const decision =
      body.decision === "reject" ? "reject" : body.decision === "approve" ? "approve" : null;
    if (!decision) {
      return apiError("Decision must be 'approve' or 'reject'.", 400);
    }

    if (
      (body.notes !== undefined && typeof body.notes !== "string") ||
      (body.evidenceRef !== undefined && typeof body.evidenceRef !== "string") ||
      (body.bankReference !== undefined && typeof body.bankReference !== "string")
    ) {
      return apiError("Invalid verification metadata fields: expected strings.", 400);
    }

    const notes = typeof body.notes === "string" ? body.notes.trim() : "";
    const evidenceRef =
      typeof body.evidenceRef === "string"
        ? body.evidenceRef.trim()
        : typeof body.bankReference === "string"
          ? body.bankReference.trim()
          : "";

    if (notes.length > 1000 || evidenceRef.length > 150) {
      return apiError("Verification notes or evidence reference exceeds allowed length.", 400);
    }

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        booking: {
          include: { payments: true },
        },
      },
    });

    if (!payment || !payment.booking) {
      return apiError("Payment record not found.", 404);
    }

    if (payment.status !== "pending_verification") {
      return apiError(
        `Payment cannot be verified from current status "${payment.status}".`,
        409
      );
    }

    if (decision === "approve") {
      if (payment.booking.deleted_at || payment.booking.status === "cancelled") {
        return apiError(
          "Cannot approve payment for a cancelled or deleted reservation.",
          400
        );
      }

      // Require independent verification notes and an external evidence reference (never approve on UTR alone)
      if (!evidenceRef || evidenceRef.length < 4) {
        return apiError(
          "An independent bank/settlement evidence reference (at least 4 characters) is required for approval.",
          400
        );
      }

      if (evidenceRef.toUpperCase() === payment.transaction_ref.trim().toUpperCase()) {
        return apiError(
          "Evidence reference must cite an independent bank/settlement verification record, not merely repeat the customer UTR.",
          400
        );
      }

      if (notes.length < 10 || notes.toUpperCase() === payment.transaction_ref.trim().toUpperCase()) {
        return apiError(
          "Meaningful verification notes (at least 10 characters) describing how the credit was independently verified are required.",
          400
        );
      }

      // Cross-check UTR uniqueness against all other payment records
      const duplicateOtherPayment = await prisma.payment.findFirst({
        where: {
          id: { not: payment.id },
          transaction_ref: payment.transaction_ref,
        },
      });
      if (duplicateOtherPayment) {
        return apiError(
          "Conflict: This UTR/transaction reference already exists on another payment record.",
          409
        );
      }
    }

    const targetStatus = decision === "approve" ? "captured" : "failed";
    const verifiedAt = new Date().toISOString();

    const result = await prisma.$transaction(async (tx) => {
      // Mandatory row lock on tbl_bookings(id) to serialize concurrent verification/refunds
      await tx.$queryRaw`SELECT id FROM tbl_bookings WHERE id = ${payment.booking_id} FOR UPDATE`;

      // Re-fetch inside transaction to prevent TOCTOU races on payment, booking, or remaining balance
      const currentPayment = await tx.payment.findUnique({
        where: { id: payment.id },
      });
      if (!currentPayment || currentPayment.status !== "pending_verification") {
        return { error: "Payment is no longer in pending_verification state.", status: 409 as const };
      }

      const currentBooking = await tx.booking.findUnique({
        where: { id: currentPayment.booking_id },
        include: { payments: true },
      });
      if (!currentBooking) {
        return { error: "Booking record not found.", status: 404 as const };
      }

      if (decision === "approve") {
        if (currentBooking.deleted_at || currentBooking.status === "cancelled") {
          return {
            error: "Cannot approve payment for a cancelled or deleted reservation.",
            status: 400 as const,
          };
        }

        const otherUtr = await tx.payment.findFirst({
          where: {
            id: { not: currentPayment.id },
            transaction_ref: currentPayment.transaction_ref,
          },
        });
        if (otherUtr) {
          return {
            error: "Conflict: This UTR/transaction reference already exists on another payment record.",
            status: 409 as const,
          };
        }

        const otherPayments = (currentBooking.payments || []).filter(
          (p) => p.id !== currentPayment.id
        );
        const remainingBalance = computeBookingPaymentSummary(
          otherPayments,
          currentBooking.total_amount
        ).outstandingBalance;
        const paymentAmount = Number(currentPayment.amount || 0);

        if (paymentAmount <= 0 || remainingBalance <= 0 || Math.abs(paymentAmount - remainingBalance) > 0.01) {
          return {
            error: `Payment amount (₹${paymentAmount.toLocaleString("en-IN")}) does not match remaining booking balance (₹${remainingBalance.toLocaleString("en-IN")}).`,
            status: 400 as const,
          };
        }
      }

      const safeExistingMeta =
        currentPayment.metadata &&
        typeof currentPayment.metadata === "object" &&
        !Array.isArray(currentPayment.metadata)
          ? (currentPayment.metadata as Record<string, unknown>)
          : {};

      const claim = await tx.payment.updateMany({
        where: {
          id: currentPayment.id,
          status: "pending_verification",
        },
        data: {
          status: targetStatus,
          metadata: {
            ...safeExistingMeta,
            verified_by_admin_id: admin.id,
            verified_by_admin_username: admin.username,
            verification_decision: decision,
            verification_notes: notes || undefined,
            evidence_ref: evidenceRef || undefined,
            verified_at: verifiedAt,
          },
        },
      });

      if (claim.count === 0) {
        return { error: "Payment verification state changed concurrently.", status: 409 as const };
      }

      if (decision === "approve" && currentBooking.status === "pending") {
        const bookingClaim = await tx.booking.updateMany({
          where: { id: currentBooking.id, status: "pending" },
          data: { status: "confirmed" },
        });
        if (bookingClaim.count > 0) {
          await tx.bookingStatusHistory.create({
            data: {
              booking_id: currentBooking.id,
              from_status: "pending",
              to_status: "confirmed",
              changed_by_user_id: admin.id,
              changed_by_role: `admin (${admin.username})`,
              reason: `UPI UTR ${currentPayment.transaction_ref} independently verified (Evidence: ${evidenceRef}).`,
            },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: decision === "approve" ? "ADMIN_UTR_PAYMENT_APPROVED" : "ADMIN_UTR_PAYMENT_REJECTED",
          entity: "Payment",
          entity_id: currentPayment.id,
          before_state: {
            status: "pending_verification",
            bookingStatus: currentBooking.status,
          },
          after_state: {
            status: targetStatus,
            decision,
            adminId: admin.id,
            adminUsername: admin.username,
            verifiedAt,
            evidenceRef: evidenceRef || null,
            notes: notes || null,
            transactionRef: currentPayment.transaction_ref,
          },
          ip_address: req.headers.get("x-forwarded-for") || "unknown",
          user_agent: req.headers.get("user-agent") || "unknown",
        },
      });

      return { error: null, status: 200 as const };
    });

    if (result.error) {
      return apiError(result.error, result.status);
    }

    if (decision === "approve") {
      dispatchNotificationSafe("notifyBookingConfirmed", {
        customerId: payment.booking.customer_id ?? undefined,
        customerName: payment.booking.full_name || "Valued Customer",
        customerEmail: payment.booking.email,
        customerPhone: payment.booking.phone || "",
        bookingCode: payment.booking.booking_code,
        carName: payment.booking.car_name || "Vehicle",
        startDate: payment.booking.start_date,
        endDate: payment.booking.end_date,
        totalAmount: Number(payment.amount || payment.booking.total_amount || 0),
        pickupLocation: payment.booking.pickup_location,
        bookingStatus: "confirmed",
        paymentStatus: "captured",
      });
    } else {
      dispatchNotificationSafe("notifyPaymentFailed", {
        customerId: payment.booking.customer_id ?? undefined,
        customerName: payment.booking.full_name || "Valued Customer",
        customerPhone: payment.booking.phone || "",
        customerEmail: payment.booking.email,
        bookingCode: payment.booking.booking_code,
        carName: payment.booking.car_name || "Vehicle",
        amount: Number(payment.amount || payment.booking.total_amount || 0),
        reason: notes || "Submitted UTR could not be reconciled against bank statement.",
        transactionRef: payment.transaction_ref,
      });
    }

    return apiSuccess(
      {
        paymentId: payment.id,
        status: targetStatus,
        bookingId: payment.booking_id,
        evidenceRef: evidenceRef || undefined,
      },
      decision === "approve"
        ? "Payment verified and booking confirmed."
        : "Pending payment verification rejected."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to verify payment", 500);
  }
}
