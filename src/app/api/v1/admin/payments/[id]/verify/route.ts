import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, hasLocationAccess, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { computeBookingPaymentSummary } from "@/server/payments/accounting";
import { lockBookingForUpdate } from "@/server/payments/transaction-locks";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { dispatchNotificationSafe } from "@/server/utils/notify-safe";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, [ADMIN_PERMISSIONS.PAYMENTS_MANAGE, ADMIN_PERMISSIONS.BOOKINGS_MANAGE])) {
      return apiError("Forbidden: Missing payments.manage permission.", 403);
    }

    const { id } = await context.params;
    const paymentId = parseInt(id, 10);
    if (isNaN(paymentId)) return apiError("Invalid payment ID.", 400);

    const body = await req.json().catch(() => ({}));
    const decision = String(body.decision || "").trim().toLowerCase();
    const evidenceRef = String(body.evidenceRef || "").trim();
    const notes = String(body.notes || "").trim();

    if (decision !== "approve" && decision !== "reject") {
      return apiError("Decision must be either 'approve' or 'reject'.", 400);
    }

    if (decision === "approve") {
      if (evidenceRef.length < 4) {
        return apiError("Bank statement / settlement evidence reference (min 4 characters) is required.", 400);
      }
      if (notes.length < 10) {
        return apiError("Verification notes must be at least 10 characters.", 400);
      }
    }

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        booking: {
          include: {
            customer: true,
          },
        },
      },
    });

    if (!payment || !payment.booking) {
      return apiError("Payment record not found.", 404);
    }
    if (!hasLocationAccess(admin, payment.booking.location_id)) {
      return apiError("Forbidden: Payment belongs to a hub outside your assigned location scope.", 403);
    }

    if (payment.booking.status === "cancelled" || payment.booking.status === "expired") {
      return apiError(`Cannot verify payment for a ${payment.booking.status} booking.`, 400);
    }

    if (payment.status !== "pending_verification") {
      return apiError(`Payment #${paymentId} is already marked "${payment.status}".`, 400);
    }

    if (decision === "approve" && evidenceRef.toLowerCase() === String(payment.transaction_ref || "").trim().toLowerCase()) {
      return apiError("Bank evidence reference must come from your bank statement, not merely repeat the customer UTR.", 400);
    }

    const txResult = await prisma.$transaction(async (tx) => {
      await lockBookingForUpdate(tx, payment.booking_id);
      const lockedPayment = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!lockedPayment || lockedPayment.status !== "pending_verification") {
        throw Object.assign(new Error(`Payment #${paymentId} is already marked "${lockedPayment?.status || "unknown"}".`), { statusCode: 400 });
      }
      const freshBooking = await tx.booking.findUnique({ where: { id: payment.booking_id } });
      if (!freshBooking || freshBooking.deleted_at || freshBooking.status === "cancelled" || freshBooking.status === "expired") {
        throw Object.assign(new Error(`Booking has been ${freshBooking?.status || "removed"} and cannot be verified.`), { statusCode: 400 });
      }
      const lockedMeta =
        lockedPayment.metadata && typeof lockedPayment.metadata === "object" && !Array.isArray(lockedPayment.metadata)
          ? (lockedPayment.metadata as Record<string, unknown>)
          : {};

      const updatedPayment = await tx.payment.update({
        where: { id: paymentId },
        data: {
          status: decision === "approve" ? "captured" : "failed",
          metadata: {
            ...lockedMeta,
            verified_by_admin_id: admin.id,
            verified_by_username: admin.username,
            verification_decision: decision,
            bank_evidence_ref: evidenceRef || null,
            verification_notes: notes || null,
            verified_at: new Date().toISOString(),
          },
        },
      });

      const allPayments = await tx.payment.findMany({
        where: { booking_id: payment.booking_id },
      });
      const summary = computeBookingPaymentSummary(allPayments, Number(freshBooking.total_amount || 0));

      let nextBookingStatus = freshBooking.status;
      let becameConfirmed = false;

      if (decision === "approve" && freshBooking.status === "pending" && summary.isFullyPaid) {
        await tx.booking.update({
          where: { id: payment.booking_id },
          data: { status: "confirmed" },
        });
        nextBookingStatus = "confirmed";
        becameConfirmed = true;

        await tx.bookingStatusHistory.create({
          data: {
            booking_id: payment.booking_id,
            from_status: "pending",
            to_status: "confirmed",
            changed_by_user_id: admin.id,
            changed_by_role: `admin (${admin.username})`,
            reason: `UTR ${payment.transaction_ref} verified (${evidenceRef}); full balance received.`,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: decision === "approve" ? "UTR_PAYMENT_APPROVED" : "UTR_PAYMENT_REJECTED",
          entity: "Payment",
          entity_id: paymentId,
          before_state: { status: payment.status, bookingStatus: payment.booking.status },
          after_state: {
            status: updatedPayment.status,
            evidenceRef: evidenceRef || null,
            notes,
            isFullyPaid: summary.isFullyPaid,
            newBookingStatus: nextBookingStatus,
          },
        },
      });

      return { updatedPayment, summary, nextBookingStatus, becameConfirmed };
    });

    if (decision === "approve") {
      if (txResult.becameConfirmed || txResult.summary.isFullyPaid) {
        dispatchNotificationSafe("notifyBookingConfirmed", {
          customerId: payment.booking.customer_id ?? undefined,
          customerName: payment.booking.full_name || payment.booking.customer?.full_name || "Customer",
          customerEmail: payment.booking.email || payment.booking.customer?.email,
          customerPhone: payment.booking.phone || payment.booking.customer?.phone || "",
          bookingCode: payment.booking.booking_code,
          carName: payment.booking.car_name || "Vehicle",
          startDate: payment.booking.start_date,
          endDate: payment.booking.end_date,
          totalAmount: Number(payment.booking.total_amount || 0),
          pickupLocation: payment.booking.pickup_location,
          bookingStatus: txResult.nextBookingStatus,
          paymentStatus: "captured",
        });
      } else {
        dispatchNotificationSafe("notifyPaymentPending", {
          customerId: payment.booking.customer_id ?? undefined,
          customerName: payment.booking.full_name || payment.booking.customer?.full_name || "Customer",
          customerEmail: payment.booking.email || payment.booking.customer?.email,
          customerPhone: payment.booking.phone || payment.booking.customer?.phone || "",
          bookingCode: payment.booking.booking_code,
          carName: payment.booking.car_name || "Vehicle",
          startDate: payment.booking.start_date,
          endDate: payment.booking.end_date,
          amount: Number(payment.amount || 0),
          totalAmount: Number(payment.booking.total_amount || 0),
          pickupLocation: payment.booking.pickup_location,
          bookingStatus: txResult.nextBookingStatus,
          paymentStatus: "captured",
        method: payment.payment_method,
          transactionRef: payment.transaction_ref,
        });
      }
    } else {
      dispatchNotificationSafe("notifyPaymentFailed", {
        customerId: payment.booking.customer_id ?? undefined,
        customerName: payment.booking.full_name || payment.booking.customer?.full_name || "Customer",
        customerEmail: payment.booking.email || payment.booking.customer?.email,
        customerPhone: payment.booking.phone || payment.booking.customer?.phone || "",
        bookingCode: payment.booking.booking_code,
        carName: payment.booking.car_name || "Vehicle",
        amount: Number(payment.amount || 0),
        reason: notes || `UTR ${payment.transaction_ref} verification rejected by operations.`,
      });
    }

    return apiSuccess(
      {
        payment: txResult.updatedPayment,
        bookingStatus: txResult.nextBookingStatus,
        isFullyPaid: txResult.summary.isFullyPaid,
        outstandingBalance: txResult.summary.outstandingBalance,
      },
      decision === "approve"
        ? txResult.becameConfirmed
          ? "UTR verified and full balance completed — booking is now Confirmed!"
          : `UTR verified! Booking remains ${txResult.nextBookingStatus} until remaining ₹${txResult.summary.outstandingBalance.toLocaleString("en-IN")} is paid.`
        : "UTR submission rejected."
    );
  } catch (err: any) {
    console.error("[AdminVerifyPayment:POST]", err);
    return apiError(err?.message || "Failed to process payment verification.", err?.statusCode || 500);
  }
}
