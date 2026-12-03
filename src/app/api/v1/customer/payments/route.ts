import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentCustomer } from "@/server/auth/customer";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { getCustomerPayments, getCustomerPortalStats, getCustomerUnpaidBookings } from "@/server/booking";

/**
 * GET /api/v1/customer/payments
 * Fetches transaction ledger history, unpaid bookings, and financial metric aggregates for the authenticated customer.
 */
export async function GET() {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      return apiUnauthorized("Authentication required. Please log in.");
    }

    const [rawPayments, rawUnpaidBookings, stats] = await Promise.all([
      getCustomerPayments(customer.id),
      getCustomerUnpaidBookings(customer.id),
      getCustomerPortalStats(customer.id),
    ]);

    const payments = JSON.parse(JSON.stringify(rawPayments));
    const unpaidBookings = JSON.parse(JSON.stringify(rawUnpaidBookings));

    const totalCaptured = payments
      .filter((p: any) => p.status === "captured" || p.status === "successful")
      .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);

    const totalAuthorized = payments
      .filter((p: any) => p.status === "authorized")
      .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);

    const totalRefunded = payments
      .filter((p: any) => p.status === "refunded")
      .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);

    return apiSuccess({
      payments,
      unpaidBookings,
      stats: {
        totalCaptured,
        totalAuthorized,
        totalRefunded,
        totalTransactions: payments.length,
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
 * Handles non-gateway customer payment workflows:
 * - handover_cod: Customer schedules cash/POS settlement at vehicle curbside handover (booking stays pending payment)
 * - upi: Customer submits a UPI UTR reference number, recorded strictly as "pending_verification"
 *        until independently verified by an authorized administrator.
 *
 * Online card/gateway payments must use /api/v1/payments/create-order and /api/v1/payments/verify.
 */

export async function POST(req: NextRequest) {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      return apiUnauthorized("Authentication required. Please log in.");
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return apiError("Malformed payment request payload.", 400);
    }

    const { bookingId, paymentMethod, transactionRef, notes } = body;

    const bId =
      typeof bookingId === "number"
        ? bookingId
        : typeof bookingId === "string" && /^\d+$/.test(bookingId.trim())
          ? parseInt(bookingId.trim(), 10)
          : NaN;

    if (!Number.isSafeInteger(bId) || bId <= 0 || typeof paymentMethod !== "string" || !paymentMethod.trim()) {
      return apiError("Valid booking ID and payment method are required.", 400);
    }

    const normalizedMethod = paymentMethod.trim().toLowerCase();
    if (normalizedMethod !== "handover_cod" && normalizedMethod !== "upi") {
      return apiError(
        "Online gateway payments must be processed and verified through Razorpay checkout.",
        400
      );
    }

    const booking = await prisma.booking.findUnique({
      where: { id: bId },
      include: {
        payments: true,
        price_snapshot: true,
        car: true,
      },
    });

    if (!booking || booking.deleted_at) {
      return apiError("Booking not found.", 404);
    }

    if (booking.customer_id !== customer.id) {
      return apiError("Forbidden: You do not have authorization for this booking.", 403);
    }

    if (booking.status === "cancelled") {
      return apiError("Cannot submit payment for a cancelled booking.", 400);
    }

    const requiredTotal = Number(booking.total_amount || 0);

    // Check existing paid amount
    const alreadyPaidAmount = (booking.payments || [])
      .filter((p) => p.status === "captured" || p.status === "successful")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const remainingBalance = Math.max(0, requiredTotal - alreadyPaidAmount);

    if (remainingBalance <= 0 && requiredTotal > 0) {
      return apiError("This booking is already fully paid.", 400);
    }

    // Handle Payment Modes
    if (normalizedMethod === "handover_cod") {
      // Customer selected to pay at vehicle curbside handover
      await prisma.booking.update({
        where: { id: booking.id },
        data: {
          notes: typeof notes === "string" && notes.trim() ? notes.trim() : "Payment scheduled for Curbside Handover (COD / POS Terminal)",
          admin_notes: `[Customer Selected: Pay at Curbside Handover] Scheduled collection: ₹${remainingBalance.toLocaleString("en-IN")}. Payment pending vehicle handover.`,
        },
      });

      return apiSuccess(
        {
          bookingId: booking.id,
          bookingCode: booking.booking_code,
          method: "handover_cod",
          status: "pending_handover_payment",
          amount: remainingBalance,
        },
        "Curbside handover payment scheduled. Please have Cash, Card, or UPI ready at vehicle delivery."
      );
    }

    // UPI QR Transfer: UTR must be explicitly provided and NEVER auto-marks booking paid/confirmed
    const rawUtr = typeof transactionRef === "string" ? transactionRef.trim() : "";
    if (!/^[A-Za-z0-9_-]{6,64}$/.test(rawUtr)) {
      return apiError(
        "A valid UPI UTR / transaction reference (6–64 alphanumeric characters) is required.",
        400
      );
    }
    const cleanUtr = rawUtr.toUpperCase();

    const duplicateRef = await prisma.payment.findFirst({
      where: { transaction_ref: cleanUtr },
    });
    if (duplicateRef) {
      return apiError("This UTR / transaction reference has already been submitted.", 409);
    }

    let payment;
    try {
      payment = await prisma.$transaction(async (tx) => {
        const createdPayment = await tx.payment.create({
          data: {
            booking_id: booking.id,
            transaction_ref: cleanUtr,
            gateway: "upi",
            amount: remainingBalance,
            currency: "INR",
            status: "pending_verification",
            payment_method: "upi",
            metadata: {
              customer_id: customer.id,
              customer_name: customer.fullName,
              customer_phone: customer.phone,
              paid_via: "UPI QR Transfer (Awaiting Admin Verification)",
              verification_required: true,
              submitted_at: new Date().toISOString(),
              notes: typeof notes === "string" ? notes.trim() : undefined,
            },
          },
        });

        await tx.auditLog.create({
          data: {
            actor_id: customer.id,
            actor_type: "customer",
            action: "UPI_UTR_SUBMITTED",
            entity: "Payment",
            entity_id: createdPayment.id,
            after_state: {
              bookingId: booking.id,
              bookingCode: booking.booking_code,
              transactionRef: cleanUtr,
              amount: remainingBalance,
              status: "pending_verification",
            },
          },
        });

        return createdPayment;
      });
    } catch (txErr: any) {
      if (txErr?.code === "P2002") {
        return apiError("This UTR / transaction reference has already been submitted.", 409);
      }
      throw txErr;
    }

    return apiSuccess(
      {
        paymentId: payment.id,
        transactionRef: payment.transaction_ref,
        amount: Number(payment.amount),
        status: payment.status,
        bookingCode: booking.booking_code,
        bookingStatus: booking.status,
      },
      "UPI UTR submitted and pending admin verification. Your booking will be confirmed once payment is verified."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to process customer payment", 500);
  }
}
