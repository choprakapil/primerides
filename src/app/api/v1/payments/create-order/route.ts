import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentCustomer } from "@/server/auth/customer";
import { getCurrentAdmin } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { createRazorpayOrder } from "@/server/payments/razorpay";
import { computeBookingPaymentSummary, roundCurrency } from "@/server/payments/accounting";
import { paymentRateLimiter } from "@/lib/rateLimit";
import { lockBookingForUpdate } from "@/server/payments/transaction-locks";

const IN_PROGRESS_ORDER_LOCK_TTL_MS = 30_000;

/**
 * POST /api/v1/payments/create-order
 * Creates (or idempotently reuses) a verified Razorpay order for an eligible booking.
 * Amount is computed strictly server-side inside a locked transaction.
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

    const body = await req.json().catch(() => null);
    const bookingId = body && typeof body === "object" ? (body as Record<string, unknown>).bookingId : undefined;

    const bId =
      typeof bookingId === "number"
        ? bookingId
        : typeof bookingId === "string" && /^\d+$/.test(bookingId.trim())
          ? parseInt(bookingId.trim(), 10)
          : NaN;

    if (!Number.isSafeInteger(bId) || bId <= 0) {
      return apiError("A valid bookingId is required.", 400);
    }

    const publicKeyId =
      process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";

    // Phase 1: Lock booking inside transaction, check eligibility, reuse open matching order, or reserve creation lock
    const phase1 = await prisma.$transaction(async (tx) => {
      // Fail-closed (WS1): booking row lock is mandatory.
      await lockBookingForUpdate(tx, bId);

      const booking = await tx.booking.findUnique({
        where: { id: bId },
        include: {
          customer: true,
          car: true,
          price_snapshot: true,
          payments: true,
        },
      });

      if (!booking || booking.deleted_at) {
        return { kind: "error" as const, error: "Booking reservation not found.", status: 404 as const };
      }

      if (customer && !admin && booking.customer_id !== customer.id) {
        return {
          kind: "error" as const,
          error: "Unauthorized: You do not have permission to pay for this reservation.",
          status: 403 as const,
        };
      }

      if (booking.status === "cancelled") {
        return {
          kind: "error" as const,
          error: "Cannot process payment for a cancelled reservation.",
          status: 400 as const,
        };
      }

      const paymentSummary = computeBookingPaymentSummary(
        booking.payments || [],
        booking.total_amount
      );
      const remainingBalance = paymentSummary.outstandingBalance;

      if (remainingBalance <= 0) {
        return { kind: "error" as const, error: "This booking is already fully paid.", status: 400 as const };
      }

      const remainingPaise = Math.round(remainingBalance * 100);
      const allPendingRazorpay = (booking.payments || []).filter(
        (p) =>
          p.status === "pending" &&
          p.gateway === "razorpay" &&
          p.payment_method !== "refund"
      );

      // Check for an active in-progress order creation lock (< 30s) or clean up stale expired locks (> 30s)
      const nowMs = Date.now();
      for (const pendingRow of allPendingRazorpay) {
        const meta =
          pendingRow.metadata && typeof pendingRow.metadata === "object"
            ? (pendingRow.metadata as Record<string, unknown>)
            : {};
        if (meta.creatingOrder === true) {
          const createdMs = pendingRow.created_at ? new Date(pendingRow.created_at).getTime() : nowMs;
          if (nowMs - createdMs < IN_PROGRESS_ORDER_LOCK_TTL_MS) {
            return {
              kind: "error" as const,
              error: "Payment order initialization is already in progress. Please wait a moment and retry.",
              status: 409 as const,
            };
          }
          await tx.payment.update({
            where: { id: pendingRow.id },
            data: {
              status: "failed",
              metadata: {
                ...meta,
                failedReason: "stale_order_lock_expired",
                expiredAt: new Date().toISOString(),
              },
            },
          });
        }
      }

      // Locate open, valid Razorpay order matching the current exact balance & INR currency
      const openValidOrders = allPendingRazorpay.filter((p) => {
        const meta =
          p.metadata && typeof p.metadata === "object" ? (p.metadata as Record<string, unknown>) : {};
        return !meta.creatingOrder && typeof p.transaction_ref === "string" && p.transaction_ref.startsWith("order_");
      });

      const exactMatchingOrder = openValidOrders.find(
        (p) =>
          Math.round(roundCurrency(Number(p.amount || 0)) * 100) === remainingPaise &&
          String(p.currency || "INR").toUpperCase() === "INR"
      );

      // Supersede any stale pending Razorpay orders whose amount/currency no longer matches remainingBalance
      for (const stale of openValidOrders) {
        if (exactMatchingOrder && stale.id === exactMatchingOrder.id) continue;
        const staleMeta =
          stale.metadata && typeof stale.metadata === "object" ? (stale.metadata as Record<string, unknown>) : {};
        await tx.payment.update({
          where: { id: stale.id },
          data: {
            status: "failed",
            metadata: {
              ...staleMeta,
              supersededReason: "superseded_due_to_balance_or_new_order",
              supersededAt: new Date().toISOString(),
            },
          },
        });
      }

      const customerName = booking.full_name || booking.customer?.full_name || "Customer";
      const customerPhone = booking.phone || booking.customer?.phone || "";
      const customerEmail = booking.email || booking.customer?.email || "";
      const carName = booking.car_name || booking.car?.name || "Self-Drive Vehicle";

      if (exactMatchingOrder) {
        const existingMeta =
          exactMatchingOrder.metadata && typeof exactMatchingOrder.metadata === "object"
            ? (exactMatchingOrder.metadata as Record<string, unknown>)
            : {};
        await tx.payment.update({
          where: { id: exactMatchingOrder.id },
          data: {
            metadata: {
              ...existingMeta,
              lastReusedAt: new Date().toISOString(),
            },
          },
        });

        return {
          kind: "reuse" as const,
          data: {
            orderId: exactMatchingOrder.transaction_ref,
            amount: remainingPaise,
            amountInRupees: remainingBalance,
            currency: "INR",
            keyId: publicKeyId,
            bookingId: booking.id,
            bookingCode: booking.booking_code,
            customerName,
            customerPhone,
            customerEmail,
            isMock: Boolean(existingMeta.isMock),
            reused: true,
          },
        };
      }

      // Reserve short-lived order-creation lock so two concurrent requests cannot create two orders
      const lockRef = `order_lock_${booking.id}_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
      const lockRow = await tx.payment.create({
        data: {
          booking_id: booking.id,
          transaction_ref: lockRef,
          gateway: "razorpay",
          payment_method: "online_gateway",
          amount: remainingBalance,
          currency: "INR",
          status: "pending",
          metadata: {
            creatingOrder: true,
            lockRef,
            createdAt: new Date().toISOString(),
          },
        },
      });

      return {
        kind: "create" as const,
        lockPaymentId: lockRow.id,
        lockRef,
        bookingId: booking.id,
        bookingCode: booking.booking_code,
        remainingBalance,
        customerName,
        customerPhone,
        customerEmail,
        carName,
      };
    });

    if (phase1.kind === "error") {
      return apiError(phase1.error, phase1.status);
    }

    if (phase1.kind === "reuse") {
      return apiSuccess(phase1.data, "Existing pending Razorpay payment order reused safely.");
    }

    // Phase 2: Create Razorpay order outside DB transaction
    let order;
    try {
      order = await createRazorpayOrder({
        bookingId: phase1.bookingId,
        amountInRupees: phase1.remainingBalance,
        currency: "INR",
        notes: {
          bookingCode: phase1.bookingCode,
          customerName: phase1.customerName,
          carName: phase1.carName,
        },
      });
    } catch (gatewayErr: any) {
      // Mark creation lock failed so subsequent retry immediately succeeds
      await prisma.payment.update({
        where: { id: phase1.lockPaymentId },
        data: {
          status: "failed",
          metadata: {
            creatingOrder: false,
            lockRef: phase1.lockRef,
            failedReason: gatewayErr?.message || "Razorpay order creation failed",
            failedAt: new Date().toISOString(),
          },
        },
      }).catch(() => undefined);
      throw gatewayErr;
    }

    // Phase 3: Finalize the reserved payment record with the authoritative Razorpay order ID, amount, and currency
    await prisma.payment.update({
      where: { id: phase1.lockPaymentId },
      data: {
        transaction_ref: order.id,
        amount: phase1.remainingBalance,
        currency: order.currency || "INR",
        status: "pending",
        payment_method: "online_gateway",
        metadata: {
          creatingOrder: false,
          orderId: order.id,
          receipt: order.receipt,
          isMock: order.isMock,
          amountPaise: order.amount,
          createdAt: new Date().toISOString(),
        },
      },
    });

    return apiSuccess(
      {
        orderId: order.id,
        amount: order.amount, // in paise
        amountInRupees: phase1.remainingBalance,
        currency: order.currency,
        keyId: order.keyId,
        bookingId: phase1.bookingId,
        bookingCode: phase1.bookingCode,
        customerName: phase1.customerName,
        customerPhone: phase1.customerPhone,
        customerEmail: phase1.customerEmail,
        isMock: order.isMock,
      },
      "Razorpay payment order generated successfully."
    );
  } catch (err: any) {
    console.error("Error creating Razorpay order:", err);
    return apiError(err.message || "Failed to create payment order", 500);
  }
}
