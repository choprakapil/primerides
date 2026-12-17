import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentCustomer } from "@/server/auth/customer";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import {
  claimPaymentPendingReminderOnce,
  computeUnpaidBalanceForPendingBooking,
} from "@/server/booking/cleanup";
import { notifyPaymentPendingReminder } from "@/server/notifications";

/**
 * POST /api/v1/payments/abandoned-reminder
 * Called when a customer closes/dismisses the Razorpay checkout modal or leaves
 * the page without paying. Dispatches a one-time WhatsApp/SMS/Email reminder
 * telling them to pay to confirm their booking before the 30-min hold expires.
 */
export async function POST(req: NextRequest) {
  try {
    const customer = await getCurrentCustomer(req);
    if (!customer) {
      return apiUnauthorized("Please sign in.");
    }

    const body = await req.json().catch(() => ({}));
    const bookingId = parseInt(String(body.bookingId || ""), 10);
    if (!Number.isFinite(bookingId) || bookingId <= 0) {
      return apiError("Invalid bookingId.", 400);
    }

    const booking = await prisma.booking.findFirst({
      where: {
        id: bookingId,
        customer_id: customer.id,
        deleted_at: null,
      },
      select: {
        id: true,
        booking_code: true,
        status: true,
        customer_id: true,
        full_name: true,
        phone: true,
        email: true,
        car_name: true,
        total_amount: true,
        created_at: true,
        payments: {
          select: {
            status: true,
            amount: true,
            gateway: true,
          },
        },
      },
    });

    if (!booking) {
      return apiError("Booking not found.", 404);
    }

    if (booking.status !== "pending") {
      return apiSuccess({ sent: false, reason: "booking_not_pending" });
    }

    const { amountDue, hasManualPendingSettlement } =
      computeUnpaidBalanceForPendingBooking(booking);
    if (amountDue <= 0 || hasManualPendingSettlement) {
      return apiSuccess({ sent: false, reason: "already_paid_or_submitted" });
    }

    const claimed = await claimPaymentPendingReminderOnce(booking.id);
    if (!claimed) {
      return apiSuccess({ sent: false, reason: "already_reminded" });
    }

    const elapsedMin = Math.floor((Date.now() - booking.created_at.getTime()) / 60000);
    const remainingMin = Math.max(1, 30 - elapsedMin);

    await notifyPaymentPendingReminder({
      customerId: booking.customer_id ?? customer.id,
      customerName: booking.full_name || customer.fullName || "Valued Customer",
      customerEmail: booking.email || customer.email || null,
      customerPhone: booking.phone || customer.phone || "",
      bookingId: booking.id,
      bookingCode: booking.booking_code,
      carName: booking.car_name || "Vehicle",
      amountDue,
      expiresInMinutes: remainingMin,
    });

    return apiSuccess({ sent: true }, "Pending payment reminder dispatched.");
  } catch (err: any) {
    console.error("[PaymentAbandonedReminder] Error:", err);
    return apiError(err.message || "Failed to send pending payment reminder.", 500);
  }
}
