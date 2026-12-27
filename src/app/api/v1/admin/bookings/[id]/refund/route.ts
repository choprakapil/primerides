import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, hasLocationAccess, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { createRazorpayRefund, isGatewayRefundEligible } from "@/server/payments/razorpay";
import {
  allocateRefundAcrossCapturedPayments,
  computeBookingPaymentSummary,
  roundCurrency,
} from "@/server/payments/accounting";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { canTransitionBooking, type BookingStatus } from "@/shared/domain";
import { lockBookingForUpdate } from "@/server/payments/transaction-locks";
import { dispatchNotificationSafe } from "@/server/utils/notify-safe";
import { recordForensicEvent } from "@/server/logging/forensic";

/**
 * POST /api/v1/admin/bookings/[id]/refund
 * Triggers a Razorpay gateway refund (for live Razorpay pay_* payments) or records
 * a verified offline ledger refund (for Cash / POS / UPI / manual settlements).
 *
 * Required RBAC: BOOKINGS_MANAGE or PAYMENTS_MANAGE
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (
      !hasAdminPermission(admin, [
        ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
        ADMIN_PERMISSIONS.PAYMENTS_MANAGE,
      ])
    ) {
      return apiError("Forbidden: You lack permission to issue refunds.", 403);
    }

    const { id } = await context.params;
    const bookingId = parseInt(id, 10);
    if (isNaN(bookingId)) return apiError("Invalid booking ID.", 400);

    const body = await req.json().catch(() => ({}));
    const {
      refundAmount: inputRefundAmount,
      reason = "Admin triggered refund",
      cancelBooking = false,
      penaltyAmount = 0,
      refundChannel = "auto", // "auto" | "offline"
    } = body;

    const cleanReason = String(reason || "").trim() || "Admin triggered refund";
    const parsedPenalty = Number(penaltyAmount);
    if (penaltyAmount !== undefined && penaltyAmount !== null && penaltyAmount !== "" && (!Number.isFinite(parsedPenalty) || parsedPenalty < 0)) {
      return apiError("Penalty amount must be a non-negative number.", 400);
    }
    const cleanPenaltyAmount = Math.max(0, roundCurrency(Number.isFinite(parsedPenalty) ? parsedPenalty : 0));

    // Phase 1: Acquire booking row lock, validate live balance, and create durable refund reservation rows
    const reservation = await prisma.$transaction(async (tx) => {
      await lockBookingForUpdate(tx, bookingId);

      const lockedBooking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { payments: { orderBy: { created_at: "asc" } }, car: { select: { location_id: true } } },
      });

      if (!lockedBooking || lockedBooking.deleted_at) {
        return { error: "Booking not found.", statusCode: 404 as const };
      }
      if (!hasLocationAccess(admin, lockedBooking.location_id ?? lockedBooking.car?.location_id)) {
        return { error: "Forbidden: Booking belongs to a hub outside your assigned location scope.", statusCode: 403 as const };
      }

      const inFlightRefund = (lockedBooking.payments || []).some(
        (p) => p.payment_method === "refund" && p.status === "pending"
      );
      if (inFlightRefund) {
        return {
          error: "A refund is already in progress for this reservation. Wait for completion or refresh.",
          statusCode: 409 as const,
        };
      }

      const paymentSummary = computeBookingPaymentSummary(
        lockedBooking.payments || [],
        Number(lockedBooking.total_amount || 0)
      );
      const refundableBalance = roundCurrency(paymentSummary.remainingRefundableBalance);

      if (paymentSummary.grossCaptured <= 0) {
        return {
          error: "Cannot issue refund: No captured payments found for this reservation.",
          statusCode: 400 as const,
        };
      }

      if (refundableBalance <= 0) {
        return {
          error: `Cannot issue refund: All captured funds (₹${paymentSummary.grossCaptured.toLocaleString("en-IN")}) have already been refunded.`,
          statusCode: 400 as const,
        };
      }

      const parsedInput =
        inputRefundAmount !== undefined && inputRefundAmount !== null && inputRefundAmount !== ""
          ? roundCurrency(Number(inputRefundAmount))
          : refundableBalance;

      if (!Number.isFinite(parsedInput) || parsedInput <= 0) {
        return { error: "Refund amount must be a positive number.", statusCode: 400 as const };
      }

      if (parsedInput > roundCurrency(refundableBalance + 0.01)) {
        return {
          error: `Refund amount (₹${parsedInput.toLocaleString("en-IN")}) exceeds available refundable balance of ₹${refundableBalance.toLocaleString("en-IN")}.`,
          statusCode: 400 as const,
        };
      }

      const refundAmount = Math.min(parsedInput, refundableBalance);
      const allocationResult = allocateRefundAcrossCapturedPayments(
        lockedBooking.payments || [],
        refundAmount
      );

      if (!allocationResult.ok) {
        return { error: allocationResult.error, statusCode: 400 as const };
      }

      const remainingBalance = Math.max(0, roundCurrency(refundableBalance - refundAmount));
      const reservedChunks: Array<{
        lockPaymentId: number;
        lockRef: string;
        amount: number;
        gateway: string;
        originalPaymentId: number;
        originalPaymentRef: string;
        mode: "razorpay" | "offline";
      }> = [];

      const ts = Date.now();
      for (let i = 0; i < allocationResult.allocations.length; i++) {
        const chunk = allocationResult.allocations[i];
        const ref = chunk.originalPaymentRef.trim();
        const gw = chunk.gateway.trim().toLowerCase();
        const isRealRazorpayPayment =
          refundChannel !== "offline" && isGatewayRefundEligible(gw, ref);

        const offlineGateway = gw === "cash" || gw === "admin_pos" || gw === "upi" ? gw : "offline";
        const lockRef = isRealRazorpayPayment
          ? `rfnd_adm_${bookingId}_${i}_${ts}_${Math.random().toString(36).slice(2, 6)}`
          : `RFND_OFF_${ts}_${chunk.capturedPaymentId}_${i}`;

        const lockRow = await tx.payment.create({
          data: {
            booking_id: bookingId,
            amount: chunk.amount,
            currency: "INR",
            status: "pending",
            gateway: isRealRazorpayPayment ? "razorpay" : refundChannel === "offline" ? "offline" : offlineGateway,
            transaction_ref: lockRef,
            payment_method: "refund",
            metadata: {
              initiated_by: "admin",
              admin_username: admin.username,
              admin_id: admin.id,
              reason: cleanReason,
              refund_mode: isRealRazorpayPayment ? "razorpay" : "offline",
              original_payment_id: chunk.capturedPaymentId,
              original_payment_ref: ref,
              internalRefundRef: lockRef,
              lock_created_at: new Date().toISOString(),
            },
          },
        });

        reservedChunks.push({
          lockPaymentId: lockRow.id,
          lockRef,
          amount: chunk.amount,
          gateway: isRealRazorpayPayment ? "razorpay" : refundChannel === "offline" ? "offline" : offlineGateway,
          originalPaymentId: chunk.capturedPaymentId,
          originalPaymentRef: ref,
          mode: isRealRazorpayPayment ? "razorpay" : "offline",
        });
      }

      return {
        error: null as null,
        booking: lockedBooking,
        paymentSummary,
        refundableBalance,
        refundAmount,
        remainingBalance,
        reservedChunks,
      };
    });

    if (reservation.error !== null) {
      return apiError(reservation.error, reservation.statusCode);
    }

    const { booking, paymentSummary, refundableBalance, refundAmount, remainingBalance, reservedChunks } = reservation;

    // Phase 2: Execute external Razorpay refund calls OUTSIDE database lock
    const outcomes: Array<{
      chunk: (typeof reservedChunks)[number];
      ok: boolean;
      refundId?: string;
      mappedStatus?: "refunded" | "pending" | "failed";
      rawStatus?: string;
      errorDetail?: string;
    }> = [];

    for (const chunk of reservedChunks) {
      if (chunk.mode === "razorpay") {
        try {
          const gatewayRefund = await createRazorpayRefund({
            paymentId: chunk.originalPaymentRef,
            amountInRupees: chunk.amount,
            notes: {
              bookingCode: booking.booking_code,
              bookingId: String(booking.id),
              admin: admin.username,
              adminId: String(admin.id),
              reason: cleanReason,
              internalRefundRef: chunk.lockRef,
            },
          });
          outcomes.push({
            chunk,
            ok: gatewayRefund.mappedStatus !== "failed",
            refundId: gatewayRefund.id,
            mappedStatus: gatewayRefund.mappedStatus,
            rawStatus: gatewayRefund.status,
            errorDetail: gatewayRefund.mappedStatus === "failed" ? "Razorpay marked refund as failed." : undefined,
          });
        } catch (gatewayErr: any) {
          console.error("[AdminRefund:GatewayError] Razorpay refund failed:", gatewayErr);
          const detail =
            gatewayErr?.error?.description ||
            gatewayErr?.message ||
            "Unknown error from Razorpay gateway";
          outcomes.push({
            chunk,
            ok: false,
            errorDetail: detail,
          });
        }
      } else {
        outcomes.push({
          chunk,
          ok: true,
          refundId: undefined, // Keep durable RFND_OFF_* lockRef
          mappedStatus: "refunded",
          rawStatus: "processed",
        });
      }
    }

    const firstFailed = outcomes.find((o) => !o.ok);
    const canCancelCurrent = canTransitionBooking((booking.status || "pending") as BookingStatus, "cancelled");
    const shouldCancel = Boolean(cancelBooking) && !firstFailed && canCancelCurrent;

    // Phase 3: Finalize lock rows atomically (preserving any successful chunks even if another failed)
    const finalizedRefs: string[] = [];
    let processedSum = 0;
    let pendingSum = 0;
    await prisma.$transaction(async (tx) => {
      await lockBookingForUpdate(tx, bookingId);

      for (const out of outcomes) {
        const existingLock = await tx.payment.findUnique({ where: { id: out.chunk.lockPaymentId } });
        const prevMeta = (existingLock?.metadata && typeof existingLock.metadata === "object" ? existingLock.metadata : {}) as Record<string, any>;

        if (existingLock?.status === "refunded") {
          // Already finalized via concurrent webhook; avoid P2002 collision on transaction_ref
          finalizedRefs.push(existingLock.transaction_ref);
          processedSum += Number(existingLock.amount || out.chunk.amount);
          continue;
        }

        if (!out.ok) {
          await tx.payment.update({
            where: { id: out.chunk.lockPaymentId },
            data: {
              status: "failed",
              metadata: {
                ...prevMeta,
                failed_error: out.errorDetail,
                failed_at: new Date().toISOString(),
              },
            },
          });
        } else {
          const finalRef = out.refundId || existingLock?.transaction_ref || `RFND_${out.chunk.lockPaymentId}`;
          const existingSameRef = out.refundId
            ? await tx.payment.findUnique({ where: { transaction_ref: finalRef } })
            : null;
          if (existingSameRef && existingSameRef.id !== out.chunk.lockPaymentId) {
            await tx.payment.delete({ where: { id: out.chunk.lockPaymentId } }).catch(() => null);
            finalizedRefs.push(finalRef);
            if (existingSameRef.status === "refunded") {
              processedSum += Number(existingSameRef.amount || out.chunk.amount);
            } else {
              pendingSum += Number(existingSameRef.amount || out.chunk.amount);
            }
            continue;
          }
          finalizedRefs.push(finalRef);
          if ((out.mappedStatus || "refunded") === "refunded") {
            processedSum += out.chunk.amount;
          } else {
            pendingSum += out.chunk.amount;
          }
          await tx.payment.update({
            where: { id: out.chunk.lockPaymentId },
            data: {
              status: out.mappedStatus || "refunded",
              transaction_ref: finalRef,
              metadata: {
                ...prevMeta,
                gatewayRefundId: finalRef,
                gateway_refund_status: out.rawStatus,
                remaining_refundable_balance: remainingBalance,
                ...(out.mappedStatus === "refunded" ? { refunded_at: new Date().toISOString() } : {}),
              },
            },
          });
        }
      }

      processedSum = roundCurrency(processedSum);
      pendingSum = roundCurrency(pendingSum);

      if (shouldCancel && booking.status !== "cancelled") {
        await tx.booking.update({
          where: { id: bookingId },
          data: { status: "cancelled" },
        });

        if (booking.coupon_id) {
          await tx.coupon.updateMany({
            where: { id: booking.coupon_id, used_count: { gt: 0 } },
            data: { used_count: { decrement: 1 } },
          });
        }

        await tx.cancellation.upsert({
          where: { booking_id: bookingId },
          create: {
            booking_id: bookingId,
            reason: cleanReason,
            cancelled_by: "admin",
            refund_amount: refundAmount,
            penalty_amount: cleanPenaltyAmount,
            processed_at: pendingSum === 0 && processedSum > 0 ? new Date() : null,
          },
          update: {
            reason: cleanReason,
            cancelled_by: "admin",
            refund_amount: roundCurrency(paymentSummary.completedRefunds + processedSum + pendingSum),
            penalty_amount: cleanPenaltyAmount,
            processed_at: pendingSum === 0 && processedSum > 0 ? new Date() : null,
          },
        });
      }

      await tx.bookingStatusHistory.create({
        data: {
          booking_id: bookingId,
          from_status: booking.status,
          to_status: shouldCancel ? "cancelled" : booking.status,
          changed_by_user_id: admin.id,
          changed_by_role: `admin (${admin.username})`,
          reason: firstFailed
            ? `Partial/failed admin refund (${finalizedRefs.join(", ") || "none succeeded"}; ₹${roundCurrency(processedSum + pendingSum).toLocaleString("en-IN")} initiated): ${firstFailed.errorDetail}`
            : `Admin refund of ₹${refundAmount.toLocaleString("en-IN")} (${pendingSum > 0 ? "initiated/pending" : "processed"}: ${finalizedRefs.join(", ")}). ${shouldCancel ? "Reservation cancelled. " : ""}Reason: ${cleanReason}`,
        },
      });

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: firstFailed ? "ADMIN_REFUND_FAILED" : "ADMIN_REFUND_PROCESSED",
          entity: "Booking",
          entity_id: bookingId,
          before_state: { status: booking.status, refundableBalance },
          after_state: {
            status: shouldCancel ? "cancelled" : booking.status,
            refundAmount: roundCurrency(processedSum + pendingSum),
            processedAmount: processedSum,
            pendingAmount: pendingSum,
            remainingBalance,
            refundRefs: finalizedRefs,
            reason: cleanReason,
            error: firstFailed?.errorDetail || null,
          },
        },
      });
    });

    if (firstFailed) {
      return apiError(
        `Razorpay refund failed for payment ${firstFailed.chunk.originalPaymentRef} (₹${firstFailed.chunk.amount.toLocaleString("en-IN")}): ${firstFailed.errorDetail}. You can switch to Manual / Offline Refund if this amount was returned directly via bank transfer/cash.`,
        502
      );
    }

    const primaryRefundId = finalizedRefs.join(", ");
    const notifyRefundStatus = pendingSum > 0 && processedSum === 0 ? "pending" : "refunded";

    recordForensicEvent({
      category: "PAYMENT",
      action: "ADMIN_REFUND_PROCESSED",
      actorType: "admin",
      actorId: admin.id,
      actorLabel: admin.username,
      entity: "Booking",
      entityId: bookingId,
      bookingCode: booking.booking_code,
      paymentRef: primaryRefundId,
      amount: refundAmount,
      summary: `Admin ${admin.username} refunded ₹${refundAmount} on ${booking.booking_code} (${primaryRefundId})`,
      meta: {
        remainingBalance,
        cancelled: shouldCancel,
        reason: cleanReason,
        refundStatus: notifyRefundStatus,
      },
    });

    dispatchNotificationSafe("notifyRefundUpdate", {
      customerId: booking.customer_id ?? undefined,
      customerName: booking.full_name || "Valued Customer",
      customerPhone: booking.phone || "",
      customerEmail: booking.email,
      bookingCode: booking.booking_code,
      amount: refundAmount,
      status: notifyRefundStatus,
      refundRef: primaryRefundId,
      reason: cleanReason,
    });

    return apiSuccess({
      success: true,
      refundId: primaryRefundId,
      refundAmount,
      remainingBalance,
      bookingStatus: shouldCancel ? "cancelled" : booking.status,
      message: `Successfully processed refund of ₹${refundAmount.toLocaleString("en-IN")} (Ref: ${primaryRefundId}).`,
    });
  } catch (err: any) {
    console.error("[AdminRefund:Exception]", err);
    recordForensicEvent({
      category: "ERROR",
      severity: "critical",
      action: "ADMIN_REFUND_ERROR",
      summary: `Admin refund failed: ${err?.message || "Unknown error"}`,
      meta: { error: err?.message },
    });
    return apiError(err.message || "Failed to process admin refund.", 500);
  }
}
