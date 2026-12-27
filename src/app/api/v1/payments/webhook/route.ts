import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/client";
import { verifyWebhookSignature } from "@/server/payments/razorpay";
import { notifyBookingConfirmed, notifyPaymentPending } from "@/server/notifications";
import { computeBookingPaymentSummary } from "@/server/payments/accounting";
import { lockBookingForUpdate } from "@/server/payments/transaction-locks";
import { dispatchNotificationSafe } from "@/server/utils/notify-safe";
import { recordForensicEvent } from "@/server/logging/forensic";

/**
 * POST /api/v1/payments/webhook
 * Processes incoming asynchronous Razorpay events (order.paid, payment.captured, payment.failed).
 * Verifies authenticity via HMAC SHA-256 with RAZORPAY_WEBHOOK_SECRET.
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

    // Verify cryptographic webhook signature
    const isValid = verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      console.warn("Invalid Razorpay webhook signature received.");
      return NextResponse.json(
        { success: false, error: "Invalid webhook signature." },
        { status: 400 }
      );
    }

    const eventData = JSON.parse(rawBody);
    const event = eventData.event;
    const payload = eventData.payload;

    console.log(`Received Razorpay webhook event: ${event}`);

    if (event === "payment.captured" || event === "order.paid") {
      const paymentEntity = payload.payment?.entity;
      const orderEntity = payload.order?.entity;
      const orderId = paymentEntity?.order_id || orderEntity?.id;
      const paymentId = paymentEntity?.id;
      const bookingIdNote = paymentEntity?.notes?.bookingId || orderEntity?.notes?.bookingId;
      const parsedBookingId = bookingIdNote ? Number.parseInt(String(bookingIdNote), 10) : NaN;

      if (event === "payment.captured" && paymentEntity?.status && paymentEntity.status !== "captured") {
        return NextResponse.json({ success: true, ignored: "not_captured_status" });
      }

      if (orderId) {
        const entityAmountPaise = Number(paymentEntity?.amount ?? orderEntity?.amount_paid ?? NaN);
        // Locate non-refund pending payment by orderId or paymentId first
        let payment = await prisma.payment.findFirst({
          where: {
            payment_method: { not: "refund" },
            OR: [
              { transaction_ref: orderId },
              ...(paymentId ? [{ transaction_ref: paymentId }] : []),
            ],
          },
          orderBy: { id: "desc" },
          include: {
            booking: {
              include: { customer: true, car: true },
            },
          },
        });

        // Strict bookingId fallback only when orderId didn't match and amount matches pending row
        if (!payment && Number.isFinite(parsedBookingId) && parsedBookingId > 0) {
          const pendingCandidates = await prisma.payment.findMany({
            where: {
              booking_id: parsedBookingId,
              status: "pending",
              payment_method: { not: "refund" },
            },
            orderBy: { id: "desc" },
            include: {
              booking: {
                include: { customer: true, car: true },
              },
            },
          });
          payment =
            pendingCandidates.find((c) => {
              const cPaise = Math.round(Number(c.amount || 0) * 100);
              return !Number.isFinite(entityAmountPaise) || Math.abs(entityAmountPaise - cPaise) <= 100;
            }) || pendingCandidates[0] || null;
        }

        if (payment && payment.status !== "successful" && payment.status !== "captured") {
          const expectedPaise = Math.round(Number(payment.amount || 0) * 100);
          if (
            (paymentEntity || orderEntity) &&
            (!Number.isFinite(entityAmountPaise) ||
              entityAmountPaise <= 0 ||
              (expectedPaise > 0 && entityAmountPaise < expectedPaise))
          ) {
            recordForensicEvent({
              category: "ERROR",
              severity: "critical",
              action: "WEBHOOK_AMOUNT_MISMATCH",
              entity: "Booking",
              entityId: payment.booking_id,
              bookingCode: payment.booking?.booking_code,
              paymentRef: paymentId || orderId,
              summary: `Webhook amount mismatch: gateway ${entityAmountPaise}p vs expected ${expectedPaise}p`,
            });
            return NextResponse.json({ success: true, ignored: "amount_mismatch" });
          }

          const resolvedRupees =
            Number.isFinite(entityAmountPaise) && entityAmountPaise > expectedPaise
              ? Math.round((entityAmountPaise / 100) * 100) / 100
              : Number(payment.amount || 0);

          const txResult = await prisma.$transaction(async (tx) => {
            await lockBookingForUpdate(tx, payment.booking_id);
            const freshPayment = await tx.payment.findUnique({ where: { id: payment.id } });
            if (
              !freshPayment ||
              freshPayment.status === "successful" ||
              freshPayment.status === "captured" ||
              freshPayment.payment_method === "refund"
            ) {
              return null;
            }

            const freshBooking = await tx.booking.findUnique({
              where: { id: payment.booking_id },
              include: { customer: true, car: true },
            });
            if (
              !freshBooking ||
              freshBooking.deleted_at ||
              freshBooking.status === "cancelled" ||
              freshBooking.status === "expired"
            ) {
              return null;
            }

            await tx.payment.update({
              where: { id: payment.id },
              data: {
                status: "successful",
                amount: resolvedRupees,
                transaction_ref: paymentId || freshPayment.transaction_ref,
                payment_method: paymentEntity?.method || "razorpay_webhook",
                metadata: {
                  ...((freshPayment.metadata && typeof freshPayment.metadata === "object" ? freshPayment.metadata : {}) as object),
                  webhookCapturedAt: new Date().toISOString(),
                  razorpayEvent: event,
                  paymentId,
                  razorpay_order_id: orderId,
                },
              },
            });

            const allBookingPayments = await tx.payment.findMany({
              where: { booking_id: payment.booking_id },
            });
            const paymentSummary = computeBookingPaymentSummary(
              allBookingPayments,
              Number(freshBooking.total_amount || 0)
            );

            let finalBookingStatus = freshBooking.status || "pending";
            let becameConfirmed = false;
            if (freshBooking.status === "pending" && paymentSummary.isFullyPaid) {
              await tx.booking.update({
                where: { id: payment.booking_id },
                data: { status: "confirmed" },
              });
              finalBookingStatus = "confirmed";
              becameConfirmed = true;

              await tx.bookingStatusHistory.create({
                data: {
                  booking_id: payment.booking_id,
                  from_status: "pending",
                  to_status: "confirmed",
                  changed_by_user_id: null,
                  changed_by_role: "gateway_webhook",
                  reason: `Webhook ${event} settled booking (${paymentId || orderId}, ₹${resolvedRupees.toLocaleString("en-IN")}).`,
                },
              });
            }

            await tx.auditLog.create({
              data: {
                actor_id: null,
                actor_type: "system",
                action: "WEBHOOK_PAYMENT_CAPTURED",
                entity: "Payment",
                entity_id: payment.id,
                before_state: { status: freshPayment.status },
                after_state: {
                  status: "successful",
                  event,
                  amount: resolvedRupees,
                  isFullyPaid: paymentSummary.isFullyPaid,
                  newBookingStatus: finalBookingStatus,
                },
              },
            });

            return { paymentSummary, becameConfirmed, finalBookingStatus };
          });

          if (!txResult) {
            return NextResponse.json({ success: true, deduplicated: true });
          }

          recordForensicEvent({
            category: "PAYMENT",
            action: "WEBHOOK_PAYMENT_CAPTURED",
            actorType: "webhook",
            entity: "Booking",
            entityId: payment.booking_id,
            bookingCode: payment.booking?.booking_code,
            paymentRef: paymentId || payment.transaction_ref,
            amount: Number(payment.amount),
            summary: `Webhook ${event} captured payment ${paymentId || payment.transaction_ref} (₹${Number(payment.amount)}) for booking #${payment.booking_id}`,
            meta: {
              event,
              orderId,
              isFullyPaid: txResult.paymentSummary.isFullyPaid,
            },
          });

          // Trigger notification only confirming when 100% settled
          if (payment.booking) {
            if (txResult.becameConfirmed || txResult.paymentSummary.isFullyPaid) {
              notifyBookingConfirmed({
                customerId: payment.booking.customer_id ?? undefined,
                bookingStatus: txResult.finalBookingStatus,
                paymentStatus: "captured",
                customerName: payment.booking.full_name || payment.booking.customer?.full_name || "Customer",
                customerEmail: payment.booking.email || payment.booking.customer?.email,
                customerPhone: payment.booking.phone || payment.booking.customer?.phone || "",
                bookingCode: payment.booking.booking_code,
                carName: payment.booking.car_name || payment.booking.car?.name || "Vehicle",
                startDate: payment.booking.start_date,
                endDate: payment.booking.end_date,
                totalAmount: Number(payment.booking.total_amount || 0),
                pickupLocation: payment.booking.pickup_location,
              }).catch((err) =>
                console.error("Webhook notification error:", err)
              );
            } else {
              notifyPaymentPending({
                customerId: payment.booking.customer_id ?? undefined,
                customerName: payment.booking.full_name || payment.booking.customer?.full_name || "Customer",
                customerEmail: payment.booking.email || payment.booking.customer?.email,
                customerPhone: payment.booking.phone || payment.booking.customer?.phone || "",
                bookingCode: payment.booking.booking_code,
                carName: payment.booking.car_name || payment.booking.car?.name || "Vehicle",
                amount: Number(payment.amount || 0),
                method: paymentEntity?.method || "razorpay_webhook",
                transactionRef: paymentId || payment.transaction_ref,
                reason: `Advance payment received; remaining balance ₹${txResult.paymentSummary.outstandingBalance.toLocaleString("en-IN")} pending confirmation.`,
              }).catch((err) =>
                console.error("Webhook partial payment notification error:", err)
              );
            }
          }
        }
      }
    } else if (event === "payment.failed") {
      const paymentEntity = payload.payment?.entity;
      const orderId = paymentEntity?.order_id;
      if (orderId) {
        const failedRec = await prisma.payment.findFirst({ where: { transaction_ref: orderId }, include: { booking: true } }).catch(() => null);
        if (failedRec && failedRec.status !== "captured" && failedRec.status !== "successful") {
          const prevMeta = (failedRec.metadata && typeof failedRec.metadata === "object" ? failedRec.metadata : {}) as Record<string, any>;
          await prisma.payment.update({
            where: { id: failedRec.id },
            data: {
              status: "failed",
              metadata: {
                ...prevMeta,
                failureReason: paymentEntity?.error_description || "Payment failed via gateway",
                failedAt: new Date().toISOString(),
              },
            },
          });
        }
        if (failedRec?.booking) {
          recordForensicEvent({
            category: "PAYMENT",
            severity: "warn",
            action: "WEBHOOK_PAYMENT_FAILED",
            actorType: "webhook",
            entity: "Booking",
            entityId: failedRec.booking.id,
            bookingCode: failedRec.booking.booking_code,
            paymentRef: orderId,
            summary: `Webhook payment.failed for ${failedRec.booking.booking_code} (${orderId})`,
            meta: {
              reason: paymentEntity?.error_description || "Payment failed via gateway",
            },
          });
          dispatchNotificationSafe("notifyPaymentFailed", {
            customerId: failedRec.booking.customer_id ?? undefined,
            customerName: failedRec.booking.full_name || "Valued Customer",
            customerPhone: failedRec.booking.phone || "",
            customerEmail: failedRec.booking.email,
            bookingCode: failedRec.booking.booking_code,
            carName: failedRec.booking.car_name || "Vehicle",
            amount: Number(failedRec.booking.total_amount || 0),
            reason: paymentEntity?.error_description || "Payment failed via gateway",
          });
        }
      }
    } else if (event === "refund.processed") {
      const refundEntity = payload.refund?.entity;
      if (refundEntity?.id) {
        const refundId = String(refundEntity.id);
        const paymentId = refundEntity.payment_id ? String(refundEntity.payment_id) : null;
        const amountInRupees = Number(refundEntity.amount || 0) / 100;
        const bookingIdNote = refundEntity.notes?.bookingId;
        const bookingCodeNote = refundEntity.notes?.bookingCode;
        const internalRefundRef = refundEntity.notes?.internalRefundRef
          ? String(refundEntity.notes.internalRefundRef)
          : null;

        // 1. Locate existing refund payment row by gateway refundId OR internal lockRef
        const existingRefund = await prisma.payment.findFirst({
          where: {
            payment_method: "refund",
            OR: [
              { transaction_ref: refundId },
              ...(internalRefundRef ? [{ transaction_ref: internalRefundRef }] : []),
            ],
          },
          include: { booking: true },
        });

        if (existingRefund) {
          await prisma.$transaction(async (tx) => {
            await lockBookingForUpdate(tx, existingRefund.booking_id);
            const freshRefund = await tx.payment.findUnique({ where: { id: existingRefund.id } });
            if (!freshRefund || freshRefund.status === "refunded") return;

            await tx.payment.update({
              where: { id: existingRefund.id },
              data: {
                status: "refunded",
                transaction_ref: refundId,
                metadata: {
                  ...((freshRefund.metadata && typeof freshRefund.metadata === "object" ? freshRefund.metadata : {}) as object),
                  gatewayRefundId: refundId,
                  webhookProcessedAt: new Date().toISOString(),
                  razorpayRefundStatus: refundEntity.status || "processed",
                  speedProcessed: refundEntity.speed_processed,
                },
              },
            });

            const existingCancellation = await tx.cancellation.findUnique({
              where: { booking_id: existingRefund.booking_id },
            });
            if (existingCancellation) {
              await tx.cancellation.update({
                where: { id: existingCancellation.id },
                data: {
                  processed_at: new Date(),
                },
              });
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
                  amount: amountInRupees,
                  event,
                },
              },
            });
          });
        } else {
          // 2. External refund initiated directly in Razorpay Dashboard: Reconcile ledger
          let targetBookingId: number | null = bookingIdNote ? parseInt(String(bookingIdNote), 10) : null;
          let primaryPayment = null;

          if (paymentId) {
            primaryPayment = await prisma.payment.findFirst({
              where: { transaction_ref: paymentId },
              include: { booking: true },
            });
            if (primaryPayment?.booking_id) {
              targetBookingId = primaryPayment.booking_id;
            }
          }

          if (!targetBookingId && bookingCodeNote) {
            const bookingByCode = await prisma.booking.findUnique({
              where: { booking_code: String(bookingCodeNote) },
            });
            if (bookingByCode) {
              targetBookingId = bookingByCode.id;
            }
          }

          if (targetBookingId) {
            await prisma.$transaction(async (tx) => {
              await lockBookingForUpdate(tx, targetBookingId!);
              const dupCheck = await tx.payment.findFirst({
                where: {
                  OR: [
                    { transaction_ref: refundId },
                    ...(internalRefundRef ? [{ transaction_ref: internalRefundRef }] : []),
                  ],
                },
              });
              if (dupCheck) return;

              const targetBooking = await tx.booking.findUnique({
                where: { id: targetBookingId! },
              });
              if (!targetBooking) return;

              const createdPayment = await tx.payment.create({
                data: {
                  booking_id: targetBookingId!,
                  amount: amountInRupees,
                  currency: refundEntity.currency || "INR",
                  status: "refunded",
                  gateway: primaryPayment?.gateway || "razorpay",
                  transaction_ref: refundId,
                  payment_method: "refund",
                  metadata: {
                    source: "razorpay_dashboard_webhook",
                    razorpayEvent: "refund.processed",
                    originalPaymentRef: paymentId,
                    reconciledAt: new Date().toISOString(),
                    speedProcessed: refundEntity.speed_processed,
                    notes: refundEntity.notes,
                  },
                },
              });

              const existingCancellation = await tx.cancellation.findUnique({
                where: { booking_id: targetBookingId! },
              });
              if (existingCancellation) {
                await tx.cancellation.update({
                  where: { id: existingCancellation.id },
                  data: {
                    refund_amount: { increment: amountInRupees },
                    processed_at: new Date(),
                  },
                });
              } else if (targetBooking.status === "cancelled") {
                await tx.cancellation.create({
                  data: {
                    booking_id: targetBookingId!,
                    reason: refundEntity.notes?.reason || "Refund processed via Razorpay Dashboard",
                    cancelled_by: "gateway_webhook",
                    refund_amount: amountInRupees,
                    penalty_amount: 0,
                    processed_at: new Date(),
                  },
                });
              }

              await tx.auditLog.create({
                data: {
                  actor_id: null,
                  actor_type: "system",
                  action: "WEBHOOK_EXTERNAL_REFUND_RECONCILED",
                  entity: "Payment",
                  entity_id: createdPayment.id,
                  after_state: {
                    booking_id: targetBookingId,
                    refundId,
                    amount: amountInRupees,
                    source: "razorpay_webhook",
                  },
                },
              });
            });
          }
        }
      }
    } else if (event === "refund.failed") {
      const refundEntity = payload.refund?.entity;
      if (refundEntity?.id) {
        const refundId = String(refundEntity.id);
        const internalRefundRef = refundEntity.notes?.internalRefundRef
          ? String(refundEntity.notes.internalRefundRef)
          : null;
        const errorCode = refundEntity.error_code || "REFUND_FAILED";
        const errorDescription = refundEntity.error_description || "Gateway failed to disburse refund to customer account.";
        const amountInRupees = Number(refundEntity.amount || 0) / 100;

        const existingRefund = await prisma.payment.findFirst({
          where: {
            payment_method: "refund",
            OR: [
              { transaction_ref: refundId },
              ...(internalRefundRef ? [{ transaction_ref: internalRefundRef }] : []),
            ],
          },
          include: { booking: true },
        });

        if (existingRefund) {
          await prisma.$transaction(async (tx) => {
            await lockBookingForUpdate(tx, existingRefund.booking_id);
            const freshRefund = await tx.payment.findUnique({
              where: { id: existingRefund.id },
            });
            if (!freshRefund || freshRefund.status === "refunded" || freshRefund.status === "failed") {
              return;
            }

            await tx.payment.update({
              where: { id: existingRefund.id },
              data: {
                status: "failed",
                metadata: {
                  ...((freshRefund.metadata && typeof freshRefund.metadata === "object" ? freshRefund.metadata : {}) as object),
                  webhookFailedAt: new Date().toISOString(),
                  errorCode,
                  errorDescription,
                  gatewayRefundStatus: "failed",
                },
              },
            });

            await tx.auditLog.create({
              data: {
                actor_id: null,
                actor_type: "system",
                action: "WEBHOOK_REFUND_FAILED_ALERT",
                entity: "Payment",
                entity_id: existingRefund.id,
                before_state: { status: existingRefund.status },
                after_state: {
                  status: "failed",
                  refundId,
                  amount: amountInRupees,
                  errorCode,
                  errorDescription,
                  alert: "ATTENTION_REQUIRED_MANUAL_PAYOUT",
                },
              },
            });
          });
        }
      }
    } else if (event === "refund.speed_changed") {
      const refundEntity = payload.refund?.entity;
      if (refundEntity?.id) {
        const existingRefund = await prisma.payment.findFirst({
          where: { transaction_ref: String(refundEntity.id) },
        });

        if (existingRefund) {
          await prisma.payment.update({
            where: { id: existingRefund.id },
            data: {
              metadata: {
                ...(existingRefund.metadata as object),
                speedRequested: refundEntity.speed_requested,
                speedProcessed: refundEntity.speed_processed,
                speedUpdatedAt: new Date().toISOString(),
              },
            },
          });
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
