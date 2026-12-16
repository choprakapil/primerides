import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { createRazorpayRefund } from "@/server/payments/razorpay";
import {
  allocateRefundAcrossCapturedPayments,
  computeBookingPaymentSummary,
  roundCurrency,
} from "@/server/payments/accounting";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { lockBookingForUpdate } from "@/server/payments/transaction-locks";
import { dispatchNotificationSafe } from "@/server/utils/notify-safe";

function jsonObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function parseStrictNonNegativeAmount(val: unknown): number | null {
  if (typeof val === "number") {
    return Number.isFinite(val) && val >= 0 ? roundCurrency(val) : null;
  }
  if (typeof val === "string" && /^\d+(\.\d{1,2})?$/.test(val.trim())) {
    const parsed = Number(val.trim());
    return Number.isFinite(parsed) && parsed >= 0 ? roundCurrency(parsed) : null;
  }
  return null;
}

function parseStrictPositiveAmount(val: unknown): number | null {
  const n = parseStrictNonNegativeAmount(val);
  return n !== null && n > 0 ? n : null;
}

/**
 * POST /api/v1/admin/bookings/[id]/refund
 * Triggers a race-safe, multi-payment-allocated gateway refund via Razorpay and reconciles booking ledger.
 *
 * Required RBAC: PAYMENTS_MANAGE
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.PAYMENTS_MANAGE)) {
      return apiError("Forbidden: You lack payments.manage permission to issue refunds.", 403);
    }

    const { id } = await context.params;
    const bookingId = /^\d+$/.test(String(id).trim()) ? parseInt(String(id).trim(), 10) : NaN;
    if (!Number.isSafeInteger(bookingId) || bookingId <= 0) {
      return apiError("Invalid booking ID.", 400);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return apiError("Malformed refund request payload.", 400);
    }

    // Strict input validation (Task E)
    let inputRefundAmount: number | undefined;
    if (body.refundAmount !== undefined) {
      const parsed = parseStrictPositiveAmount(body.refundAmount);
      if (parsed === null) {
        return apiError("Refund amount must be a finite positive number.", 400);
      }
      inputRefundAmount = parsed;
    }

    let penaltyAmount = 0;
    if (body.penaltyAmount !== undefined) {
      const parsedPenalty = parseStrictNonNegativeAmount(body.penaltyAmount);
      if (parsedPenalty === null) {
        return apiError("Penalty amount must be a finite non-negative number.", 400);
      }
      penaltyAmount = parsedPenalty;
    }

    let reason = "Admin triggered gateway refund";
    if (body.reason !== undefined) {
      if (typeof body.reason !== "string" || !body.reason.trim() || body.reason.trim().length > 500) {
        return apiError("Refund reason must be a non-empty string (max 500 characters).", 400);
      }
      reason = body.reason.trim();
    }

    if (body.cancelBooking !== undefined && typeof body.cancelBooking !== "boolean") {
      return apiError("cancelBooking must be a boolean.", 400);
    }
    const shouldCancel = Boolean(body.cancelBooking);
    let retryRefundRef: string | undefined;
    if (body.retryRefundRef !== undefined) {
      if (typeof body.retryRefundRef !== "string" || !body.retryRefundRef.trim()) {
        return apiError("retryRefundRef must be a non-empty string.", 400);
      }
      retryRefundRef = body.retryRefundRef.trim();
    }

    // 1. Acquire booking row lock, allocate refund across captured payments, and create durable pending lock rows
    const reservation = await prisma.$transaction(async (tx) => {
      // Fail-closed (WS1): booking row lock is mandatory.
      await lockBookingForUpdate(tx, bookingId);

      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: {
          payments: {
            orderBy: { created_at: "asc" },
          },
        },
      });

      if (!booking || booking.deleted_at) {
        return { error: "Booking not found.", status: 404 as const };
      }

      const payments = booking.payments || [];
      if (retryRefundRef) {
        const failedRefund = payments.find((payment) => {
          if (payment.payment_method !== "refund" || payment.status !== "failed") return false;
          const meta = jsonObject(payment.metadata);
          return (
            meta.internalRefundRef === retryRefundRef ||
            payment.transaction_ref === retryRefundRef
          );
        });
        if (!failedRefund) {
          return { error: "Failed Razorpay refund obligation not found.", status: 404 as const };
        }
        if ((failedRefund.gateway || "").trim().toLowerCase() !== "razorpay") {
          return { error: "Only Razorpay refund attempts may be retried here.", status: 400 as const };
        }
        const failedMeta = jsonObject(failedRefund.metadata);
        const retryCount =
          typeof failedMeta.refundRetryCount === "number" && Number.isSafeInteger(failedMeta.refundRetryCount)
            ? failedMeta.refundRetryCount
            : 0;
        if (retryCount >= 2) {
          return {
            error: "The maximum two manual Razorpay retries for this refund obligation has been reached.",
            status: 409 as const,
          };
        }
        const internalRefundRef =
          typeof failedMeta.internalRefundRef === "string" && failedMeta.internalRefundRef.trim()
            ? failedMeta.internalRefundRef.trim()
            : "";
        const originalPaymentRef =
          typeof failedMeta.original_payment_ref === "string" ? failedMeta.original_payment_ref.trim() : "";
        const retryAmount = Number(failedRefund.amount);
        if (
          !internalRefundRef ||
          !originalPaymentRef ||
          !Number.isFinite(retryAmount) ||
          retryAmount <= 0
        ) {
          return {
            error: "Refund obligation is missing authoritative amount or original payment identity.",
            status: 409 as const,
          };
        }
        const attemptRef = `rfnd_attempt_${bookingId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const priorAttempts = Array.isArray(failedMeta.refundAttemptRefs)
          ? failedMeta.refundAttemptRefs.filter((value): value is string => typeof value === "string")
          : [];
        await tx.payment.update({
          where: { id: failedRefund.id },
          data: {
            status: "pending",
            transaction_ref: attemptRef,
            metadata: {
              ...failedMeta,
              internalRefundRef,
              refundAttemptRef: attemptRef,
              refundAttemptRefs: [...priorAttempts, attemptRef],
              refundRetryCount: retryCount + 1,
              retryInitiatedAt: new Date().toISOString(),
            },
          },
        });
        return {
          error: null as null,
          booking,
          refundAmount: roundCurrency(retryAmount),
          priorRefunded: 0,
          refundableBalanceBefore: 0,
          reservedChunks: [{
            lockPaymentId: failedRefund.id,
            internalRefundRef,
            attemptRef,
            capturedPaymentId: Number(failedMeta.original_payment_id),
            originalPaymentRef,
            gateway: "razorpay",
            currency: failedRefund.currency || "INR",
            amount: roundCurrency(retryAmount),
          }],
        };
      }
      const summary = computeBookingPaymentSummary(payments, booking.total_amount);

      if (summary.grossCaptured <= 0) {
        return {
          error: "Cannot issue refund: No captured payments found for this reservation.",
          status: 400 as const,
        };
      }

      const availableRefundBalance = summary.remainingRefundableBalance;
      if (availableRefundBalance <= 0) {
        return {
          error: `Cannot issue refund: All captured funds (₹${summary.grossCaptured.toLocaleString("en-IN")}) have already been refunded or have a refund in progress.`,
          status: 400 as const,
        };
      }

      const refundAmount =
        inputRefundAmount !== undefined ? inputRefundAmount : availableRefundBalance;

      if (refundAmount > availableRefundBalance + 0.001) {
        return {
          error: `Refund amount (₹${refundAmount.toLocaleString("en-IN")}) exceeds available refundable balance of ₹${availableRefundBalance.toLocaleString("en-IN")}.`,
          status: 400 as const,
        };
      }

      if (penaltyAmount > availableRefundBalance + 0.001) {
        return {
          error: `Penalty amount (₹${penaltyAmount.toLocaleString("en-IN")}) cannot exceed refundable balance of ₹${availableRefundBalance.toLocaleString("en-IN")}.`,
          status: 400 as const,
        };
      }

      if (refundAmount + penaltyAmount > availableRefundBalance + 0.001) {
        return {
          error: `Refund (₹${refundAmount.toLocaleString("en-IN")}) plus penalty (₹${penaltyAmount.toLocaleString("en-IN")}) exceeds available balance of ₹${availableRefundBalance.toLocaleString("en-IN")}.`,
          status: 400 as const,
        };
      }

      const allocationResult = allocateRefundAcrossCapturedPayments(payments, refundAmount);
      if (!allocationResult.ok) {
        return { error: allocationResult.error, status: 400 as const };
      }

      const reservedChunks: Array<{
        lockPaymentId: number;
        internalRefundRef: string;
        attemptRef: string;
        capturedPaymentId: number;
        originalPaymentRef: string;
        gateway: string;
        currency: string;
        amount: number;
      }> = [];

      const ts = Date.now();
      for (let i = 0; i < allocationResult.allocations.length; i++) {
        const chunk = allocationResult.allocations[i];
        const internalRefundRef = `rfnd_op_${bookingId}_${i}_${ts}_${Math.random().toString(36).slice(2, 7)}`;
        const attemptRef = internalRefundRef;

        const lockPayment = await tx.payment.create({
          data: {
            booking_id: bookingId,
            amount: chunk.amount,
            currency: chunk.currency || "INR",
            status: "pending",
            gateway: chunk.gateway || "razorpay",
            transaction_ref: internalRefundRef,
            payment_method: "refund",
            metadata: {
              internalRefundRef,
              refundAttemptRef: attemptRef,
              refundAttemptRefs: [attemptRef],
              refundRetryCount: 0,
              initiated_by: "admin",
              admin_username: admin.username,
              admin_id: admin.id,
              reason,
              penaltyAmount,
              original_payment_id: chunk.capturedPaymentId,
              original_payment_ref: chunk.originalPaymentRef,
              allocation_index: i + 1,
              total_allocations: allocationResult.allocations.length,
              lock_created_at: new Date().toISOString(),
            },
          },
        });

        reservedChunks.push({
          lockPaymentId: lockPayment.id,
          internalRefundRef,
          attemptRef,
          capturedPaymentId: chunk.capturedPaymentId,
          originalPaymentRef: chunk.originalPaymentRef,
          gateway: chunk.gateway,
          currency: chunk.currency,
          amount: chunk.amount,
        });
      }

      return {
        error: null as null,
        booking,
        refundAmount,
        priorRefunded: summary.completedRefunds,
        refundableBalanceBefore: availableRefundBalance,
        reservedChunks,
      };
    });

    if (reservation.error !== null) {
      return apiError(reservation.error, reservation.status);
    }

    const {
      booking,
      refundAmount,
      priorRefunded,
      refundableBalanceBefore,
      reservedChunks,
    } = reservation;

    // 2. Execute Gateway Refunds OUTSIDE the DB transaction
    const chunkOutcomes: Array<{
      chunk: (typeof reservedChunks)[number];
      ok: boolean;
      gatewayRefund?: Awaited<ReturnType<typeof createRazorpayRefund>>;
      errorMessage?: string;
    }> = [];

    for (const chunk of reservedChunks) {
      try {
        const gatewayRefund = await createRazorpayRefund({
          paymentId: chunk.originalPaymentRef,
          amountInRupees: chunk.amount,
          notes: {
            bookingCode: booking.booking_code,
            bookingId: String(booking.id),
            internalRefundRef: chunk.internalRefundRef,
            refundAttemptRef: chunk.attemptRef,
            originalPaymentRef: chunk.originalPaymentRef,
            admin: admin.username,
            adminId: String(admin.id),
            reason,
          },
        });
        chunkOutcomes.push({ chunk, ok: true, gatewayRefund });
      } catch (gatewayErr: any) {
        console.error("[AdminRefund:GatewayError] Razorpay refund failed:", gatewayErr);
        chunkOutcomes.push({
          chunk,
          ok: false,
          errorMessage: gatewayErr?.message || "Unknown error from payment gateway",
        });
      }
    }

    const anySucceeded = chunkOutcomes.some((o) => o.ok);
    const anyFailed = chunkOutcomes.some((o) => !o.ok);

    // 3. Reconcile each chunk result safely (respecting webhook races & status mapping)
    await prisma.$transaction(async (tx) => {
      let processedSum = 0;
      let pendingSum = 0;

      for (const outcome of chunkOutcomes) {
        const currentLock = await tx.payment.findUnique({
          where: { id: outcome.chunk.lockPaymentId },
        });

        // If webhook already reconciled this lock row to "refunded", preserve it idempotently
        if (currentLock?.status === "refunded") {
          processedSum = roundCurrency(processedSum + outcome.chunk.amount);
          continue;
        }

        if (!outcome.ok || !outcome.gatewayRefund) {
          await tx.payment.update({
            where: { id: outcome.chunk.lockPaymentId },
            data: {
              status: "failed",
              metadata: {
                ...(currentLock?.metadata && typeof currentLock.metadata === "object"
                  ? (currentLock.metadata as object)
                  : {}),
                internalRefundRef: outcome.chunk.internalRefundRef,
                refundAttemptRef: outcome.chunk.attemptRef,
                original_payment_id: outcome.chunk.capturedPaymentId,
                original_payment_ref: outcome.chunk.originalPaymentRef,
                failed_error: outcome.errorMessage,
                failed_at: new Date().toISOString(),
              },
            },
          });
          continue;
        }

        const gw = outcome.gatewayRefund;
        const targetStatus = gw.mappedStatus; // 'refunded' | 'pending' | 'failed'
        if (targetStatus === "refunded") {
          processedSum = roundCurrency(processedSum + outcome.chunk.amount);
        } else if (targetStatus === "pending") {
          pendingSum = roundCurrency(pendingSum + outcome.chunk.amount);
        }

        await tx.payment.update({
          where: { id: outcome.chunk.lockPaymentId },
          data: {
            status: targetStatus,
            transaction_ref: gw.id,
            metadata: {
              ...(currentLock?.metadata && typeof currentLock.metadata === "object"
                ? (currentLock.metadata as object)
                : {}),
              internalRefundRef: outcome.chunk.internalRefundRef,
              refundAttemptRef: outcome.chunk.attemptRef,
              gatewayRefundId: gw.id,
              original_payment_id: outcome.chunk.capturedPaymentId,
              original_payment_ref: outcome.chunk.originalPaymentRef,
              gateway_refund_status: gw.status,
              needs_investigation: gw.needsInvestigation,
              ...(targetStatus === "refunded"
                ? { refunded_at: new Date().toISOString() }
                : targetStatus === "pending"
                  ? { initiated_at: new Date().toISOString() }
                  : { failed_at: new Date().toISOString() }),
            },
          },
        });
      }

      // Only transition booking to cancelled if requested AND no gateway chunk failed
      const canCancelBooking = shouldCancel && !anyFailed && (processedSum > 0 || pendingSum > 0);
      if (canCancelBooking && booking.status !== "cancelled") {
        await tx.booking.update({
          where: { id: bookingId },
          data: { status: "cancelled" },
        });

        await tx.cancellation.upsert({
          where: { booking_id: bookingId },
          create: {
            booking_id: bookingId,
            reason,
            cancelled_by: "admin",
            refund_amount: processedSum,
            penalty_amount: penaltyAmount,
            processed_at: processedSum > 0 && pendingSum === 0 ? new Date() : null,
          },
          update: {
            reason,
            cancelled_by: "admin",
            refund_amount: roundCurrency(priorRefunded + processedSum),
            penalty_amount: penaltyAmount,
            processed_at: processedSum > 0 && pendingSum === 0 ? new Date() : null,
          },
        });
      }

      if (anySucceeded) {
        const refs = chunkOutcomes
          .filter((o) => o.ok && o.gatewayRefund)
          .map((o) => o.gatewayRefund!.id)
          .join(", ");

        await tx.bookingStatusHistory.create({
          data: {
            booking_id: bookingId,
            from_status: booking.status,
            to_status: canCancelBooking ? "cancelled" : booking.status,
            changed_by_user_id: admin.id,
            changed_by_role: `admin (${admin.username})`,
            reason: `Admin refund of ₹${roundCurrency(processedSum + pendingSum).toLocaleString("en-IN")} (${
              pendingSum > 0 ? "pending gateway settlement" : "processed"
            }) via ${refs}. ${canCancelBooking ? "Reservation cancelled." : ""} Reason: ${reason}`,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: anyFailed && !anySucceeded ? "ADMIN_REFUND_FAILED" : "ADMIN_REFUND_PROCESSED",
          entity: "Booking",
          entity_id: bookingId,
          before_state: {
            bookingStatus: booking.status,
            refundableBalance: refundableBalanceBefore,
          },
          after_state: {
            adminId: admin.id,
            adminUsername: admin.username,
            reason,
            penaltyAmount,
            requestedAmount: refundAmount,
            processedAmount: processedSum,
            pendingAmount: pendingSum,
            failedChunks: chunkOutcomes.filter((o) => !o.ok).length,
            bookingStatus: canCancelBooking ? "cancelled" : booking.status,
            refundIds: chunkOutcomes
              .filter((o) => o.ok && o.gatewayRefund)
              .map((o) => ({
                id: o.gatewayRefund!.id,
                internalRefundRef: o.chunk.internalRefundRef,
                originalPaymentRef: o.chunk.originalPaymentRef,
                status: o.gatewayRefund!.mappedStatus,
                rawStatus: o.gatewayRefund!.status,
              })),
          },
          ip_address: req.headers.get("x-forwarded-for") || "unknown",
          user_agent: req.headers.get("user-agent") || "unknown",
        },
      });
    });

    if (anyFailed && !anySucceeded) {
      const firstErr = chunkOutcomes.find((o) => !o.ok)?.errorMessage || "Unknown error from payment gateway";
      return apiError(`Gateway refund failed: ${firstErr}.`, 502);
    }

    if (anyFailed) {
      return apiError(
        "Partial gateway refund failure: one or more payment allocations failed at gateway. Check payment ledger for reconciliation.",
        502
      );
    }

    const successfulOutcomes = chunkOutcomes.filter((o) => o.ok && o.gatewayRefund);
    const hasPendingRefund = successfulOutcomes.some((o) => o.gatewayRefund!.mappedStatus === "pending");
    const hasFailedStatus = successfulOutcomes.some((o) => o.gatewayRefund!.mappedStatus === "failed");

    if (hasFailedStatus && !hasPendingRefund && successfulOutcomes.every((o) => o.gatewayRefund!.mappedStatus === "failed")) {
      return apiError("Gateway reported refund status as failed.", 502);
    }

    const primaryRefundId = successfulOutcomes[0]?.gatewayRefund?.id;
    const remainingBalance = Math.max(0, roundCurrency(refundableBalanceBefore - refundAmount));
    const finalStatus = hasPendingRefund ? "pending" : "refunded";

    dispatchNotificationSafe("notifyRefundUpdate", {
      customerId: booking.customer_id ?? undefined,
      customerName: booking.full_name || "Valued Customer",
      customerPhone: booking.phone || "",
      customerEmail: booking.email,
      bookingCode: booking.booking_code,
      amount: refundAmount,
      status: hasPendingRefund ? "pending" : "refunded",
      refundRef: primaryRefundId,
      reason,
    });

    return apiSuccess({
      success: true,
      refundId: primaryRefundId,
      refundIds: successfulOutcomes.map((o) => o.gatewayRefund!.id),
      refundStatus: finalStatus,
      refundAmount,
      remainingBalance,
      bookingStatus: shouldCancel ? "cancelled" : booking.status,
      message:
        finalStatus === "pending"
          ? `Refund of ₹${refundAmount.toLocaleString("en-IN")} initiated and pending gateway confirmation (Ref: ${primaryRefundId}).`
          : `Successfully processed refund of ₹${refundAmount.toLocaleString("en-IN")} (Ref: ${primaryRefundId}).`,
    });
  } catch (err: any) {
    console.error("[AdminRefund:Exception]", err);
    return apiError(err.message || "Failed to process admin refund.", 500);
  }
}
