import { prisma } from "../db/client";
import { notifyPaymentPendingReminder } from "../notifications";
import { recordCriticalAuditDb, recordForensicEvent } from "../logging/forensic";
import { lockBookingForUpdate } from "../payments/transaction-locks";

const REMINDER_KEY_PREFIX = "cust_pay_rem:";
const REMINDER_DELAY_MINUTES = 5;

/**
 * Atomically claims the one-time pending-payment WhatsApp/notification reminder
 * for a booking so concurrent checkout dismiss + cron runs never duplicate messages.
 */
export async function claimPaymentPendingReminderOnce(bookingId: number): Promise<boolean> {
  const key = `${REMINDER_KEY_PREFIX}${bookingId}`;
  try {
    await prisma.siteSetting.create({
      data: {
        key,
        value: {
          bookingId,
          sentAt: new Date().toISOString(),
        },
      },
    });
    return true;
  } catch (err: any) {
    if (err?.code === "P2002") {
      return false;
    }
    return false;
  }
}

export function computeUnpaidBalanceForPendingBooking(booking: {
  total_amount: unknown;
  payments?: { status: string; amount: unknown; gateway?: string | null }[];
}): { amountDue: number; hasManualPendingSettlement: boolean } {
  const totalAmount = Number(booking.total_amount || 0);
  const payments = Array.isArray(booking.payments) ? booking.payments : [];
  const capturedSum = payments
    .filter((p) => p.status === "successful" || p.status === "captured")
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const hasManualPendingSettlement = payments.some(
    (p) =>
      (p.status === "pending_verification" || p.status === "pending") &&
      (p.gateway === "upi" || p.gateway === "manual_upi" || p.gateway === "cash")
  );
  return {
    amountDue: Math.max(0, totalAmount - capturedSum),
    hasManualPendingSettlement,
  };
}

/**
 * expireStalePendingBookings
 *
 * 1. Sends a one-time payment reminder to customers whose pending booking is
 *    between 5 and `ttlMinutes` old and still unpaid (e.g. closed checkout/tab).
 * 2. Finds all bookings in "pending" status created more than `ttlMinutes` ago
 *    (default: 30 minutes) and transitions them to "expired" to release inventory.
 */
export async function expireStalePendingBookings(
  ttlMinutes: number = 30
): Promise<{
  expiredCount: number;
  expiredBookingCodes: string[];
  remindedCount: number;
  remindedBookingCodes: string[];
}> {
  const now = Date.now();
  const cutoff = new Date(now - ttlMinutes * 60 * 1000);
  const reminderCutoff = new Date(now - REMINDER_DELAY_MINUTES * 60 * 1000);

  // 1. Send one-time payment reminder for recent unpaid pending bookings (5..ttlMinutes old)
  const remindedCodes: string[] = [];
  if (ttlMinutes > REMINDER_DELAY_MINUTES) {
    const remindCandidates = await prisma.booking.findMany({
      where: {
        status: "pending",
        deleted_at: null,
        created_at: {
          lt: reminderCutoff,
          gte: cutoff,
        },
      },
      select: {
        id: true,
        booking_code: true,
        customer_id: true,
        full_name: true,
        phone: true,
        email: true,
        car_name: true,
        total_amount: true,
        created_at: true,
        payments: {
          select: {
            status: true,
            amount: true,
            gateway: true,
          },
        },
      },
    });

    for (const booking of remindCandidates) {
      if (!booking.phone) continue;
      const { amountDue, hasManualPendingSettlement } =
        computeUnpaidBalanceForPendingBooking(booking);
      if (amountDue <= 0 || hasManualPendingSettlement) continue;

      const claimed = await claimPaymentPendingReminderOnce(booking.id);
      if (!claimed) continue;

      const elapsedMin = Math.floor((now - booking.created_at.getTime()) / 60000);
      const remainingMin = Math.max(1, ttlMinutes - elapsedMin);

      try {
        await notifyPaymentPendingReminder({
          customerId: booking.customer_id ?? undefined,
          customerName: booking.full_name || "Valued Customer",
          customerEmail: booking.email || null,
          customerPhone: booking.phone,
          bookingId: booking.id,
          bookingCode: booking.booking_code,
          carName: booking.car_name || "Vehicle",
          amountDue,
          expiresInMinutes: remainingMin,
        });
        remindedCodes.push(booking.booking_code);
      } catch (err: any) {
        console.error(
          `[Cleanup:PaymentReminder] Failed for booking ${booking.booking_code}:`,
          err?.message || err
        );
      }
    }
  }

  // 2. Find stale pending bookings older than ttlMinutes, PROTECTING 20% advance-paid or pending-UPI claims
  const staleBookings = await prisma.booking.findMany({
    where: {
      status: "pending",
      deleted_at: null,
      created_at: { lt: cutoff },
    },
    select: {
      id: true,
      booking_code: true,
      customer_id: true,
      coupon_id: true,
      car_name: true,
      created_at: true,
      payments: {
        select: {
          status: true,
          amount: true,
          gateway: true,
        },
      },
    },
  });

  const expirableBookings = staleBookings.filter((b) => {
    const hasSettledOrPendingVerification = (b.payments || []).some(
      (p) =>
        (p.status === "successful" ||
          p.status === "captured" ||
          p.status === "authorized" ||
          p.status === "pending_verification") &&
        Number(p.amount || 0) > 0
    );
    return !hasSettledOrPendingVerification;
  });

  if (expirableBookings.length === 0) {
    return {
      expiredCount: 0,
      expiredBookingCodes: [],
      remindedCount: remindedCodes.length,
      remindedBookingCodes: remindedCodes,
    };
  }

  const expiredCodes: string[] = [];

  // 3. Expire each truly unpaid booking inside a row lock, re-checking payment status inside TX
  for (const booking of expirableBookings) {
    try {
      const outcome = await prisma.$transaction(async (tx) => {
        await lockBookingForUpdate(tx, booking.id);
        const freshBooking = await tx.booking.findUnique({
          where: { id: booking.id },
          include: { payments: true },
        });
        if (!freshBooking || freshBooking.deleted_at || freshBooking.status !== "pending") {
          return { expired: false };
        }

        const hasActivePayment = (freshBooking.payments || []).some(
          (p) =>
            p.payment_method !== "refund" &&
            (p.status === "successful" ||
              p.status === "captured" ||
              p.status === "authorized" ||
              p.status === "pending_verification") &&
            Number(p.amount || 0) > 0
        );
        if (hasActivePayment) {
          return { expired: false };
        }

        // A. Update booking status to "expired"
        await tx.booking.update({
          where: { id: booking.id },
          data: { status: "expired" },
        });

        // A2. Release reserved coupon redemption quota if a coupon was applied
        if (freshBooking.coupon_id) {
          await tx.coupon.updateMany({
            where: { id: freshBooking.coupon_id, used_count: { gt: 0 } },
            data: { used_count: { decrement: 1 } },
          });
        }

        // B. Create cancellation record
        await tx.cancellation.upsert({
          where: { booking_id: booking.id },
          create: {
            booking_id: booking.id,
            reason: `Automatically expired: pending checkout was not completed within ${ttlMinutes} minutes.`,
            cancelled_by: "system",
            refund_amount: 0,
            penalty_amount: 0,
            processed_at: new Date(),
          },
          update: {
            reason: `Automatically expired: pending checkout was not completed within ${ttlMinutes} minutes.`,
            cancelled_by: "system",
            refund_amount: 0,
            penalty_amount: 0,
            processed_at: new Date(),
          },
        });

        // C. Record audit trail
        await tx.bookingStatusHistory.create({
          data: {
            booking_id: booking.id,
            from_status: "pending",
            to_status: "expired",
            changed_by_role: "system",
            changed_by_user_id: null,
            reason: `System auto-expiry: booking ${booking.booking_code} was pending for more than ${ttlMinutes} minutes without payment completion. Inventory released.`,
          },
        });

        // Clean up temporary reminder lock key if present
        await tx.siteSetting.deleteMany({
          where: { key: `${REMINDER_KEY_PREFIX}${booking.id}` },
        });

        return { expired: true };
      });

      if (!outcome.expired) {
        continue;
      }

      expiredCodes.push(booking.booking_code);
      recordCriticalAuditDb({
        actorType: "cron",
        action: "BOOKING_AUTO_EXPIRED",
        entity: "Booking",
        entityId: booking.id,
        afterState: { booking_code: booking.booking_code, status: "expired", ttlMinutes },
      });
      recordForensicEvent({
        category: "BOOKING",
        action: "BOOKING_AUTO_EXPIRED",
        actorType: "cron",
        entity: "Booking",
        entityId: booking.id,
        bookingCode: booking.booking_code,
        summary: `Auto-expired unpaid pending booking ${booking.booking_code} after ${ttlMinutes} min`,
      });
      console.log(
        `[Cleanup:PendingExpiry] Expired booking ${booking.booking_code} (ID: ${booking.id}, created: ${booking.created_at.toISOString()})`
      );
    } catch (err: any) {
      // Log but don't halt — other bookings should still be processed
      console.error(
        `[Cleanup:PendingExpiry] Failed to expire booking ${booking.booking_code} (ID: ${booking.id}):`,
        err.message
      );
    }
  }

  console.log(
    `[Cleanup:PendingExpiry] Completed: ${expiredCodes.length}/${staleBookings.length} bookings expired, ${remindedCodes.length} reminded.`
  );

  return {
    expiredCount: expiredCodes.length,
    expiredBookingCodes: expiredCodes,
    remindedCount: remindedCodes.length,
    remindedBookingCodes: remindedCodes,
  };
}
