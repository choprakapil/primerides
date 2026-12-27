import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentCustomer } from "@/server/auth/customer";
import { getCurrentAdmin, hasAdminPermission, hasLocationAccess, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { createRazorpayOrder } from "@/server/payments/razorpay";
import { createMobileCheckoutToken } from "@/server/payments/mobile-checkout-token";
import { getPoliciesConfigAsync } from "@/server/settings";
import { computeBookingPaymentSummary } from "@/server/payments/accounting";
import { paymentRateLimiter } from "@/lib/rateLimit";

/**
 * POST /api/v1/payments/create-order
 * Creates a verified Razorpay order for an active/pending booking.
 * Amount is calculated strictly server-side from booking records.
 */
export async function POST(req: NextRequest) {
  // Apply rate limiting (20 requests per hour)
  const rateLimitResult = await paymentRateLimiter(req);
  if (rateLimitResult) return rateLimitResult;
  try {
    const customer = await getCurrentCustomer(req);
    const admin = await getCurrentAdmin(req);

    if (!customer && !admin) {
      return apiUnauthorized("Authentication required. Please log in to process payment.");
    }

    const body = await req.json().catch(() => ({}));
    const { bookingId, paymentOption } = body;

    if (!bookingId || isNaN(parseInt(String(bookingId), 10))) {
      return apiError("A valid bookingId is required.", 400);
    }

    const bId = parseInt(String(bookingId), 10);

    const [booking, policies] = await Promise.all([
      prisma.booking.findUnique({
        where: { id: bId },
        include: {
          customer: true,
          car: true,
          price_snapshot: true,
          payments: true,
        },
      }),
      getPoliciesConfigAsync(),
    ]);

    if (!booking) {
      return apiError("Booking reservation not found.", 404);
    }

    // Ownership / Admin RBAC & hub scope check
    const isOwner = Boolean(customer && booking.customer_id === customer.id);
    const isAuthorizedAdmin = Boolean(
      admin &&
        hasAdminPermission(admin, [ADMIN_PERMISSIONS.PAYMENTS_MANAGE, ADMIN_PERMISSIONS.BOOKINGS_MANAGE]) &&
        hasLocationAccess(admin, booking.location_id ?? booking.car?.location_id)
    );
    if (!isOwner && !isAuthorizedAdmin) {
      return apiError("Unauthorized: You do not have permission to pay for this reservation.", 403);
    }

    if (booking.status === "cancelled" || booking.status === "expired") {
      return apiError(`Cannot process payment for a ${booking.status} reservation.`, 400);
    }

    // Server-side calculation of remaining balance & Admin-configured Advance %
    const totalAmount = Number(booking.total_amount || 0);
    const summary = computeBookingPaymentSummary(booking.payments || [], totalAmount);
    const paidAmount = summary.netPaid;
    const remainingBalance = summary.outstandingBalance;

    if (summary.isFullyPaid || remainingBalance <= 0) {
      return apiError("This booking is already fully paid.", 400);
    }

    const minAdvancePercentage = Math.min(
      99,
      Math.max(1, Number(policies.bookingPayment?.minAdvancePercentage || 20))
    );
    const requestedAdvanceAmount = Math.max(
      1,
      Math.min(remainingBalance, Math.round((totalAmount * minAdvancePercentage) / 100))
    );
    const payableNow =
      paymentOption === "advance" && paidAmount <= 0
        ? requestedAdvanceAmount
        : remainingBalance;

    const customerName = booking.full_name || booking.customer?.full_name || "Customer";
    const customerPhone = booking.phone || booking.customer?.phone || "";
    const customerEmail = booking.email || booking.customer?.email || "";
    const carName = booking.car_name || booking.car?.name || "Self-Drive Vehicle";

    // Create order with Razorpay
    const order = await createRazorpayOrder({
      bookingId: booking.id,
      amountInRupees: payableNow,
      currency: "INR",
      notes: {
        bookingCode: booking.booking_code,
        customerName,
        carName,
        paymentOption: paymentOption === "advance" ? `advance_${minAdvancePercentage}pct` : "full_100pct",
      },
    });

    // Create or update pending payment record in tbl_payments
    await prisma.payment.upsert({
      where: { transaction_ref: order.id },
      create: {
        booking_id: booking.id,
        transaction_ref: order.id,
        gateway: "razorpay",
        amount: payableNow,
        currency: "INR",
        status: "pending",
        metadata: {
          orderId: order.id,
          receipt: order.receipt,
          isMock: order.isMock,
          paymentOption: paymentOption === "advance" ? "advance" : "full",
          advancePercentage: paymentOption === "advance" ? minAdvancePercentage : 100,
          createdAt: new Date().toISOString(),
        },
      },
      update: {
        amount: payableNow,
        metadata: {
          orderId: order.id,
          receipt: order.receipt,
          isMock: order.isMock,
          paymentOption: paymentOption === "advance" ? "advance" : "full",
          advancePercentage: paymentOption === "advance" ? minAdvancePercentage : 100,
          updatedAt: new Date().toISOString(),
        },
      },
    });

    const checkoutToken =
      !order.isMock && (booking.customer_id || customer?.id)
        ? createMobileCheckoutToken({
            orderId: order.id,
            bookingId: booking.id,
            customerId: Number(booking.customer_id || customer?.id),
          })
        : undefined;

    return apiSuccess(
      {
        orderId: order.id,
        amount: order.amount, // in paise
        amountInRupees: payableNow,
        currency: order.currency,
        keyId: order.keyId,
        bookingId: booking.id,
        bookingCode: booking.booking_code,
        customerName,
        customerPhone,
        customerEmail,
        isMock: order.isMock,
        checkoutToken,
        checkoutUrl: checkoutToken
          ? `/api/v1/payments/mobile-checkout?token=${encodeURIComponent(checkoutToken)}`
          : undefined,
      },
      "Razorpay payment order generated successfully."
    );
  } catch (err: any) {
    console.error("Error creating Razorpay order:", err);
    return apiError(err.message || "Failed to create payment order", 500);
  }
}
