import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentCustomer } from "@/server/auth/customer";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { dispatchNotificationSafe } from "@/server/utils/notify-safe";
import {
  getCustomerPaymentsPaginated,
  getCustomerPortalStats,
  getCustomerUnpaidBookingsPaginated,
} from "@/server/booking";
import { getPoliciesConfigAsync } from "@/server/settings";
import { computeBookingPaymentSummary, getDeduplicatedRefundDataset } from "@/server/payments/accounting";
import { lockBookingForUpdate } from "@/server/payments/transaction-locks";
import { paymentRateLimiter } from "@/lib/rateLimit";
import { isPaymentSimulationAllowed, isRazorpayConfigured } from "@/server/payments/razorpay";

/**
 * GET /api/v1/customer/payments
 * Fetches paginated transaction ledger history, unpaid bookings, and financial metric aggregates for the authenticated customer.
 */
export async function GET(req: NextRequest) {
  try {
    const customer = await getCurrentCustomer(req);
    if (!customer) {
      return apiUnauthorized("Authentication required. Please log in.");
    }

    const { searchParams } = new URL(req.url);
    const paymentsPage = Math.max(1, parseInt(searchParams.get("paymentsPage") || "1", 10) || 1);
    const paymentsLimit = Math.min(50, Math.max(1, parseInt(searchParams.get("paymentsLimit") || "15", 10) || 15));
    const unpaidPage = Math.max(1, parseInt(searchParams.get("unpaidPage") || "1", 10) || 1);
    const unpaidLimit = Math.min(50, Math.max(1, parseInt(searchParams.get("unpaidLimit") || "10", 10) || 10));

    const [paymentsRes, unpaidRes, stats, allCustomerPayments] = await Promise.all([
      getCustomerPaymentsPaginated(customer.id, paymentsPage, paymentsLimit),
      getCustomerUnpaidBookingsPaginated(customer.id, unpaidPage, unpaidLimit),
      getCustomerPortalStats(customer.id),
      prisma.payment.findMany({
        where: { booking: { customer_id: customer.id, deleted_at: null } },
        select: {
          id: true,
          booking_id: true,
          amount: true,
          status: true,
          payment_method: true,
          transaction_ref: true,
          gateway: true,
          metadata: true,
        },
      }),
    ]);

    const payments = JSON.parse(JSON.stringify(paymentsRes.payments));
    const unpaidBookings = JSON.parse(JSON.stringify(unpaidRes.unpaidBookings));

    const totalCaptured = allCustomerPayments
      .filter((p) => (p.status === "captured" || p.status === "successful") && p.payment_method !== "refund")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const totalAuthorized = allCustomerPayments
      .filter((p) => p.status === "authorized" && p.payment_method !== "refund")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const totalRefunded = getDeduplicatedRefundDataset(allCustomerPayments).completedRefundsList.reduce(
      (sum, p) => sum + Number(p.amount || 0),
      0
    );

    return apiSuccess({
      payments,
      unpaidBookings,
      paymentsPagination: paymentsRes.pagination,
      unpaidPagination: unpaidRes.pagination,
      totalOutstandingBalance: unpaidRes.totalOutstandingBalance,
      stats: {
        totalCaptured,
        totalAuthorized,
        totalRefunded,
        totalTransactions: paymentsRes.pagination.totalCount || payments.length,
        totalTrips: stats.totalTrips,
        activeBookings: stats.activeBookings,
        hasVerifiedDL: stats.hasVerifiedDL,
      },
    });
  } catch (err: any) {
    return apiError(err.message || "Failed to fetch customer payment ledger", 500);
  }
}

/**
 * POST /api/v1/customer/payments
 * Allows an authenticated customer to pay for their car rental booking:
 * - Online Gateway (Simulated Razorpay): Card / Netbanking (instant capture)
 * - UPI Transfer: Scanned QR code with customer UTR reference number
 * - Cash on Delivery / Pay at Curbside Handover: Customer schedules payment upon key handover
 */

export async function POST(req: NextRequest) {
  const rateLimitResult = await paymentRateLimiter(req);
  if (rateLimitResult) return rateLimitResult;

  try {
    const customer = await getCurrentCustomer(req);
    if (!customer) {
      return apiUnauthorized("Authentication required. Please log in.");
    }

    const body = await req.json().catch(() => ({}));
    const { bookingId, paymentMethod, transactionRef, notes } = body;

    if (!bookingId || !paymentMethod) {
      return apiError("Booking ID and payment method are required.", 400);
    }

    const [booking, policies] = await Promise.all([
      prisma.booking.findUnique({
        where: { id: parseInt(String(bookingId), 10) },
        include: {
          payments: true,
          price_snapshot: true,
          car: true,
        },
      }),
      getPoliciesConfigAsync(),
    ]);

    if (!booking || booking.deleted_at) {
      return apiError("Booking not found.", 404);
    }

    if (booking.customer_id !== customer.id) {
      return apiError("Forbidden: You do not have authorization for this booking.", 403);
    }

    if (booking.status === "cancelled" || booking.status === "expired") {
      return apiError(`Cannot submit payment for a ${booking.status} booking.`, 400);
    }

    const requiredTotal = Number(booking.total_amount || 0);

    // Check existing net paid & remaining balance (accounting for refunds)
    const paymentSummary = computeBookingPaymentSummary(booking.payments || [], requiredTotal);
    const alreadyPaidAmount = paymentSummary.netPaid;
    const remainingBalance = paymentSummary.outstandingBalance;

    if (paymentSummary.isFullyPaid || (remainingBalance <= 0 && requiredTotal > 0)) {
      return apiError("This booking is already fully paid.", 400);
    }

    const minPct = Math.min(99, Math.max(1, Number(policies.bookingPayment?.minAdvancePercentage || 20)));
    const payableAmount =
      body.paymentOption === "advance" && alreadyPaidAmount <= 0
        ? Math.max(1, Math.min(remainingBalance, Math.round((requiredTotal * minPct) / 100)))
        : remainingBalance;

    // Handle Payment Modes
    if (paymentMethod === "handover_cod") {
      // Customer selected to pay at vehicle curbside handover (preserve existing customer notes)
      const handoverCustomerNote = notes
        ? booking.notes
          ? `${booking.notes}\n[Handover] ${String(notes).trim()}`
          : String(notes).trim()
        : booking.notes || "Payment scheduled for Curbside Handover (COD / POS Terminal)";
      const handoverAdminNote = `[Customer Selected: Pay at Curbside Handover] Scheduled balance: ₹${remainingBalance.toLocaleString("en-IN")}. Payment pending vehicle handover.`;
      await prisma.booking.update({
        where: { id: booking.id },
        data: {
          notes: handoverCustomerNote,
          admin_notes: booking.admin_notes ? `${booking.admin_notes}\n${handoverAdminNote}` : handoverAdminNote,
        },
      });

      return apiSuccess(
        {
          bookingId: booking.id,
          bookingCode: booking.booking_code,
          method: "handover_cod",
          status: "pending_handover_payment",
          amount: payableAmount,
        },
        "Curbside handover payment scheduled. Please have Cash, Card, or UPI ready at vehicle delivery."
      );
    }

    // Manual UPI QR requires UTR claim and awaits admin verification; Online gateway simulation is blocked when live Razorpay is active or in production
    const isUpiManual = paymentMethod === "upi";
    if (!isUpiManual && (isRazorpayConfigured() || !isPaymentSimulationAllowed())) {
      return apiError(
        "Direct simulated gateway capture is disabled in production. Please use Razorpay checkout.",
        403
      );
    }

    if (isUpiManual && (!transactionRef || String(transactionRef).trim().length < 8)) {
      return apiError("Please enter a valid UPI Transaction / UTR reference number (min 8 characters).", 400);
    }

    // Online Payment simulation (dev/test only) or UPI QR with UTR (pending admin verification)
    const generatedRef =
      transactionRef && String(transactionRef).trim()
        ? String(transactionRef).trim()
        : `PAY_PR_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;

    const gateway = isUpiManual ? "upi" : "razorpay";
    const resolvedStatus = isUpiManual ? "pending_verification" : "captured";

    const existingRef = await prisma.payment.findUnique({
      where: { transaction_ref: generatedRef },
    });

    const isPendingSandboxGateway = Boolean(
      existingRef &&
        !isUpiManual &&
        existingRef.booking_id === booking.id &&
        existingRef.status === "pending"
    );

    if (
      existingRef &&
      !isPendingSandboxGateway &&
      (!isUpiManual ||
        existingRef.booking_id !== booking.id ||
        existingRef.payment_method !== "upi" ||
        existingRef.status !== "pending_verification")
    ) {
      return apiError(
        existingRef.status === "failed"
          ? "This UTR reference was previously rejected. Please submit a new valid UTR."
          : existingRef.status === "pending_verification"
            ? "This reference is awaiting verification for another attempt."
            : "This transaction reference has already been settled.",
        409
      );
    }

    const paymentOutcome = await prisma.$transaction(async (tx) => {
      await lockBookingForUpdate(tx, booking.id);
      const freshBooking = await tx.booking.findUnique({ where: { id: booking.id } });
      if (!freshBooking || freshBooking.deleted_at || freshBooking.status === "cancelled" || freshBooking.status === "expired") {
        throw Object.assign(new Error("This booking has been cancelled or expired."), { statusCode: 400 });
      }
      const freshTotal = Number(freshBooking.total_amount || requiredTotal || 0);

      const paymentMetadata = {
        ...((existingRef?.metadata && typeof existingRef.metadata === "object"
          ? existingRef.metadata
          : {}) as Record<string, any>),
        customer_id: customer.id,
        customer_name: customer.fullName,
        customer_phone: customer.phone,
        paid_via: isUpiManual ? "UPI QR Transfer (Awaiting Admin Verification)" : "Online Gateway (Simulated Sandbox)",
        paymentOption: body.paymentOption === "advance" && alreadyPaidAmount <= 0 ? "advance" : "full",
        advancePercentage: body.paymentOption === "advance" && alreadyPaidAmount <= 0 ? minPct : 100,
        notes,
        ...(isUpiManual ? { submittedAt: new Date().toISOString() } : { settledAt: new Date().toISOString() }),
      };

      const canReuseExisting = Boolean(existingRef && (isUpiManual || isPendingSandboxGateway));
      const createdPayment = canReuseExisting
        ? await tx.payment.update({
            where: { id: existingRef!.id },
            data: {
              gateway,
              amount: payableAmount,
              currency: "INR",
              status: resolvedStatus,
              payment_method: paymentMethod,
              metadata: paymentMetadata,
            },
          })
        : await tx.payment.create({
            data: {
              booking_id: booking.id,
              transaction_ref: generatedRef,
              gateway,
              amount: payableAmount,
              currency: "INR",
              status: resolvedStatus,
              payment_method: paymentMethod,
              metadata: paymentMetadata,
            },
          });

      const allBookingPayments = await tx.payment.findMany({
        where: { booking_id: booking.id },
      });
      const postSummary = computeBookingPaymentSummary(allBookingPayments, freshTotal);

      // Auto-confirm booking ONLY when 100% of total_amount is settled & payment is captured
      const shouldConfirm =
        resolvedStatus === "captured" &&
        freshBooking.status === "pending" &&
        postSummary.isFullyPaid;

      if (shouldConfirm) {
        await tx.booking.update({
          where: { id: booking.id },
          data: {
            status: "confirmed",
          },
        });

        await tx.bookingStatusHistory.create({
          data: {
            booking_id: booking.id,
            from_status: "pending",
            to_status: "confirmed",
            changed_by_user_id: customer.id,
            changed_by_role: "customer",
            reason: `Full payment completed (₹${payableAmount} captured via ${paymentMethod.toUpperCase()})`,
          },
        });
      }

      return { createdPayment, postSummary, becameConfirmed: shouldConfirm };
    });

    const { createdPayment: payment, postSummary, becameConfirmed } = paymentOutcome;
    const isNowConfirmed = becameConfirmed || (resolvedStatus === "captured" && postSummary.isFullyPaid);

    dispatchNotificationSafe(isNowConfirmed ? "notifyBookingConfirmed" : "notifyPaymentPending", {
      customerId: customer.id,
      customerName: booking.full_name || customer.fullName || "Customer",
      customerEmail: booking.email || customer.email,
      customerPhone: booking.phone || customer.phone || "",
      bookingCode: booking.booking_code,
      carName: booking.car_name || "Vehicle",
      startDate: booking.start_date,
      endDate: booking.end_date,
      totalAmount: Number(payment.amount),
      amount: Number(payment.amount),
      pickupLocation: booking.pickup_location,
      bookingStatus: becameConfirmed ? "confirmed" : booking.status,
      paymentStatus: payment.status,
      method: payment.payment_method,
      transactionRef: payment.transaction_ref,
    });

    return apiSuccess(
      {
        paymentId: payment.id,
        transactionRef: payment.transaction_ref,
        amount: Number(payment.amount),
        status: payment.status,
        bookingCode: booking.booking_code,
        bookingStatus: becameConfirmed ? "confirmed" : booking.status,
        isFullyPaid: postSummary.isFullyPaid,
        outstandingBalance: postSummary.outstandingBalance,
      },
      isUpiManual
        ? "UPI UTR reference submitted! Our team will verify your payment before confirming."
        : isNowConfirmed
          ? "Full payment processed successfully! Your reservation is confirmed."
          : `Advance payment of ₹${payableAmount.toLocaleString("en-IN")} received! Booking remains pending confirmation until the remaining ₹${postSummary.outstandingBalance.toLocaleString("en-IN")} is paid.`
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to process customer payment", 500);
  }
}
