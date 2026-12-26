import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentCustomer } from "@/server/auth/customer";
import { getCurrentAdmin } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { verifyPaymentSignature } from "@/server/payments/razorpay";
import { verifyMobileCheckoutToken } from "@/server/payments/mobile-checkout-token";
import { notifyBookingConfirmed, notifyPaymentPending } from "@/server/notifications";
import { computeBookingPaymentSummary } from "@/server/payments/accounting";
import { lockBookingForUpdate } from "@/server/payments/transaction-locks";
import { recordForensicEvent } from "@/server/logging/forensic";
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

    const body = await req.json().catch(() => ({}));
    const bookingId = body.bookingId;
    const razorpay_order_id = body.razorpay_order_id || body.razorpayOrderId;
    const razorpay_payment_id = body.razorpay_payment_id || body.razorpayPaymentId;
    const razorpay_signature = body.razorpay_signature || body.razorpaySignature;
    const checkoutTokenPayload = verifyMobileCheckoutToken(body.checkoutToken);

    const hasValidCheckoutToken = Boolean(
      checkoutTokenPayload &&
        bookingId &&
        checkoutTokenPayload.bookingId === parseInt(String(bookingId), 10) &&
        checkoutTokenPayload.orderId === razorpay_order_id
    );

    if (!customer && !admin && !hasValidCheckoutToken) {
      return apiUnauthorized("Authentication required. Please log in.");
    }

    if (!bookingId || !razorpay_order_id || !razorpay_payment_id) {
      return apiError("Missing required payment verification fields.", 400);
    }

    const bId = parseInt(String(bookingId), 10);

    // 1. Verify Cryptographic Signature
    const isValid = verifyPaymentSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature || "",
    });

    if (!isValid) {
      // Record failed attempt in payment record if exists
      await prisma.payment.updateMany({
        where: { transaction_ref: razorpay_order_id },
        data: {
          status: "failed",
          metadata: {
            failedReason: "Invalid cryptographic signature",
            attemptedAt: new Date().toISOString(),
          },
        },
      });

      return apiError("Payment signature verification failed. Transaction was not captured.", 400);
    }

    // 2. Fetch booking and confirm existence + ownership
    const booking = await prisma.booking.findUnique({
      where: { id: bId },
      include: { customer: true, car: true },
    });

    if (!booking || booking.deleted_at) {
      return apiError("Booking reservation not found.", 404);
    }

    if (booking.status === "cancelled" || booking.status === "expired") {
      return apiError(`Cannot verify payment for a ${booking.status} reservation.`, 400);
    }

    if (customer && !admin && booking.customer_id !== customer.id) {
      return apiError("Unauthorized: You do not own this reservation.", 403);
    }
    if (!customer && !admin && checkoutTokenPayload && booking.customer_id !== checkoutTokenPayload.customerId) {
      return apiError("Unauthorized: Checkout token does not match reservation owner.", 403);
    }

    const existingCaptured = await prisma.payment.findUnique({
      where: { transaction_ref: razorpay_payment_id },
    });
    if (existingCaptured && (existingCaptured.status === "successful" || existingCaptured.status === "captured")) {
      return apiSuccess(
        {
          paymentId: existingCaptured.id,
          transactionRef: existingCaptured.transaction_ref,
          bookingId: booking.id,
          bookingCode: booking.booking_code,
          bookingStatus: booking.status,
          amount: Number(existingCaptured.amount),
        },
        "Payment already verified."
      );
    }

    // 3. Atomically update Payment record and Booking status
    const result = await prisma.$transaction(async (tx) => {
      await lockBookingForUpdate(tx, booking.id);

      // Find the existing pending payment for this order
      const existingPayment = await tx.payment.findFirst({
        where: {
          booking_id: booking.id,
          transaction_ref: razorpay_order_id,
        },
      });

      let updatedPayment;
      if (existingPayment) {
        updatedPayment = await tx.payment.update({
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
      } else {
        updatedPayment = await tx.payment.create({
          data: {
            booking_id: booking.id,
            transaction_ref: razorpay_payment_id,
            gateway: "razorpay",
            amount: booking.total_amount || 0,
            currency: "INR",
            status: "successful",
            payment_method: "online_gateway",
            metadata: {
              razorpay_order_id,
              razorpay_payment_id,
              razorpay_signature,
              verifiedAt: new Date().toISOString(),
            },
          },
        });
      }

      const allBookingPayments = await tx.payment.findMany({
        where: { booking_id: booking.id },
      });
      const paymentSummary = computeBookingPaymentSummary(
        allBookingPayments,
        Number(booking.total_amount || 0)
      );

      // Transition booking from pending to confirmed ONLY once 100% of total_amount is settled
      let updatedBooking = booking;
      let becameConfirmed = false;
      if (booking.status === "pending" && paymentSummary.isFullyPaid) {
        updatedBooking = await tx.booking.update({
          where: { id: booking.id },
          data: { status: "confirmed" },
          include: { customer: true, car: true },
        });
        becameConfirmed = true;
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
            isFullyPaid: paymentSummary.isFullyPaid,
            outstandingBalance: paymentSummary.outstandingBalance,
            razorpayPaymentId: razorpay_payment_id,
          },
        },
      });

      return { payment: updatedPayment, booking: updatedBooking, paymentSummary, becameConfirmed };
    });

    // 4. Dispatch notification: only confirm when 100% settled; otherwise send advance receipt
    const isNowConfirmed = result.becameConfirmed || result.paymentSummary.isFullyPaid;
    if (isNowConfirmed) {
      notifyBookingConfirmed({
        customerId: result.booking.customer_id ?? undefined,
        bookingStatus: result.booking.status,
        paymentStatus: "captured",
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
    } else {
      notifyPaymentPending({
        customerId: result.booking.customer_id ?? undefined,
        customerName: result.booking.full_name || result.booking.customer?.full_name || "Customer",
        customerEmail: result.booking.email || result.booking.customer?.email,
        customerPhone: result.booking.phone || result.booking.customer?.phone || "",
        bookingCode: result.booking.booking_code,
        carName: result.booking.car_name || result.booking.car?.name || "Vehicle",
        amount: Number(result.payment.amount),
        method: result.payment.payment_method || undefined,
        transactionRef: result.payment.transaction_ref,
        reason: `Advance payment received; remaining balance ₹${result.paymentSummary.outstandingBalance.toLocaleString("en-IN")} pending confirmation.`,
      }).catch((err) =>
        console.error("Failed to send partial payment receipt:", err)
      );
    }

    recordForensicEvent({
      category: "PAYMENT",
      action: "RAZORPAY_VERIFY_CAPTURED",
      actorType: admin ? "admin" : "customer",
      actorId: admin?.id || customer?.id || booking.customer_id || undefined,
      entity: "Booking",
      entityId: booking.id,
      bookingCode: result.booking.booking_code,
      paymentRef: razorpay_payment_id,
      amount: Number(result.payment.amount),
      summary: `Payment ${razorpay_payment_id} (₹${Number(result.payment.amount)}) verified for booking ${result.booking.booking_code} (${result.booking.status})`,
      meta: {
        razorpayOrderId: razorpay_order_id,
        isFullyPaid: result.paymentSummary.isFullyPaid,
        outstandingBalance: result.paymentSummary.outstandingBalance,
      },
    });

    return apiSuccess(
      {
        paymentId: result.payment.id,
        transactionRef: result.payment.transaction_ref,
        bookingId: result.booking.id,
        bookingCode: result.booking.booking_code,
        bookingStatus: result.booking.status,
        isFullyPaid: result.paymentSummary.isFullyPaid,
        outstandingBalance: result.paymentSummary.outstandingBalance,
        amount: Number(result.payment.amount),
      },
      isNowConfirmed
        ? "Payment verified successfully! Full payment received and your reservation is confirmed."
        : `Advance payment of ₹${Number(result.payment.amount).toLocaleString("en-IN")} received! Your booking stays pending confirmation until the remaining ₹${result.paymentSummary.outstandingBalance.toLocaleString("en-IN")} is paid.`
    );
  } catch (err: any) {
    console.error("Error verifying payment signature:", err);
    recordForensicEvent({
      category: "ERROR",
      severity: "critical",
      action: "RAZORPAY_VERIFY_ERROR",
      summary: `Payment verification failed: ${err?.message || "Unknown error"}`,
      meta: { error: err?.message },
    });
    return apiError(err.message || "Failed to verify payment", 500);
  }
}
