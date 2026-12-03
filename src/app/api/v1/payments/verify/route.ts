import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentCustomer } from "@/server/auth/customer";
import { getCurrentAdmin } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { verifyPaymentSignature } from "@/server/payments/razorpay";
import { notifyBookingConfirmed } from "@/server/notifications";
import { paymentRateLimiter } from "@/lib/rateLimit";

/**
 * POST /api/v1/payments/verify
 * Validates Razorpay HMAC signature and confirms payment into immutable ledger.
 */
export async function POST(req: NextRequest) {
  // Apply rate limiting (20 requests per hour)
  const rateLimitResult = await paymentRateLimiter(req);
  if (rateLimitResult) return rateLimitResult;
  try {
    const customer = await getCurrentCustomer();
    const admin = await getCurrentAdmin();

    if (!customer && !admin) {
      return apiUnauthorized("Authentication required. Please log in.");
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return apiError("Malformed payment verification payload.", 400);
    }

    const bookingId = body.bookingId;
    const rawOrderId = body.razorpay_order_id ?? body.razorpayOrderId;
    const rawPaymentId = body.razorpay_payment_id ?? body.razorpayPaymentId;
    const rawSignature = body.razorpay_signature ?? body.razorpaySignature;

    const bId =
      typeof bookingId === "number"
        ? bookingId
        : typeof bookingId === "string" && /^\d+$/.test(bookingId.trim())
          ? parseInt(bookingId.trim(), 10)
          : NaN;

    if (
      !Number.isSafeInteger(bId) ||
      bId <= 0 ||
      typeof rawOrderId !== "string" ||
      typeof rawPaymentId !== "string" ||
      typeof rawSignature !== "string" ||
      !rawOrderId.trim() ||
      !rawPaymentId.trim() ||
      !rawSignature.trim()
    ) {
      return apiError("Missing or malformed payment verification fields.", 400);
    }

    const razorpay_order_id = rawOrderId.trim();
    const razorpay_payment_id = rawPaymentId.trim();
    const razorpay_signature = rawSignature.trim();

    // 1. Fetch booking and enforce ownership/status before any signature or ledger mutation
    const booking = await prisma.booking.findUnique({
      where: { id: bId },
      include: { customer: true, car: true },
    });

    if (!booking || booking.deleted_at) {
      return apiError("Booking reservation not found.", 404);
    }

    if (customer && !admin && booking.customer_id !== customer.id) {
      return apiError("Unauthorized: You do not have permission to verify payment for this reservation.", 403);
    }

    if (booking.status === "cancelled") {
      return apiError("Cannot verify payment for a cancelled reservation.", 400);
    }

    // 2. Ensure the order/payment ID was issued for this exact booking
    const existingPayment = await prisma.payment.findFirst({
      where: {
        booking_id: booking.id,
        OR: [
          { transaction_ref: razorpay_order_id },
          { transaction_ref: razorpay_payment_id },
        ],
      },
    });

    if (!existingPayment) {
      return apiError("Payment order does not match this reservation.", 400);
    }

    // 3. Verify Cryptographic Signature
    const isValid = verifyPaymentSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!isValid) {
      if (existingPayment.status !== "successful" && existingPayment.status !== "captured") {
        await prisma.payment.update({
          where: { id: existingPayment.id },
          data: {
            status: "failed",
            metadata: {
              ...(existingPayment.metadata as object),
              failedReason: "Invalid cryptographic signature",
              attemptedAt: new Date().toISOString(),
            },
          },
        });
      }

      return apiError("Payment signature verification failed. Transaction was not captured.", 400);
    }

    // Idempotent return if already captured (e.g., via webhook before client callback)
    if (existingPayment.status === "successful" || existingPayment.status === "captured") {
      return apiSuccess(
        {
          paymentId: existingPayment.id,
          transactionRef: existingPayment.transaction_ref,
          bookingId: booking.id,
          bookingCode: booking.booking_code,
          bookingStatus: booking.status,
          amount: Number(existingPayment.amount),
        },
        "Payment already verified."
      );
    }

    // 4. Atomically update Payment record and Booking status
    const result = await prisma.$transaction(async (tx) => {
      const updatedPayment = await tx.payment.update({
        where: { id: existingPayment.id },
        data: {
          transaction_ref: razorpay_payment_id,
          status: "successful",
          payment_method: "online_gateway",
          metadata: {
            ...(existingPayment.metadata as object),
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature,
            verifiedAt: new Date().toISOString(),
          },
        },
      });

      // Transition booking from pending to confirmed if needed
      let updatedBooking = booking;
      if (booking.status === "pending") {
        updatedBooking = await tx.booking.update({
          where: { id: booking.id },
          data: { status: "confirmed" },
          include: { customer: true, car: true },
        });
      }

      // Record in tbl_audit_logs
      await tx.auditLog.create({
        data: {
          actor_id: customer?.id || admin?.id || booking.customer_id || 0,
          actor_type: admin ? "admin" : "customer",
          action: "PAYMENT_CAPTURED",
          entity: "Payment",
          entity_id: updatedPayment.id,
          before_state: {
            bookingId: booking.id,
            previousStatus: booking.status,
          },
          after_state: {
            paymentId: updatedPayment.id,
            amount: updatedPayment.amount,
            status: "successful",
            newBookingStatus: updatedBooking.status,
            razorpayPaymentId: razorpay_payment_id,
          },
        },
      });

      return { payment: updatedPayment, booking: updatedBooking };
    });

    // 4. Dispatch booking confirmation notification asynchronously
    notifyBookingConfirmed({
      customerName: result.booking.full_name || result.booking.customer?.full_name || "Customer",
      customerEmail: result.booking.email || result.booking.customer?.email,
      customerPhone: result.booking.phone || result.booking.customer?.phone || "",
      bookingCode: result.booking.booking_code,
      carName: result.booking.car_name || result.booking.car?.name || "Vehicle",
      startDate: result.booking.start_date,
      endDate: result.booking.end_date,
      totalAmount: Number(result.booking.total_amount || 0),
      pickupLocation: result.booking.pickup_location,
    }).catch((err) =>
      console.error("Failed to send booking payment confirmation:", err)
    );

    return apiSuccess(
      {
        paymentId: result.payment.id,
        transactionRef: result.payment.transaction_ref,
        bookingId: result.booking.id,
        bookingCode: result.booking.booking_code,
        bookingStatus: result.booking.status,
        amount: Number(result.payment.amount),
      },
      "Payment verified successfully! Your reservation has been confirmed."
    );
  } catch (err: any) {
    console.error("Error verifying payment signature:", err);
    return apiError(err.message || "Failed to verify payment", 500);
  }
}
