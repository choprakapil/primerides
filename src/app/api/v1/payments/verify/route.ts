import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentCustomer } from "@/server/auth/customer";
import { getCurrentAdmin } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { verifyPaymentSignature, verifyGatewayPaymentWithRazorpay } from "@/server/payments/razorpay";
import { computeBookingPaymentSummary } from "@/server/payments/accounting";
import { notifyBookingConfirmed } from "@/server/notifications";
import { paymentRateLimiter } from "@/lib/rateLimit";
import { lockBookingAndReadPayments } from "@/server/payments/transaction-locks";

/**
 * POST /api/v1/payments/verify
 * Validates Razorpay HMAC signature and confirms payment into immutable ledger.
 */
export async function POST(req: NextRequest) {
  // Apply rate limiting (20 requests per hour)
  const rateLimitResult = await paymentRateLimiter(req);
  if (rateLimitResult) return rateLimitResult;
  try {
    const customer = await getCurrentCustomer(req);
    const admin = await getCurrentAdmin(req);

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

    // 2. Ensure this payment/order is not already associated with another booking
    const conflictingBookingPayment = await prisma.payment.findFirst({
      where: {
        booking_id: { not: booking.id },
        OR: [
          { transaction_ref: razorpay_payment_id },
          { transaction_ref: razorpay_order_id },
        ],
      },
    });

    if (conflictingBookingPayment) {
      return apiError("Payment reference is already associated with another reservation.", 409);
    }

    // 3. Ensure the order/payment ID was issued for this exact booking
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

    // 4. Verify Cryptographic Signature (keep pending payment retryable on invalid attempt)
    const isValid = verifyPaymentSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!isValid) {
      return apiError("Payment signature verification failed. Transaction was not captured.", 400);
    }

    // Idempotent fast-path if already captured (e.g., via webhook or earlier callback)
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

    // 5. Independently verify the payment with Razorpay's server-side API (never trust client amount/status)
    const expectedAmountPaise = Math.round(Number(existingPayment.amount || 0) * 100);
    const expectedCurrency = existingPayment.currency || "INR";
    if (!Number.isFinite(expectedAmountPaise) || expectedAmountPaise <= 0) {
      return apiError("Invalid server payment record amount.", 400);
    }

    const gatewayCheck = await verifyGatewayPaymentWithRazorpay({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      expectedAmountPaise,
      expectedCurrency,
    });

    if (!gatewayCheck.verified) {
      return apiError(
        gatewayCheck.reason || "Unable to verify captured payment with Razorpay gateway.",
        400
      );
    }

    // 6. Atomically & conditionally capture payment and confirm booking (prevents concurrent double-capture)
    const result = await prisma.$transaction(async (tx) => {
      // Fail-closed (WS1): booking row lock is mandatory — a lock/query
      // failure aborts the transaction instead of permitting the write.
      const currentPayments = await lockBookingAndReadPayments(tx, booking.id);

      // Check latest booking payments to prevent old/superseded order from double-charging an already-settled booking
      let bookingTotalAfterCapture = true;
      {
        const otherPayments = currentPayments.filter((p) => p.id !== existingPayment.id);
        const otherSummary = computeBookingPaymentSummary(otherPayments, booking.total_amount);
        if (
          Number(booking.total_amount || 0) > 0 &&
          otherSummary.outstandingBalance < Number(existingPayment.amount || 0) - 0.01
        ) {
          await tx.payment.updateMany({
            where: {
              id: existingPayment.id,
              status: { notIn: ["successful", "captured", "refunded"] },
            },
            data: {
              status: "failed",
              metadata: {
                ...(existingPayment.metadata as object),
                duplicateBlockedReason: "booking_already_settled_by_another_payment",
                blockedGatewayPaymentId: razorpay_payment_id,
                blockedAt: new Date().toISOString(),
              },
            },
          });
          await tx.auditLog.create({
            data: {
              actor_id: admin ? admin.id : null,
              actor_type: admin ? "admin" : "customer",
              action: "DUPLICATE_ORDER_CAPTURE_BLOCKED",
              entity: "Payment",
              entity_id: existingPayment.id,
              after_state: {
                bookingId: booking.id,
                customerId: customer?.id ?? null,
                razorpay_order_id,
                razorpay_payment_id,
                existingNetPaid: otherSummary.netPaid,
                outstandingBeforeAttempt: otherSummary.outstandingBalance,
              },
            },
          });
          return {
            duplicateOverpaymentBlocked: true as const,
            alreadyCaptured: false as const,
            payment: existingPayment,
            booking,
          };
        }

        const afterSummary = computeBookingPaymentSummary(
          [...otherPayments, { ...existingPayment, status: "successful", payment_method: "online_gateway" }],
          booking.total_amount
        );
        bookingTotalAfterCapture = afterSummary.outstandingBalance <= 0.01;
      }

      const claim = await tx.payment.updateMany({
        where: {
          id: existingPayment.id,
          booking_id: booking.id,
          status: { notIn: ["successful", "captured", "refunded"] },
        },
        data: {
          transaction_ref: razorpay_payment_id,
          status: "successful",
          payment_method: gatewayCheck.method || "online_gateway",
          metadata: {
            ...(existingPayment.metadata as object),
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature,
            gatewayStatus: gatewayCheck.status,
            verifiedAmountPaise: gatewayCheck.amountPaise,
            verifiedCurrency: gatewayCheck.currency,
            verifiedAt: new Date().toISOString(),
          },
        },
      });

      if (claim.count === 0) {
        const currentPayment = await tx.payment.findUnique({ where: { id: existingPayment.id } });
        const currentBooking = await tx.booking.findUnique({
          where: { id: booking.id },
          include: { customer: true, car: true },
        });
        return {
          alreadyCaptured: true as const,
          payment: currentPayment || existingPayment,
          booking: currentBooking || booking,
        };
      }

      // Close any other stale pending gateway orders on this booking once fully paid
      if (bookingTotalAfterCapture) {
        await tx.payment.updateMany({
          where: {
            booking_id: booking.id,
            id: { not: existingPayment.id },
            gateway: "razorpay",
            status: "pending",
            OR: [{ payment_method: null }, { payment_method: { not: "refund" } }],
          },
          data: {
            status: "failed",
          },
        });
      }

      const updatedPayment = await tx.payment.findUnique({ where: { id: existingPayment.id } });

      const bookingClaim = await tx.booking.updateMany({
        where: {
          id: booking.id,
          status: "pending",
        },
        data: { status: "confirmed" },
      });

      if (bookingClaim.count > 0) {
        await tx.bookingStatusHistory.create({
          data: {
            booking_id: booking.id,
            from_status: "pending",
            to_status: "confirmed",
            changed_by_user_id: customer?.id || admin?.id || booking.customer_id || null,
            changed_by_role: admin ? "admin" : "customer",
            reason: `Razorpay payment ${razorpay_payment_id} verified and captured.`,
          },
        });
      }

      const updatedBooking = await tx.booking.findUnique({
        where: { id: booking.id },
        include: { customer: true, car: true },
      });

      // Record in tbl_audit_logs
      await tx.auditLog.create({
        data: {
          actor_id: admin ? admin.id : null,
          actor_type: admin ? "admin" : "customer",
          action: "PAYMENT_CAPTURED",
          entity: "Payment",
          entity_id: existingPayment.id,
          before_state: {
            bookingId: booking.id,
            previousStatus: booking.status,
            previousPaymentStatus: existingPayment.status,
          },
          after_state: {
            customerId: customer?.id ?? null,
            paymentId: existingPayment.id,
            amount: updatedPayment?.amount ?? existingPayment.amount,
            status: "successful",
            newBookingStatus: updatedBooking?.status ?? booking.status,
            razorpayPaymentId: razorpay_payment_id,
          },
        },
      });

      return {
        alreadyCaptured: false,
        payment: updatedPayment || existingPayment,
        booking: updatedBooking || booking,
      };
    });

    if ("duplicateOverpaymentBlocked" in result && result.duplicateOverpaymentBlocked) {
      return apiError(
        "This reservation has already been paid via a newer settlement. Duplicate capture blocked.",
        409
      );
    }

    if (result.alreadyCaptured) {
      return apiSuccess(
        {
          paymentId: result.payment.id,
          transactionRef: result.payment.transaction_ref,
          bookingId: result.booking.id,
          bookingCode: result.booking.booking_code,
          bookingStatus: result.booking.status,
          amount: Number(result.payment.amount),
        },
        "Payment already verified."
      );
    }

    // 7. Dispatch booking confirmation notification asynchronously (only on first capture)
    notifyBookingConfirmed({
      customerId: result.booking.customer_id ?? undefined,
      customerName: result.booking.full_name || result.booking.customer?.full_name || "Customer",
      customerEmail: result.booking.email || result.booking.customer?.email,
      customerPhone: result.booking.phone || result.booking.customer?.phone || "",
      bookingCode: result.booking.booking_code,
      carName: result.booking.car_name || result.booking.car?.name || "Vehicle",
      startDate: result.booking.start_date,
      endDate: result.booking.end_date,
      totalAmount: Number(result.booking.total_amount || 0),
      pickupLocation: result.booking.pickup_location,
      bookingStatus: result.booking.status,
      paymentStatus: "captured",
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
