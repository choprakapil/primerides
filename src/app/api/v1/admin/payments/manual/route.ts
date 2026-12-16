import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { computeBookingPaymentSummary, roundCurrency, toSafeCurrencyAmount } from "@/server/payments/accounting";
import { lockBookingForUpdate } from "@/server/payments/transaction-locks";
import { dispatchNotificationSafe } from "@/server/utils/notify-safe";

const ALLOWED_OFFLINE_METHODS = ["cash", "card_pos", "upi", "bank_transfer", "cheque"] as const;

/**
 * POST /api/v1/admin/payments/manual
 * Records an authoritative admin-verified offline/curbside settlement (cash, POS, desk UPI, bank transfer, cheque).
 * Requires payments.manage RBAC permission.
 */
export async function POST(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.PAYMENTS_MANAGE)) {
      return apiError("Forbidden: payments.manage permission required.", 403);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return apiError("Malformed settlement request payload.", 400);
    }

    const bookingLookup =
      typeof body.bookingCode === "string"
        ? body.bookingCode.trim()
        : typeof body.bookingId === "number" || typeof body.bookingId === "string"
          ? String(body.bookingId).trim()
          : "";

    if (!bookingLookup) {
      return apiError("Booking code or ID is required.", 400);
    }

    const rawAmount = body.amount;
    const parsedAmount =
      typeof rawAmount === "number"
        ? Number.isFinite(rawAmount) && Math.abs(Math.round(rawAmount * 100) - rawAmount * 100) < 1e-6
          ? roundCurrency(rawAmount)
          : NaN
        : typeof rawAmount === "string" && /^\d+(\.\d{1,2})?$/.test(rawAmount.trim())
          ? roundCurrency(Number(rawAmount.trim()))
          : NaN;

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return apiError("A positive settlement amount (up to 2 decimal places) is required.", 400);
    }

    const method = typeof body.paymentMethod === "string" ? body.paymentMethod.trim().toLowerCase() : "";
    if (!ALLOWED_OFFLINE_METHODS.includes(method as (typeof ALLOWED_OFFLINE_METHODS)[number])) {
      return apiError(
        `Invalid offline settlement mode. Allowed: ${ALLOWED_OFFLINE_METHODS.join(", ")}.`,
        400
      );
    }

    const rawRef = typeof body.transactionRef === "string" ? body.transactionRef.trim() : "";
    if (!rawRef || rawRef.length < 3) {
      return apiError("A valid slip / receipt / UTR reference (at least 3 characters) is required.", 400);
    }

    const notes = typeof body.notes === "string" ? body.notes.trim() : "";

    const parsedId = /^\d+$/.test(bookingLookup) ? parseInt(bookingLookup, 10) : null;
    const bookingRef = await prisma.booking.findFirst({
      where: {
        deleted_at: null,
        OR: [
          { booking_code: bookingLookup },
          ...(parsedId ? [{ id: parsedId }] : []),
        ],
      },
      select: { id: true, deleted_at: true },
    });

    if (!bookingRef || bookingRef.deleted_at) {
      return apiError("Booking not found.", 404);
    }

    const gateway = method === "cash" ? "cash" : method === "upi" ? "upi" : "admin_pos";
    const normalizedAmount = roundCurrency(parsedAmount);
    const normalizedPaise = Math.round(normalizedAmount * 100);

    let txResult;
    try {
      txResult = await prisma.$transaction(async (tx) => {
        // 1. Mandatory booking row lock to serialize concurrent manual settlements
        await lockBookingForUpdate(tx, bookingRef.id);

        // 2. Re-read authoritative booking and all payment/refund records inside the transaction
        const booking = await tx.booking.findUnique({
          where: { id: bookingRef.id },
          include: { payments: true },
        });

        if (!booking || booking.deleted_at) {
          return { error: "Booking not found.", status: 404 as const };
        }

        if (booking.status === "cancelled") {
          return { error: "Cannot record settlement for a cancelled booking.", status: 400 as const };
        }

        // 3. Reject invalid, zero, negative, or non-finite booking totals strictly
        const safeBookingTotal = toSafeCurrencyAmount(booking.total_amount);
        const bookingTotalPaise = Math.round(safeBookingTotal * 100);
        if (!Number.isFinite(safeBookingTotal) || bookingTotalPaise <= 0) {
          return {
            error: "Cannot record settlement: Booking has an invalid, zero, or negative total amount.",
            status: 400 as const,
          };
        }

        // 4. Recompute latest net paid and outstanding balance atomically in integer paise
        const summary = computeBookingPaymentSummary(booking.payments || [], safeBookingTotal);
        const outstandingPaise = Math.round(summary.outstandingBalance * 100);

        if (outstandingPaise <= 0) {
          return { error: "This booking has zero remaining outstanding balance.", status: 400 as const };
        }

        if (normalizedPaise > outstandingPaise) {
          return {
            error: `Settlement amount (₹${normalizedAmount.toLocaleString("en-IN")}) exceeds remaining balance of ₹${summary.outstandingBalance.toLocaleString("en-IN")}.`,
            status: 400 as const,
          };
        }

        // 4. Verify transaction reference uniqueness inside the transaction
        const duplicateRef = await tx.payment.findFirst({
          where: { transaction_ref: rawRef },
        });
        if (duplicateRef) {
          return { error: "This transaction / slip reference already exists.", status: 409 as const };
        }

        const payment = await tx.payment.create({
          data: {
            booking_id: booking.id,
            transaction_ref: rawRef,
            gateway,
            amount: normalizedAmount,
            currency: "INR",
            status: "captured",
            payment_method: method,
            metadata: {
              manual_admin_entry: true,
              recorded_by_admin_id: admin.id,
              recorded_by_admin_username: admin.username,
              notes: notes || undefined,
              recorded_at: new Date().toISOString(),
            },
          },
        });

        if (booking.status === "pending") {
          const bookingClaim = await tx.booking.updateMany({
            where: { id: booking.id, status: "pending" },
            data: { status: "confirmed" },
          });
          if (bookingClaim.count > 0) {
            await tx.bookingStatusHistory.create({
              data: {
                booking_id: booking.id,
                from_status: "pending",
                to_status: "confirmed",
                changed_by_user_id: admin.id,
                changed_by_role: `admin (${admin.username})`,
                reason: `Offline settlement ₹${normalizedAmount.toLocaleString("en-IN")} (${method}) recorded by ${admin.username}.`,
              },
            });
          }
        }

        await tx.auditLog.create({
          data: {
            actor_id: admin.id,
            actor_type: "admin",
            action: "ADMIN_MANUAL_SETTLEMENT_RECORDED",
            entity: "Payment",
            entity_id: payment.id,
            after_state: {
              bookingId: booking.id,
              bookingCode: booking.booking_code,
              amount: normalizedAmount,
              method,
              transactionRef: rawRef,
              notes: notes || null,
              outstandingAfter: roundCurrency(Math.max(0, (outstandingPaise - normalizedPaise) / 100)),
            },
            ip_address: req.headers.get("x-forwarded-for") || "unknown",
            user_agent: req.headers.get("user-agent") || "unknown",
          },
        });

        return { error: null as null, payment, booking, bookingCode: booking.booking_code, status: 200 as const };
      });
    } catch (txErr: any) {
      if (txErr?.code === "P2002") {
        return apiError("This transaction / slip reference already exists.", 409);
      }
      throw txErr;
    }

    if (txResult.error !== null) {
      return apiError(txResult.error, txResult.status);
    }

    dispatchNotificationSafe("notifyBookingConfirmed", {
      customerId: txResult.booking.customer_id ?? undefined,
      customerName: txResult.booking.full_name || "Valued Customer",
      customerEmail: txResult.booking.email,
      customerPhone: txResult.booking.phone || "",
      bookingCode: txResult.bookingCode,
      carName: txResult.booking.car_name || "Vehicle",
      startDate: txResult.booking.start_date,
      endDate: txResult.booking.end_date,
      totalAmount: Number(txResult.payment.amount),
      pickupLocation: txResult.booking.pickup_location,
      bookingStatus: "confirmed",
      paymentStatus: "captured",
    });

    return apiSuccess(
      {
        paymentId: txResult.payment.id,
        transactionRef: txResult.payment.transaction_ref,
        amount: Number(txResult.payment.amount),
        status: txResult.payment.status,
        bookingCode: txResult.bookingCode,
      },
      "Manual offline settlement recorded successfully."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to record manual settlement.", 500);
  }
}
