import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentCustomer } from "@/server/auth/customer";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import {
  getCustomerPaymentsPaginated,
  getCustomerPortalStats,
  getCustomerUnpaidBookingsPaginated,
} from "@/server/booking";
import { computeBookingPaymentSummary, toSafeCurrencyAmount } from "@/server/payments/accounting";
import { lockBookingForUpdate } from "@/server/payments/transaction-locks";
import { dispatchNotificationSafe } from "@/server/utils/notify-safe";

function parsePageParam(raw: string | null, fallback = 1, max = 10000): number {
  if (!raw || !/^\d+$/.test(raw.trim())) return fallback;
  return Math.min(max, Math.max(1, parseInt(raw.trim(), 10)));
}

/**
 * GET /api/v1/customer/payments
 * Fetches paginated transaction history & unpaid bookings plus lifetime financial metric aggregates
 * computed from the complete customer dataset (independent of pagination).
 */
export async function GET(req?: NextRequest) {
  try {
    const customer = await getCurrentCustomer(req);
    if (!customer) {
      return apiUnauthorized("Authentication required. Please log in.");
    }

    const searchParams = req ? new URL(req.url).searchParams : null;
    const paymentsPage = parsePageParam(searchParams?.get("paymentsPage") ?? searchParams?.get("page") ?? null, 1);
    const paymentsLimit = parsePageParam(searchParams?.get("paymentsLimit") ?? searchParams?.get("limit") ?? null, 20, 50);
    const unpaidPage = parsePageParam(searchParams?.get("unpaidPage") ?? null, 1);
    const unpaidLimit = parsePageParam(searchParams?.get("unpaidLimit") ?? null, 10, 50);

    const [paginatedPayments, allPaymentsForTotals, paginatedUnpaid, stats] = await Promise.all([
      getCustomerPaymentsPaginated(customer.id, paymentsPage, paymentsLimit),
      prisma.payment.findMany({
        where: {
          booking: {
            customer_id: customer.id,
            deleted_at: null,
          },
        },
        select: {
          id: true,
          amount: true,
          status: true,
          payment_method: true,
          gateway: true,
          metadata: true,
          transaction_ref: true,
          created_at: true,
        },
      }),
      getCustomerUnpaidBookingsPaginated(customer.id, unpaidPage, unpaidLimit),
      getCustomerPortalStats(customer.id),
    ]);

    const payments = JSON.parse(JSON.stringify(paginatedPayments.payments));
    const unpaidBookings = JSON.parse(JSON.stringify(paginatedUnpaid.unpaidBookings));
    const lifetimeSummary = computeBookingPaymentSummary(allPaymentsForTotals, 0);

    return apiSuccess({
      payments,
      paymentsPagination: paginatedPayments.pagination,
      unpaidBookings,
      unpaidPagination: paginatedUnpaid.pagination,
      stats: {
        totalCaptured: lifetimeSummary.grossCaptured,
        netPaid: lifetimeSummary.netPaid,
        pendingPayments: lifetimeSummary.pendingPayments,
        pendingVerification: lifetimeSummary.pendingVerification,
        manuallyVerified: lifetimeSummary.manuallyVerified,
        totalAuthorized: lifetimeSummary.authorizedHolds,
        totalRefunded: lifetimeSummary.completedRefunds,
        completedRefundCount: lifetimeSummary.completedRefundCount,
        pendingRefunds: lifetimeSummary.pendingRefunds,
        pendingRefundCount: lifetimeSummary.pendingRefundCount,
        failedRefunds: lifetimeSummary.failedRefunds,
        failedRefundCount: lifetimeSummary.failedRefundCount,
        hasConflictingDuplicateRefunds: lifetimeSummary.hasConflictingDuplicateRefunds,
        requiresReconciliation: lifetimeSummary.requiresReconciliation,
        outstandingBalance: paginatedUnpaid.totalOutstandingBalance,
        unpaidBookingsCount: paginatedUnpaid.unpaidCount,
        totalTransactions: allPaymentsForTotals.length,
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
    const customer = await getCurrentCustomer(req);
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

    const cleanNotes = typeof notes === "string" ? notes.trim() : "";
    let cleanUtr = "";

    if (normalizedMethod === "upi") {
      // UPI QR Transfer: UTR must be explicitly provided and NEVER auto-marks booking paid/confirmed
      const rawUtr = typeof transactionRef === "string" ? transactionRef.trim() : "";
      if (!/^[A-Za-z0-9_-]{6,64}$/.test(rawUtr)) {
        return apiError(
          "A valid UPI UTR / transaction reference (6–64 alphanumeric characters) is required.",
          400
        );
      }
      cleanUtr = rawUtr.toUpperCase();
    }

    let txResult;
    try {
      txResult = await prisma.$transaction(async (tx) => {
        // Mandatory FOR UPDATE lock on the booking row inside the transaction
        await lockBookingForUpdate(tx, bId);

        const booking = await tx.booking.findUnique({
          where: { id: bId },
          include: {
            payments: true,
            price_snapshot: true,
            car: true,
          },
        });

        if (!booking || booking.deleted_at) {
          return { kind: "error" as const, error: "Booking not found.", status: 404 as const };
        }

        if (booking.customer_id !== customer.id) {
          return {
            kind: "error" as const,
            error: "Forbidden: You do not have authorization for this booking.",
            status: 403 as const,
          };
        }

        if (booking.status === "cancelled") {
          return {
            kind: "error" as const,
            error: "Cannot submit payment for a cancelled booking.",
            status: 400 as const,
          };
        }

        const safeBookingTotal = toSafeCurrencyAmount(booking.total_amount);
        const totalPaise = Math.round(safeBookingTotal * 100);
        if (totalPaise <= 0) {
          return {
            kind: "error" as const,
            error: "Cannot submit payment: Booking has an invalid, zero, or negative total amount.",
            status: 400 as const,
          };
        }

        const summary = computeBookingPaymentSummary(booking.payments || [], safeBookingTotal);
        const remainingBalance = summary.outstandingBalance;

        if (Math.round(remainingBalance * 100) <= 0) {
          return { kind: "error" as const, error: "This booking is already fully paid.", status: 400 as const };
        }

        if (normalizedMethod === "handover_cod") {
          if (booking.status === "completed") {
            return {
              kind: "error" as const,
              error: "Cannot schedule curbside handover payment for a completed trip.",
              status: 400 as const,
            };
          }

          await tx.booking.update({
            where: { id: booking.id },
            data: {
              notes: cleanNotes || "Payment scheduled for Curbside Handover (COD / POS Terminal)",
              admin_notes: `[Customer Selected: Pay at Curbside Handover] Scheduled collection: ₹${remainingBalance.toLocaleString("en-IN")}. Payment pending vehicle handover.`,
            },
          });

          await tx.auditLog.create({
            data: {
              actor_id: null,
              actor_type: "customer",
              action: "CUSTOMER_COD_SCHEDULED",
              entity: "Booking",
              entity_id: booking.id,
              after_state: {
                bookingId: booking.id,
                customerId: customer.id,
                bookingCode: booking.booking_code,
                method: "handover_cod",
                scheduledAmount: remainingBalance,
              },
            },
          });

          return {
            kind: "cod" as const,
            booking,
            remainingBalance,
          };
        }

        // Reject duplicate pending UPI UTR submissions for the same booking (one active pending verification at a time)
        const existingPendingUtr = (booking.payments || []).find(
          (p) => p.status === "pending_verification" && p.payment_method !== "refund"
        );
        if (existingPendingUtr) {
          return {
            kind: "error" as const,
            error: `A payment reference (${existingPendingUtr.transaction_ref}) is already pending admin verification for this booking.`,
            status: 409 as const,
          };
        }

        // Check global UTR uniqueness inside the locked transaction
        const duplicateRef = await tx.payment.findFirst({
          where: { transaction_ref: cleanUtr },
        });
        if (duplicateRef) {
          return {
            kind: "error" as const,
            error: "This UTR / transaction reference has already been submitted.",
            status: 409 as const,
          };
        }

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
              notes: cleanNotes || undefined,
            },
          },
        });

        await tx.auditLog.create({
          data: {
            actor_id: null,
            actor_type: "customer",
            action: "UPI_UTR_SUBMITTED",
            entity: "Payment",
            entity_id: createdPayment.id,
            after_state: {
              bookingId: booking.id,
              customerId: customer.id,
              bookingCode: booking.booking_code,
              transactionRef: cleanUtr,
              amount: remainingBalance,
              status: "pending_verification",
            },
          },
        });

        return {
          kind: "upi" as const,
          booking,
          payment: createdPayment,
        };
      });
    } catch (txErr: any) {
      if (txErr?.code === "P2002") {
        return apiError("This UTR / transaction reference has already been submitted.", 409);
      }
      throw txErr;
    }

    if (txResult.kind === "error") {
      return apiError(txResult.error, txResult.status);
    }

    if (txResult.kind === "cod") {
      dispatchNotificationSafe("notifyPaymentPending", {
        customerId: customer.id,
        customerName: txResult.booking.full_name || customer.fullName || "Customer",
        customerPhone: txResult.booking.phone || customer.phone || "",
        customerEmail: txResult.booking.email || customer.email,
        bookingCode: txResult.booking.booking_code,
        carName: txResult.booking.car_name || "Vehicle",
        amount: txResult.remainingBalance,
        method: "Pay at Handover (Cash / POS)",
      });

      return apiSuccess(
        {
          bookingId: txResult.booking.id,
          bookingCode: txResult.booking.booking_code,
          method: "handover_cod",
          status: "pending_handover_payment",
          amount: txResult.remainingBalance,
        },
        "Curbside handover payment scheduled. Please have Cash, Card, or UPI ready at vehicle delivery."
      );
    }

    dispatchNotificationSafe("notifyPaymentPending", {
      customerId: customer.id,
      customerName: txResult.booking.full_name || customer.fullName || "Customer",
      customerPhone: txResult.booking.phone || customer.phone || "",
      customerEmail: txResult.booking.email || customer.email,
      bookingCode: txResult.booking.booking_code,
      carName: txResult.booking.car_name || "Vehicle",
      amount: Number(txResult.payment.amount),
      method: "UPI UTR Transfer",
      transactionRef: txResult.payment.transaction_ref,
    });

    return apiSuccess(
      {
        paymentId: txResult.payment.id,
        transactionRef: txResult.payment.transaction_ref,
        amount: Number(txResult.payment.amount),
        status: txResult.payment.status,
        bookingCode: txResult.booking.booking_code,
        bookingStatus: txResult.booking.status,
      },
      "UPI UTR submitted and pending admin verification. Your booking will be confirmed once payment is verified."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to process customer payment", 500);
  }
}
