import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, hasLocationAccess, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { computeBookingPaymentSummary, roundCurrency } from "@/server/payments/accounting";
import { lockBookingForUpdate } from "@/server/payments/transaction-locks";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { dispatchNotificationSafe } from "@/server/utils/notify-safe";

const METHOD_TO_GATEWAY: Record<string, { gateway: string; method: string; prefix: string }> = {
  cash: { gateway: "cash", method: "cash", prefix: "CASH" },
  card_pos: { gateway: "admin_pos", method: "card_pos", prefix: "POS" },
  upi: { gateway: "upi", method: "upi_pos", prefix: "UPI" },
  bank_transfer: { gateway: "bank_transfer", method: "bank_transfer", prefix: "NEFT" },
  cheque: { gateway: "cheque", method: "cheque", prefix: "CHQ" },
};

export async function POST(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, [ADMIN_PERMISSIONS.PAYMENTS_MANAGE, ADMIN_PERMISSIONS.BOOKINGS_MANAGE])) {
      return apiError("Forbidden: Missing payments.manage permission.", 403);
    }

    const body = await req.json().catch(() => ({}));
    const bookingCodeInput = String(body.bookingCode || body.bookingId || "").trim();
    const amount = roundCurrency(Number(body.amount));
    const paymentMethodKey = String(body.paymentMethod || "cash").trim().toLowerCase();
    const customRef = String(body.transactionRef || "").trim();
    const notes = String(body.notes || "").trim();

    if (!bookingCodeInput) {
      return apiError("Booking code or booking ID is required.", 400);
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return apiError("Amount must be a positive number.", 400);
    }

    const methodCfg = METHOD_TO_GATEWAY[paymentMethodKey] || METHOD_TO_GATEWAY.cash;

    const numericId = /^\d+$/.test(bookingCodeInput) ? parseInt(bookingCodeInput, 10) : null;
    const booking = await prisma.booking.findFirst({
      where: {
        deleted_at: null,
        OR: [
          { booking_code: bookingCodeInput },
          ...(numericId ? [{ id: numericId }] : []),
        ],
      },
      include: {
        customer: true,
        payments: true,
      },
    });

    if (!booking) {
      return apiError(`Booking "${bookingCodeInput}" not found.`, 404);
    }
    if (!hasLocationAccess(admin, booking.location_id)) {
      return apiError("Forbidden: Booking belongs to a hub outside your assigned location scope.", 403);
    }
    if (booking.status === "cancelled" || booking.status === "expired") {
      return apiError(`Cannot record payment on a ${booking.status} booking.`, 400);
    }

    const txRef = customRef || `${methodCfg.prefix}_${Date.now()}_${booking.id}`;

    const duplicateRef = await prisma.payment.findUnique({
      where: { transaction_ref: txRef },
      select: { id: true },
    });
    if (duplicateRef) {
      return apiError(`Transaction reference "${txRef}" is already recorded.`, 409);
    }

    const txResult = await prisma.$transaction(async (tx) => {
      await lockBookingForUpdate(tx, booking.id);
      const freshBooking = await tx.booking.findUnique({ where: { id: booking.id } });
      if (!freshBooking || freshBooking.deleted_at || freshBooking.status === "cancelled" || freshBooking.status === "expired") {
        throw Object.assign(new Error(`Booking is ${freshBooking?.status || "unavailable"} and cannot record payments.`), { statusCode: 400 });
      }

      const createdPayment = await tx.payment.create({
        data: {
          booking_id: booking.id,
          transaction_ref: txRef,
          gateway: methodCfg.gateway,
          amount,
          currency: "INR",
          status: "captured",
          payment_method: methodCfg.method,
          metadata: {
            manual_admin_entry: true,
            recorded_by_admin_id: admin.id,
            recorded_by_username: admin.username,
            notes: notes || `Manual ${methodCfg.method.toUpperCase()} settlement collected`,
            recorded_at: new Date().toISOString(),
          },
        },
      });

      const allPayments = await tx.payment.findMany({
        where: { booking_id: booking.id },
      });
      const summary = computeBookingPaymentSummary(allPayments, Number(freshBooking.total_amount || 0));

      let nextBookingStatus = freshBooking.status;
      let becameConfirmed = false;
      if (freshBooking.status === "pending" && summary.isFullyPaid) {
        await tx.booking.update({
          where: { id: booking.id },
          data: { status: "confirmed" },
        });
        nextBookingStatus = "confirmed";
        becameConfirmed = true;

        await tx.bookingStatusHistory.create({
          data: {
            booking_id: booking.id,
            from_status: "pending",
            to_status: "confirmed",
            changed_by_user_id: admin.id,
            changed_by_role: `admin (${admin.username})`,
            reason: `Full booking balance settled via manual ${methodCfg.method.toUpperCase()} payment (${txRef}).`,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "ADMIN_MANUAL_PAYMENT_RECORDED",
          entity: "Payment",
          entity_id: createdPayment.id,
          before_state: { bookingStatus: booking.status },
          after_state: {
            paymentId: createdPayment.id,
            bookingId: booking.id,
            bookingCode: booking.booking_code,
            amount,
            gateway: methodCfg.gateway,
            transactionRef: txRef,
            isFullyPaid: summary.isFullyPaid,
            outstandingBalance: summary.outstandingBalance,
            newBookingStatus: nextBookingStatus,
          },
        },
      });

      return { createdPayment, summary, nextBookingStatus, becameConfirmed };
    });

    if (txResult.becameConfirmed || txResult.summary.isFullyPaid) {
      dispatchNotificationSafe("notifyBookingConfirmed", {
        customerId: booking.customer_id ?? undefined,
        customerName: booking.full_name || booking.customer?.full_name || "Customer",
        customerEmail: booking.email || booking.customer?.email,
        customerPhone: booking.phone || booking.customer?.phone || "",
        bookingCode: booking.booking_code,
        carName: booking.car_name || "Vehicle",
        startDate: booking.start_date,
        endDate: booking.end_date,
        totalAmount: Number(booking.total_amount || 0),
        pickupLocation: booking.pickup_location,
        bookingStatus: txResult.nextBookingStatus,
        paymentStatus: "captured",
      });
    } else {
      dispatchNotificationSafe("notifyPaymentPending", {
        customerId: booking.customer_id ?? undefined,
        customerName: booking.full_name || booking.customer?.full_name || "Customer",
        customerEmail: booking.email || booking.customer?.email,
        customerPhone: booking.phone || booking.customer?.phone || "",
        bookingCode: booking.booking_code,
        carName: booking.car_name || "Vehicle",
        startDate: booking.start_date,
        endDate: booking.end_date,
        amount,
        totalAmount: Number(booking.total_amount || 0),
        pickupLocation: booking.pickup_location,
        bookingStatus: txResult.nextBookingStatus,
        paymentStatus: "captured",
        method: methodCfg.method,
        transactionRef: txRef,
      });
    }

    return apiSuccess(
      {
        payment: txResult.createdPayment,
        bookingStatus: txResult.nextBookingStatus,
        isFullyPaid: txResult.summary.isFullyPaid,
        outstandingBalance: txResult.summary.outstandingBalance,
      },
      txResult.becameConfirmed
        ? `Recorded ₹${amount.toLocaleString("en-IN")} (${txRef}). Full balance received — booking is now Confirmed!`
        : `Recorded ₹${amount.toLocaleString("en-IN")} (${txRef}).${
            txResult.summary.outstandingBalance > 0
              ? ` Booking remains ${txResult.nextBookingStatus} until remaining ₹${txResult.summary.outstandingBalance.toLocaleString("en-IN")} is settled.`
              : ""
          }`
    );
  } catch (err: any) {
    console.error("[AdminManualPayment:POST]", err);
    return apiError(err?.message || "Failed to record manual payment.", 500);
  }
}
