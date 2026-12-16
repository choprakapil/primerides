import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/client";
import { verifyWebhookSignature } from "@/server/payments/razorpay";
import {
  computeBookingPaymentSummary,
  roundCurrency,
  toSafeCurrencyAmount,
} from "@/server/payments/accounting";
import { notifyBookingConfirmed } from "@/server/notifications";
import { dispatchNotificationSafe } from "@/server/utils/notify-safe";

function safeJsonObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return { ...(value as Record<string, unknown>) };
  }
  return {};
}

function toPaise(value: unknown): number {
  return Math.round(toSafeCurrencyAmount(value) * 100);
}

/**
 * POST /api/v1/payments/webhook
 * Processes incoming asynchronous Razorpay events (order.paid, payment.captured, payment.failed,
 * refund.processed, refund.failed, refund.speed_changed).
 * Verifies authenticity via HMAC SHA-256 with RAZORPAY_WEBHOOK_SECRET and acquires mandatory
 * InnoDB FOR UPDATE locks with full in-transaction authoritative state re-reads.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature");

    if (!signature) {
      return NextResponse.json(
        { success: false, error: "Missing x-razorpay-signature header." },
        { status: 400 }
      );
    }

    // Verify cryptographic webhook signature against raw request body
    const isValid = verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      console.warn("Invalid Razorpay webhook signature received.");
      return NextResponse.json(
        { success: false, error: "Invalid webhook signature." },
        { status: 400 }
      );
    }

    let eventData: any;
    try {
      eventData = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { success: false, error: "Malformed webhook JSON payload." },
        { status: 400 }
      );
    }

    const event = eventData?.event;
    const payload = eventData?.payload;
    if (!event || !payload || typeof payload !== "object") {
      return NextResponse.json(
        { success: false, error: "Invalid webhook event payload." },
        { status: 400 }
      );
    }

    console.log(`Received Razorpay webhook event: ${event}`);

    if (event === "payment.captured" || event === "order.paid") {
      const paymentEntity = payload.payment?.entity;
      const orderEntity = payload.order?.entity;
      const orderId =
        typeof paymentEntity?.order_id === "string"
          ? paymentEntity.order_id.trim()
          : typeof orderEntity?.id === "string"
            ? orderEntity.id.trim()
            : "";
      const paymentId = typeof paymentEntity?.id === "string" ? paymentEntity.id.trim() : "";

      if (!orderId || !paymentId) {
        return NextResponse.json(
          { success: false, error: "Webhook capture event missing order_id or payment_id." },
          { status: 400 }
        );
      }

      if (paymentEntity?.status !== "captured") {
        return NextResponse.json(
          {
            success: false,
            error: `Ignored non-captured payment status: ${String(paymentEntity?.status || "unknown")}.`,
          },
          { status: 400 }
        );
      }

      if (paymentEntity?.order_id && String(paymentEntity.order_id).trim() !== orderId) {
        return NextResponse.json(
          { success: false, error: "Webhook payment order_id mismatch." },
          { status: 400 }
        );
      }

      const actualAmountPaise = Number(paymentEntity?.amount);
      const actualCurrency = String(paymentEntity?.currency || "").toUpperCase();
      if (!Number.isFinite(actualAmountPaise) || actualAmountPaise <= 0 || !actualCurrency) {
        return NextResponse.json(
          { success: false, error: "Invalid captured payment amount or currency in webhook." },
          { status: 400 }
        );
      }

      // Pre-transaction candidate discovery by stored orderId or paymentId
      const candidatePayment = await prisma.payment.findFirst({
        where: {
          AND: [
            { OR: [{ payment_method: null }, { payment_method: { not: "refund" } }] },
            { OR: [{ transaction_ref: orderId }, { transaction_ref: paymentId }] },
          ],
        },
        include: {
          booking: {
            include: { customer: true, car: true },
          },
        },
      });

      if (!candidatePayment || !candidatePayment.booking || candidatePayment.booking.deleted_at) {
        return NextResponse.json({
          success: true,
          received: true,
          ignored: "no_matching_payment_record",
        });
      }

      if (
        candidatePayment.status === "successful" ||
        candidatePayment.status === "captured" ||
        candidatePayment.status === "refunded" ||
        candidatePayment.payment_method === "refund"
      ) {
        return NextResponse.json({ success: true, received: true, alreadyProcessed: true });
      }

      if (candidatePayment.booking.status === "cancelled") {
        return NextResponse.json(
          { success: false, error: "Cannot capture payment for a cancelled booking." },
          { status: 400 }
        );
      }

      // Cross-booking replay check before entering transaction
      const conflictPayment = await prisma.payment.findFirst({
        where: {
          booking_id: { not: candidatePayment.booking_id },
          OR: [{ transaction_ref: paymentId }, { transaction_ref: orderId }],
        },
      });
      if (conflictPayment) {
        return NextResponse.json(
          { success: false, error: "Payment reference is linked to another reservation." },
          { status: 409 }
        );
      }

      // Fast pre-check against stored amount & currency before locking
      if (Math.round(actualAmountPaise) !== toPaise(candidatePayment.amount)) {
        return NextResponse.json(
          { success: false, error: "Webhook payment amount mismatch with stored payment record." },
          { status: 400 }
        );
      }
      if (actualCurrency !== String(candidatePayment.currency || "INR").toUpperCase()) {
        return NextResponse.json(
          { success: false, error: "Webhook payment currency mismatch." },
          { status: 400 }
        );
      }

      const txResult = await prisma.$transaction(async (tx) => {
        // 1. Mandatory InnoDB FOR UPDATE lock on the booking row
        await tx.$queryRaw`SELECT id FROM tbl_bookings WHERE id = ${candidatePayment.booking_id} FOR UPDATE`;

        // 2. Re-read authoritative payment, booking, and all booking payment records inside the transaction
        const [authPayment, authBooking] = await Promise.all([
          tx.payment.findUnique({ where: { id: candidatePayment.id } }),
          tx.booking.findUnique({
            where: { id: candidatePayment.booking_id },
            include: { customer: true, car: true, payments: true },
          }),
        ]);

        if (!authPayment || !authBooking || authBooking.deleted_at) {
          return { kind: "ignored" as const };
        }

        if (authPayment.booking_id !== authBooking.id || authPayment.payment_method === "refund") {
          return { kind: "error" as const, error: "Payment-booking association mismatch.", status: 409 as const };
        }

        const authMeta = safeJsonObject(authPayment.metadata);
        const matchesOrderOrPayment =
          authPayment.transaction_ref === orderId ||
          authPayment.transaction_ref === paymentId ||
          authMeta.orderId === orderId ||
          authMeta.razorpay_order_id === orderId;

        if (!matchesOrderOrPayment) {
          return {
            kind: "error" as const,
            error: "Authoritative payment record no longer matches Razorpay order.",
            status: 409 as const,
          };
        }

        if (
          authPayment.status === "successful" ||
          authPayment.status === "captured" ||
          authPayment.status === "refunded"
        ) {
          return { kind: "already_processed" as const };
        }

        if (authPayment.status === "failed") {
          return {
            kind: "error" as const,
            error: "Payment attempt has already transitioned to failed.",
            status: 409 as const,
          };
        }

        if (authBooking.status === "cancelled") {
          return {
            kind: "error" as const,
            error: "Cannot capture payment for a cancelled booking.",
            status: 400 as const,
          };
        }

        // Validate booking total inside transaction (reject zero/negative/invalid/non-finite)
        const safeBookingTotal = toSafeCurrencyAmount(authBooking.total_amount);
        const bookingTotalPaise = Math.round(safeBookingTotal * 100);
        if (!Number.isFinite(safeBookingTotal) || bookingTotalPaise <= 0) {
          return {
            kind: "error" as const,
            error: "Cannot capture payment: Booking has an invalid, zero, or negative total amount.",
            status: 400 as const,
          };
        }

        // Re-validate authoritative amount (integer paise) and currency inside transaction
        const expectedAuthPaise = toPaise(authPayment.amount);
        const expectedAuthCurrency = String(authPayment.currency || "INR").toUpperCase();
        if (expectedAuthPaise <= 0 || Math.round(actualAmountPaise) !== expectedAuthPaise) {
          return {
            kind: "error" as const,
            error: "Authoritative payment amount mismatch inside transaction.",
            status: 400 as const,
          };
        }
        if (actualCurrency !== expectedAuthCurrency) {
          return {
            kind: "error" as const,
            error: "Authoritative payment currency mismatch inside transaction.",
            status: 400 as const,
          };
        }

        // Cross-booking uniqueness re-check inside transaction
        const txConflict = await tx.payment.findFirst({
          where: {
            booking_id: { not: authBooking.id },
            OR: [{ transaction_ref: paymentId }, { transaction_ref: orderId }],
          },
        });
        if (txConflict) {
          return {
            kind: "error" as const,
            error: "Payment reference is linked to another reservation.",
            status: 409 as const,
          };
        }

        const allBookingPayments = authBooking.payments || [];
        const otherPayments = allBookingPayments.filter((p) => p.id !== authPayment.id);
        const otherSummary = computeBookingPaymentSummary(otherPayments, safeBookingTotal);
        const outstandingBeforePaise = Math.round(otherSummary.outstandingBalance * 100);

        // Prevent duplicate/over-capture when booking has already been paid by a concurrent/newer payment
        if (outstandingBeforePaise < expectedAuthPaise) {
          const blockedClaim = await tx.payment.updateMany({
            where: {
              id: authPayment.id,
              booking_id: authBooking.id,
              status: { notIn: ["successful", "captured", "refunded", "failed"] },
            },
            data: {
              status: "failed",
              metadata: {
                ...authMeta,
                duplicateBlockedReason: "webhook_capture_blocked_booking_already_paid",
                blockedGatewayPaymentId: paymentId,
                blockedAt: new Date().toISOString(),
              },
            },
          });

          if (blockedClaim.count > 0) {
            await tx.auditLog.create({
              data: {
                actor_id: null,
                actor_type: "system",
                action: "WEBHOOK_OVERPAYMENT_DUPLICATE_CAPTURE_BLOCKED",
                entity: "Payment",
                entity_id: authPayment.id,
                after_state: {
                  bookingId: authBooking.id,
                  orderId,
                  paymentId,
                  existingNetPaid: otherSummary.netPaid,
                  outstandingBeforeAttempt: otherSummary.outstandingBalance,
                },
              },
            });
          }
          return { kind: "overpayment_blocked" as const };
        }

        // Conditional atomic claim prevents concurrent webhook/callback duplicate capture
        const claim = await tx.payment.updateMany({
          where: {
            id: authPayment.id,
            booking_id: authBooking.id,
            status: { notIn: ["successful", "captured", "refunded"] },
          },
          data: {
            status: "successful",
            transaction_ref: paymentId,
            payment_method: paymentEntity?.method || "razorpay_webhook",
            metadata: {
              ...authMeta,
              webhookCapturedAt: new Date().toISOString(),
              razorpayEvent: event,
              orderId,
              paymentId,
              verifiedAmountPaise: Math.round(actualAmountPaise),
              verifiedCurrency: actualCurrency,
            },
          },
        });

        if (claim.count === 0) {
          return { kind: "already_processed" as const };
        }

        const afterSummary = computeBookingPaymentSummary(
          [
            ...otherPayments,
            {
              ...authPayment,
              status: "successful",
              payment_method: paymentEntity?.method || "online_gateway",
            },
          ],
          safeBookingTotal
        );
        if (Math.round(afterSummary.outstandingBalance * 100) <= 0) {
          await tx.payment.updateMany({
            where: {
              booking_id: authBooking.id,
              id: { not: authPayment.id },
              gateway: "razorpay",
              status: "pending",
              OR: [{ payment_method: null }, { payment_method: { not: "refund" } }],
            },
            data: {
              status: "failed",
            },
          });
        }

        const bookingClaim = await tx.booking.updateMany({
          where: { id: authBooking.id, status: "pending" },
          data: { status: "confirmed" },
        });

        if (bookingClaim.count > 0) {
          await tx.bookingStatusHistory.create({
            data: {
              booking_id: authBooking.id,
              from_status: "pending",
              to_status: "confirmed",
              changed_by_role: "system",
              reason: `Razorpay webhook (${event}) verified payment ${paymentId}.`,
            },
          });
        }

        await tx.auditLog.create({
          data: {
            actor_id: null,
            actor_type: "system",
            action: "WEBHOOK_PAYMENT_CAPTURED",
            entity: "Payment",
            entity_id: authPayment.id,
            before_state: { status: authPayment.status, bookingStatus: authBooking.status },
            after_state: {
              status: "successful",
              event,
              paymentId,
              orderId,
              amountPaise: Math.round(actualAmountPaise),
            },
          },
        });

        return { kind: "captured" as const, booking: authBooking };
      });

      if (txResult.kind === "error") {
        return NextResponse.json({ success: false, error: txResult.error }, { status: txResult.status });
      }

      if (txResult.kind === "overpayment_blocked") {
        return NextResponse.json(
          { success: false, error: "Duplicate capture blocked: reservation already settled." },
          { status: 409 }
        );
      }

      if (txResult.kind === "ignored") {
        return NextResponse.json({
          success: true,
          received: true,
          ignored: "no_matching_payment_record",
        });
      }

      if (txResult.kind === "already_processed") {
        return NextResponse.json({ success: true, received: true, alreadyProcessed: true });
      }

      if (txResult.kind === "captured" && txResult.booking) {
        const b = txResult.booking;
        notifyBookingConfirmed({
          customerId: b.customer_id ?? undefined,
          customerName: b.full_name || b.customer?.full_name || "Customer",
          customerEmail: b.email || b.customer?.email,
          customerPhone: b.phone || b.customer?.phone || "",
          bookingCode: b.booking_code,
          carName: b.car_name || b.car?.name || "Vehicle",
          startDate: b.start_date,
          endDate: b.end_date,
          totalAmount: Number(b.total_amount || 0),
          pickupLocation: b.pickup_location,
          bookingStatus: b.status,
          paymentStatus: "captured",
        }).catch((err) => console.error("Webhook notification error:", err));
      }
    } else if (event === "payment.failed") {
      const paymentEntity = payload.payment?.entity;
      const orderId =
        typeof paymentEntity?.order_id === "string" ? paymentEntity.order_id.trim() : "";

      if (orderId) {
        const prePayment = await prisma.payment.findFirst({
          where: {
            AND: [
              { transaction_ref: orderId },
              { OR: [{ payment_method: null }, { payment_method: { not: "refund" } }] },
            ],
          },
          select: { id: true, booking_id: true },
        });

        if (prePayment) {
          await prisma.$transaction(async (tx) => {
            // Mandatory booking row lock to avoid races against capture/verify
            await tx.$queryRaw`SELECT id FROM tbl_bookings WHERE id = ${prePayment.booking_id} FOR UPDATE`;

            const authPayment = await tx.payment.findUnique({
              where: { id: prePayment.id },
            });

            if (
              !authPayment ||
              authPayment.payment_method === "refund" ||
              !["pending", "authorized", "pending_verification"].includes(authPayment.status)
            ) {
              return;
            }

            const existingMeta = safeJsonObject(authPayment.metadata);
            const failureReason =
              typeof paymentEntity?.error_description === "string" &&
              paymentEntity.error_description.trim()
                ? paymentEntity.error_description.trim()
                : "Payment failed via gateway";
            const failureCode =
              typeof paymentEntity?.error_code === "string" ? paymentEntity.error_code.trim() : undefined;

            await tx.payment.updateMany({
              where: {
                id: authPayment.id,
                booking_id: authPayment.booking_id,
                AND: [
                  { OR: [{ payment_method: null }, { payment_method: { not: "refund" } }] },
                  { status: { in: ["pending", "authorized", "pending_verification"] } },
                ],
              },
              data: {
                status: "failed",
                metadata: {
                  ...existingMeta,
                  failureReason,
                  ...(failureCode ? { failureCode } : {}),
                  failedAt: new Date().toISOString(),
                },
              },
            });
          });

          try {
            const failedBooking = await prisma.booking?.findUnique?.({
              where: { id: prePayment.booking_id },
            });
            if (failedBooking) {
              dispatchNotificationSafe("notifyPaymentFailed", {
                customerId: failedBooking.customer_id ?? undefined,
                customerName: failedBooking.full_name || "Valued Customer",
                customerPhone: failedBooking.phone || "",
                customerEmail: failedBooking.email,
                bookingCode: failedBooking.booking_code,
                carName: failedBooking.car_name || "Vehicle",
                amount: Number(failedBooking.total_amount || 0),
                reason:
                  typeof paymentEntity?.error_description === "string" &&
                  paymentEntity.error_description.trim()
                    ? paymentEntity.error_description.trim()
                    : "Payment failed via gateway",
              });
            }
          } catch {}
        }
      }
    } else if (event === "refund.processed") {
      const refundEntity = payload.refund?.entity;
      const refundId = typeof refundEntity?.id === "string" ? refundEntity.id.trim() : "";
      const paymentId =
        typeof refundEntity?.payment_id === "string" ? refundEntity.payment_id.trim() : "";
      const internalRefundRef =
        typeof refundEntity?.notes?.internalRefundRef === "string"
          ? refundEntity.notes.internalRefundRef.trim()
          : "";
      const amountPaise = Number(refundEntity?.amount);
      const amountInRupees = Number.isFinite(amountPaise) ? roundCurrency(amountPaise / 100) : NaN;
      const webhookCurrency = String(refundEntity?.currency || "").toUpperCase();

      if (!refundId || !Number.isFinite(amountPaise) || amountPaise <= 0 || !webhookCurrency) {
        return NextResponse.json(
          { success: false, error: "Invalid refund.processed payload." },
          { status: 400 }
        );
      }

      if (refundEntity?.status !== "processed") {
        return NextResponse.json(
          {
            success: false,
            error: `Ignored refund.processed event with non-processed status: ${String(refundEntity?.status || "unknown")}.`,
          },
          { status: 400 }
        );
      }

      // Locate original captured payment strictly by paymentId (never trust notes.bookingId alone)
      const preCaptured = paymentId
        ? await prisma.payment.findFirst({
            where: {
              transaction_ref: paymentId,
              payment_method: { not: "refund" },
              status: { in: ["captured", "successful"] },
            },
            include: { booking: true },
          })
        : null;

      let preExistingRefund = await prisma.payment.findFirst({
        where: {
          payment_method: "refund",
          OR: [
            { transaction_ref: refundId },
            ...(internalRefundRef ? [{ transaction_ref: internalRefundRef }] : []),
            ...(internalRefundRef
              ? [{ metadata: { path: "internalRefundRef", equals: internalRefundRef } }]
              : []),
            { metadata: { path: "gatewayRefundId", equals: refundId } },
          ],
        },
        select: { id: true, booking_id: true, amount: true, status: true, metadata: true },
      });

      if (!preCaptured) {
        await prisma.auditLog.create({
          data: {
            actor_id: null,
            actor_type: "system",
            action: "WEBHOOK_UNMATCHED_REFUND_FOR_RECONCILIATION",
            entity: "Payment",
            entity_id: preExistingRefund?.id ?? null,
            after_state: {
              event,
              refundId,
              paymentId: paymentId || null,
              internalRefundRef: internalRefundRef || null,
              amountInRupees,
              currency: webhookCurrency,
              reason: "Original captured payment not found for refund payment_id",
            },
          },
        });
        return NextResponse.json({
          success: true,
          received: true,
          unmatched: true,
          loggedForReconciliation: true,
        });
      }

      const txResult = await prisma.$transaction(async (tx) => {
        // 1. Mandatory InnoDB FOR UPDATE lock on the booking row
        await tx.$queryRaw`SELECT id FROM tbl_bookings WHERE id = ${preCaptured.booking_id} FOR UPDATE`;

        // 2. Re-read booking and ALL associated payment/refund rows inside the transaction
        const authBooking = await tx.booking.findUnique({
          where: { id: preCaptured.booking_id },
          include: { payments: true },
        });
        if (!authBooking || authBooking.deleted_at) {
          return { status: "unmatched" as const };
        }

        const bookingPayments = authBooking.payments || [];

        const authCaptured = bookingPayments.find(
          (p) =>
            p.transaction_ref === paymentId &&
            p.payment_method !== "refund" &&
            (p.status === "captured" || p.status === "successful")
        );
        if (!authCaptured) {
          return { status: "unmatched" as const };
        }

        // Validate currency against authoritative captured payment
        const expectedCurrency = String(authCaptured.currency || "INR").toUpperCase();
        if (webhookCurrency !== expectedCurrency) {
          return { status: "currency_mismatch" as const };
        }

        // Re-read existing refund inside locked booking dataset (or by ID if created with lock)
        let existingRefund =
          bookingPayments.find(
              (p) =>
                p.payment_method === "refund" &&
                (p.transaction_ref === refundId ||
                  (internalRefundRef ? p.transaction_ref === internalRefundRef : false) ||
                  (internalRefundRef
                    ? safeJsonObject(p.metadata).internalRefundRef === internalRefundRef
                    : false) ||
                  safeJsonObject(p.metadata).gatewayRefundId === refundId)
          ) || null;

        if (!existingRefund && preExistingRefund) {
          // Verify if preExistingRefund belongs to a different booking -> cross-booking mismatch!
          if (preExistingRefund.booking_id !== authBooking.id) {
            return { status: "booking_mismatch" as const };
          }
          existingRefund =
            (await tx.payment.findUnique({ where: { id: preExistingRefund.id } })) || null;
        }

        if (!existingRefund) {
          existingRefund =
            bookingPayments.find((p) => {
              if (p.payment_method !== "refund" || p.status !== "pending") return false;
              const meta = safeJsonObject(p.metadata);
              const origRef =
                typeof meta.original_payment_ref === "string"
                  ? meta.original_payment_ref
                  : typeof meta.originalPaymentRef === "string"
                    ? meta.originalPaymentRef
                    : "";
              return origRef === paymentId && toPaise(p.amount) === Math.round(amountPaise);
            }) || null;
        }

        if (existingRefund) {
          if (existingRefund.booking_id !== authBooking.id) {
            return { status: "booking_mismatch" as const };
          }
          const existingMeta = safeJsonObject(existingRefund.metadata);
          const existingOrigRef =
            typeof existingMeta.original_payment_ref === "string"
              ? existingMeta.original_payment_ref
              : typeof existingMeta.originalPaymentRef === "string"
                ? existingMeta.originalPaymentRef
                : "";
          if (existingOrigRef && existingOrigRef !== paymentId) {
            return { status: "payment_mismatch" as const };
          }
          if (toPaise(existingRefund.amount) !== Math.round(amountPaise)) {
            return { status: "amount_mismatch" as const };
          }
          if (existingRefund.status === "refunded") {
            return { status: "already_processed" as const };
          }
        }

        const alreadyByRefundId = bookingPayments.find(
          (p) =>
            p.payment_method === "refund" &&
            (p.transaction_ref === refundId ||
              safeJsonObject(p.metadata).gatewayRefundId === refundId) &&
            p.status === "refunded"
        );
        if (alreadyByRefundId) {
          return { status: "already_processed" as const };
        }

        const otherPaymentsForBalance = existingRefund
          ? bookingPayments.filter((p) => p.id !== existingRefund!.id)
          : bookingPayments;
        const summary = computeBookingPaymentSummary(
          otherPaymentsForBalance,
          authBooking.total_amount
        );

        if (summary.hasConflictingDuplicateRefunds) {
          return { status: "reconciliation_conflict" as const };
        }

        const priorRefundsOnCapturedPaise = otherPaymentsForBalance
          .filter(
            (p) =>
              p.payment_method === "refund" &&
              (p.status === "refunded" || p.status === "pending")
          )
          .filter((p) => {
            const m = safeJsonObject(p.metadata);
            return m.original_payment_ref === paymentId || m.originalPaymentRef === paymentId;
          })
          .reduce((s, p) => s + toPaise(p.amount), 0);

        const maxForCapturedPaise = Math.max(
          0,
          toPaise(authCaptured.amount) - priorRefundsOnCapturedPaise
        );
         const refundablePaise = Math.round(summary.remainingRefundableBalance * 100);
        const reqRefundPaise = Math.round(amountPaise);

        if (reqRefundPaise > refundablePaise || reqRefundPaise > maxForCapturedPaise) {
          return { status: "exceeds_balance" as const };
        }

        if (existingRefund) {
          const claim = await tx.payment.updateMany({
            where: {
              id: existingRefund.id,
              booking_id: authBooking.id,
              status: { in: ["pending", "failed"] },
            },
            data: {
              status: "refunded",
              transaction_ref: refundId,
              metadata: {
                ...safeJsonObject(existingRefund.metadata),
                gatewayRefundId: refundId,
                original_payment_id: authCaptured.id,
                original_payment_ref: paymentId,
                webhookProcessedAt: new Date().toISOString(),
                razorpayRefundStatus: refundEntity.status,
                speedProcessed: refundEntity.speed_processed,
              },
            },
          });

          if (claim.count === 0) {
            return { status: "already_processed" as const };
          }

          await tx.auditLog.create({
            data: {
              actor_id: null,
              actor_type: "system",
              action: "WEBHOOK_REFUND_PROCESSED",
              entity: "Payment",
              entity_id: existingRefund.id,
              before_state: { status: existingRefund.status },
              after_state: {
                status: "refunded",
                refundId,
                paymentId,
                amount: amountInRupees,
                event,
              },
            },
          });

          return { status: "updated" as const };
        }

        // External refund initiated directly in Razorpay Dashboard (validated under booking lock)
        const createdPayment = await tx.payment.create({
          data: {
            booking_id: authBooking.id,
            amount: amountInRupees,
            currency: webhookCurrency,
            status: "refunded",
            gateway: authCaptured.gateway || "razorpay",
            transaction_ref: refundId,
            payment_method: "refund",
            metadata: {
              source: "razorpay_dashboard_webhook",
              razorpayEvent: "refund.processed",
              gatewayRefundId: refundId,
              original_payment_id: authCaptured.id,
              original_payment_ref: paymentId,
              originalPaymentRef: paymentId,
              reconciledAt: new Date().toISOString(),
              speedProcessed: refundEntity.speed_processed,
              notes: refundEntity.notes,
            },
          },
        });

        await tx.cancellation.upsert({
          where: { booking_id: authBooking.id },
          create: {
            booking_id: authBooking.id,
            reason: refundEntity.notes?.reason || "Refund processed via Razorpay Dashboard",
            cancelled_by: "gateway_webhook",
            refund_amount: amountInRupees,
            penalty_amount: 0,
            processed_at: new Date(),
          },
          update: {
            refund_amount: roundCurrency(
              (Math.round(summary.completedRefunds * 100) + reqRefundPaise) / 100
            ),
            processed_at: new Date(),
          },
        });

        await tx.auditLog.create({
          data: {
            actor_id: null,
            actor_type: "system",
            action: "WEBHOOK_EXTERNAL_REFUND_RECONCILED",
            entity: "Payment",
            entity_id: createdPayment.id,
            after_state: {
              booking_id: authBooking.id,
              refundId,
              paymentId,
              amount: amountInRupees,
              source: "razorpay_webhook",
            },
          },
        });

        return { status: "created" as const };
      });

      if (txResult.status === "unmatched") {
        await prisma.auditLog.create({
          data: {
            actor_id: null,
            actor_type: "system",
            action: "WEBHOOK_UNMATCHED_REFUND_FOR_RECONCILIATION",
            entity: "Payment",
            entity_id: preExistingRefund?.id ?? null,
            after_state: { event, refundId, paymentId, amountInRupees, currency: webhookCurrency },
          },
        });
        return NextResponse.json({
          success: true,
          received: true,
          unmatched: true,
          loggedForReconciliation: true,
        });
      }
      if (txResult.status === "currency_mismatch") {
        return NextResponse.json(
          { success: false, error: "Refund webhook currency mismatch with captured payment." },
          { status: 400 }
        );
      }
      if (txResult.status === "booking_mismatch") {
        return NextResponse.json(
          { success: false, error: "Refund record booking mismatch with original captured payment." },
          { status: 409 }
        );
      }
      if (txResult.status === "payment_mismatch") {
        return NextResponse.json(
          { success: false, error: "Refund record payment_id association mismatch." },
          { status: 409 }
        );
      }
      if (txResult.status === "amount_mismatch") {
        return NextResponse.json(
          { success: false, error: "Refund webhook amount mismatch with pending refund record." },
          { status: 400 }
        );
      }
      if (txResult.status === "reconciliation_conflict") {
        await prisma.auditLog.create({
          data: {
            actor_id: null,
            actor_type: "system",
            action: "WEBHOOK_REFUND_CONFLICT_RECONCILIATION_REQUIRED",
            entity: "Booking",
            entity_id: preCaptured.booking_id,
            after_state: { refundId, paymentId, amountInRupees, currency: webhookCurrency },
          },
        });
        return NextResponse.json(
          {
            success: false,
            error: "Conflicting duplicate refund records detected on booking. Manual reconciliation required.",
          },
          { status: 409 }
        );
      }
      if (txResult.status === "exceeds_balance") {
        await prisma.auditLog.create({
          data: {
            actor_id: null,
            actor_type: "system",
            action: "WEBHOOK_REFUND_BALANCE_EXCEEDED",
            entity: "Booking",
            entity_id: preCaptured.booking_id,
            after_state: { refundId, paymentId, amountInRupees, currency: webhookCurrency },
          },
        });
        return NextResponse.json(
          { success: false, error: "Webhook refund amount exceeds remaining refundable balance." },
          { status: 400 }
        );
      }
      if (txResult.status === "already_processed") {
        return NextResponse.json({ success: true, received: true, alreadyProcessed: true });
      }
    } else if (event === "refund.failed") {
      const refundEntity = payload.refund?.entity;
      const refundId = typeof refundEntity?.id === "string" ? refundEntity.id.trim() : "";
      const paymentId =
        typeof refundEntity?.payment_id === "string" ? refundEntity.payment_id.trim() : "";
      const internalRefundRef =
        typeof refundEntity?.notes?.internalRefundRef === "string"
          ? refundEntity.notes.internalRefundRef.trim()
          : "";

      if (refundId) {
        const errorCode =
          typeof refundEntity?.error_code === "string" && refundEntity.error_code.trim()
            ? refundEntity.error_code.trim()
            : "REFUND_FAILED";
        const errorDescription =
          typeof refundEntity?.error_description === "string" &&
          refundEntity.error_description.trim()
            ? refundEntity.error_description.trim()
            : "Gateway failed to disburse refund to customer account.";
        const rawAmountPaise = Number(refundEntity?.amount || 0);
        const amountInRupees = Number.isFinite(rawAmountPaise)
          ? roundCurrency(rawAmountPaise / 100)
          : 0;

        const preRefund = await prisma.payment.findFirst({
          where: {
            payment_method: "refund",
            OR: [
              { transaction_ref: refundId },
              ...(internalRefundRef ? [{ transaction_ref: internalRefundRef }] : []),
              ...(internalRefundRef
                ? [{ metadata: { path: "internalRefundRef", equals: internalRefundRef } }]
                : []),
              { metadata: { path: "gatewayRefundId", equals: refundId } },
            ],
          },
          select: { id: true, booking_id: true },
        });

        if (!preRefund) {
          await prisma.auditLog.create({
            data: {
              actor_id: null,
              actor_type: "system",
              action: "WEBHOOK_UNMATCHED_REFUND_FOR_RECONCILIATION",
              entity: "Payment",
              entity_id: null,
              after_state: {
                event,
                refundId,
                paymentId: paymentId || null,
                internalRefundRef: internalRefundRef || null,
                amountInRupees,
                errorCode,
              },
            },
          });
          return NextResponse.json({
            success: true,
            received: true,
            unmatched: true,
            loggedForReconciliation: true,
          });
        }

        const failResult = await prisma.$transaction(async (tx) => {
          // Mandatory booking row lock before re-reading and updating refund state
          await tx.$queryRaw`SELECT id FROM tbl_bookings WHERE id = ${preRefund.booking_id} FOR UPDATE`;

          const authRefund = await tx.payment.findUnique({
            where: { id: preRefund.id },
          });

          if (!authRefund || authRefund.payment_method !== "refund") {
            return { status: "unmatched" as const };
          }

          const authMeta = safeJsonObject(authRefund.metadata);
          const origRef =
            typeof authMeta.original_payment_ref === "string"
              ? authMeta.original_payment_ref
              : typeof authMeta.originalPaymentRef === "string"
                ? authMeta.originalPaymentRef
                : "";
          if (origRef && paymentId && origRef !== paymentId) {
            return { status: "payment_mismatch" as const };
          }
          if (rawAmountPaise > 0 && toPaise(authRefund.amount) !== Math.round(rawAmountPaise)) {
            return { status: "amount_mismatch" as const };
          }

          // Never let a late refund.failed reverse a completed refund
          if (authRefund.status === "refunded") {
            return { status: "already_refunded" as const };
          }

          const claim = await tx.payment.updateMany({
            where: {
              id: authRefund.id,
              booking_id: authRefund.booking_id,
              status: { notIn: ["refunded", "failed"] },
            },
            data: {
              status: "failed",
              transaction_ref: refundId,
              metadata: {
                ...authMeta,
                gatewayRefundId: refundId,
                webhookFailedAt: new Date().toISOString(),
                errorCode,
                errorDescription,
                gatewayRefundStatus: "failed",
              },
            },
          });

          if (claim.count > 0) {
            await tx.auditLog.create({
              data: {
                actor_id: null,
                actor_type: "system",
                action: "WEBHOOK_REFUND_FAILED_ALERT",
                entity: "Payment",
                entity_id: authRefund.id,
                before_state: { status: authRefund.status },
                after_state: {
                  status: "failed",
                  refundId,
                  amount: toSafeCurrencyAmount(authRefund.amount),
                  errorCode,
                  errorDescription,
                  alert: "ATTENTION_REQUIRED_MANUAL_PAYOUT",
                },
              },
            });
          }

          return { status: "processed" as const };
        });

        if (failResult.status === "payment_mismatch") {
          return NextResponse.json(
            { success: false, error: "Refund failure webhook payment_id mismatch." },
            { status: 409 }
          );
        }
        if (failResult.status === "amount_mismatch") {
          return NextResponse.json(
            { success: false, error: "Refund failure webhook amount mismatch." },
            { status: 400 }
          );
        }
        if (failResult.status === "already_refunded") {
          return NextResponse.json({
            success: true,
            received: true,
            ignored: "already_refunded",
          });
        }
      }
    } else if (event === "refund.speed_changed") {
      const refundEntity = payload.refund?.entity;
      const refundId = typeof refundEntity?.id === "string" ? refundEntity.id.trim() : "";
      const paymentId =
        typeof refundEntity?.payment_id === "string" ? refundEntity.payment_id.trim() : "";

      if (refundId) {
        const preRefund = await prisma.payment.findFirst({
          where: { transaction_ref: refundId, payment_method: "refund" },
          select: { id: true, booking_id: true },
        });

        if (preRefund) {
          const speedRes = await prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM tbl_bookings WHERE id = ${preRefund.booking_id} FOR UPDATE`;

            const authRefund = await tx.payment.findUnique({ where: { id: preRefund.id } });
            if (!authRefund || authRefund.payment_method !== "refund") {
              return { status: "ignored" as const };
            }

            const existingMeta = safeJsonObject(authRefund.metadata);
            const origRef =
              typeof existingMeta.original_payment_ref === "string"
                ? existingMeta.original_payment_ref
                : typeof existingMeta.originalPaymentRef === "string"
                  ? existingMeta.originalPaymentRef
                  : "";
            if (origRef && paymentId && origRef !== paymentId) {
              return { status: "payment_mismatch" as const };
            }

            await tx.payment.update({
              where: { id: authRefund.id },
              data: {
                metadata: {
                  ...existingMeta,
                  speedRequested: refundEntity.speed_requested,
                  speedProcessed: refundEntity.speed_processed,
                  speedUpdatedAt: new Date().toISOString(),
                },
              },
            });

            return { status: "updated" as const };
          });

          if (speedRes.status === "payment_mismatch") {
            return NextResponse.json(
              { success: false, error: "Refund speed change webhook payment_id mismatch." },
              { status: 409 }
            );
          }
        }
      }
    }

    return NextResponse.json({ success: true, received: true });
  } catch (err: any) {
    console.error("Error processing Razorpay webhook:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Webhook processing error" },
      { status: 500 }
    );
  }
}
