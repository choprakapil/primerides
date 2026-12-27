import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, hasLocationAccess, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { hasVerifiedDrivingLicense } from "@/server/kyc";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { isValidBookingStatus, ALL_BOOKING_STATUSES, canTransitionBooking, type BookingStatus } from "@/shared/domain";
import { dispatchNotificationSafe } from "@/server/utils/notify-safe";
import { computeBookingPaymentSummary } from "@/server/payments/accounting";
import { lockBookingForUpdate } from "@/server/payments/transaction-locks";
import { recordForensicEvent } from "@/server/logging/forensic";

/**
 * PATCH /api/v1/admin/bookings/[id]/status
 * Updates a booking status (bookings.manage required).
 * 
 * ENFORCEMENT RULES FOR HANDOVER (status === "active"):
 * 1. Customer must have verified Driving License in tbl_identity_documents.
 * 2. Booking must either already be paid (captured payment in tbl_payments),
 *    OR admin must provide collected payment details (paymentAmount, paymentMethod, paymentRef).
 * 3. Starting odometer reading (startOdometer) and fuel level (startFuelLevel) must be recorded in tbl_trips.
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    // Strict RBAC Gate
    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.BOOKINGS_MANAGE)) {
      return apiError("Forbidden: You lack bookings.manage permission to modify reservations.", 403);
    }

    const { id } = await context.params;
    const bookingId = parseInt(id, 10);
    if (isNaN(bookingId)) return apiError("Invalid booking ID.", 400);

    const body = await req.json().catch(() => ({}));
    const {
      status,
      notes,
      // Handover Payment Parameters (required if unpaid)
      paymentAmount,
      paymentMethod,
      paymentRef,
      // Handover Trip Parameters
      startOdometer,
      startFuelLevel,
      inspectionNotes,
    } = body;

    if (!status) return apiError("New status is required.", 400);

    if (!isValidBookingStatus(status)) {
      return apiError(
        `Invalid booking status "${status}". Allowed values: ${ALL_BOOKING_STATUSES.join(", ")}.`,
        400
      );
    }

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        payments: true,
        car: { select: { location_id: true } },
      },
    });
    if (!booking) return apiError("Booking not found.", 404);
    if (!hasLocationAccess(admin, booking.location_id ?? booking.car?.location_id)) {
      return apiError("Forbidden: Booking belongs to a hub outside your assigned location scope.", 403);
    }

    const oldStatus = booking.status as BookingStatus;
    const transitionCheck = canTransitionBooking(oldStatus, status as BookingStatus);
    if (!transitionCheck.allowed) {
      return apiError(transitionCheck.reason || `Cannot transition booking from "${oldStatus}" to "${status}".`, 400);
    }

    // =========================================================================
    // ENFORCEMENT GATE: confirmed -> active (Vehicle Handover Execution)
    // =========================================================================
    if (status === "active") {
      // 1. Driving License Verification Gate
      if (booking.customer_id) {
        const hasDL = await hasVerifiedDrivingLicense(booking.customer_id);
        if (!hasDL) {
          return apiError(
            "Handover Blocked: Customer driving license is not verified. Please verify documents in KYC Queue before vehicle handover.",
            400
          );
        }
      }

      // 2. Payment Verification Gate (subtracting any issued refunds)
      const handoverPaymentSummary = computeBookingPaymentSummary(
        booking.payments || [],
        Number(booking.total_amount || 0)
      );
      const existingPaidAmount = handoverPaymentSummary.netPaid;

      const requiredAmount = handoverPaymentSummary.outstandingBalance;
      const isAlreadyPaid = handoverPaymentSummary.isFullyPaid;

      if (!isAlreadyPaid) {
        // Payment must be entered by admin at handover covering the outstanding balance
        if (
          !paymentAmount ||
          Number(paymentAmount) + 0.01 < requiredAmount ||
          !paymentMethod ||
          !paymentRef?.trim()
        ) {
          return apiError(
            `Handover Blocked: Outstanding balance of ₹${requiredAmount.toLocaleString(
              "en-IN"
            )} has not been settled. Enter full collected payment amount (at least ₹${requiredAmount.toLocaleString(
              "en-IN"
            )}), method (Cash, POS Card, or UPI), and unique transaction reference before handover.`,
            400
          );
        }

        const cleanHandoverRef = String(paymentRef).trim();
        const duplicateRef = await prisma.payment.findUnique({
          where: { transaction_ref: cleanHandoverRef },
          select: { id: true },
        });
        if (duplicateRef) {
          return apiError(
            `Duplicate Transaction Reference: '${cleanHandoverRef}' is already recorded in the ledger.`,
            409
          );
        }
      }

      // 3. Vehicle Trip Meter & Inspection Gate
      const odo = parseInt(String(startOdometer || 0), 10);
      if (isNaN(odo) || odo <= 0) {
        return apiError(
          "Handover Blocked: Starting odometer reading is required before vehicle release.",
          400
        );
      }

      if (!startFuelLevel || !String(startFuelLevel).trim()) {
        return apiError(
          "Handover Blocked: Starting fuel level is required before vehicle release.",
          400
        );
      }
    }

    // Validate handover payment amount numerically before locking
    if (status === "active" && paymentAmount !== undefined && paymentAmount !== null && paymentAmount !== "") {
      const parsedPayAmt = Number(paymentAmount);
      if (!Number.isFinite(parsedPayAmt) || parsedPayAmt <= 0) {
        return apiError("Handover payment amount must be a valid positive number.", 400);
      }
    }

    let resolvedOldStatus = oldStatus;
    let resolvedBookingCode = booking.booking_code;

    await prisma.$transaction(async (tx) => {
      await lockBookingForUpdate(tx, bookingId);
      const lockedBooking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { payments: true },
      });
      if (!lockedBooking) {
        throw new Error("Booking not found inside lock.");
      }

      resolvedOldStatus = lockedBooking.status as BookingStatus;
      resolvedBookingCode = lockedBooking.booking_code;
      const lockedTransition = canTransitionBooking(resolvedOldStatus, status as BookingStatus);
      if (!lockedTransition.allowed) {
        throw Object.assign(
          new Error(lockedTransition.reason || `Cannot transition booking from "${resolvedOldStatus}" to "${status}".`),
          { statusCode: 400 }
        );
      }

      // 1. If handover with collected payment, record payment row
      if (status === "active") {
        const txPaymentSummary = computeBookingPaymentSummary(
          lockedBooking.payments || [],
          Number(lockedBooking.total_amount || 0)
        );
        const existingPaidAmount = txPaymentSummary.netPaid;

        const requiredAmount = txPaymentSummary.outstandingBalance;
        const isAlreadyPaid = txPaymentSummary.isFullyPaid;

        if (!isAlreadyPaid && paymentAmount && paymentRef) {
          const cleanPayAmount = Number(paymentAmount);
          if (!Number.isFinite(cleanPayAmount) || cleanPayAmount <= 0 || cleanPayAmount + 0.01 < requiredAmount) {
            throw new Error(`Collected handover payment (₹${paymentAmount}) is less than remaining balance (₹${requiredAmount}).`);
          }
          await tx.payment.create({
            data: {
              booking_id: bookingId,
              transaction_ref: String(paymentRef).trim(),
              gateway: paymentMethod === "cash" ? "cash" : "admin_pos",
              amount: cleanPayAmount,
              currency: "INR",
              status: "captured",
              payment_method: paymentMethod,
              metadata: {
                collected_at_handover: true,
                collected_by_admin: admin.username,
                start_odometer: startOdometer,
              },
            },
          });
        }

        // 2. Record Trip in tbl_trips
        await tx.trip.upsert({
          where: { booking_id: bookingId },
          create: {
            booking_id: bookingId,
            start_odometer: parseInt(String(startOdometer), 10),
            start_fuel_level: String(startFuelLevel).trim(),
            inspection_notes: inspectionNotes || notes || "Vehicle handed over to customer.",
            started_at: new Date(),
          },
          update: {
            start_odometer: parseInt(String(startOdometer), 10),
            start_fuel_level: String(startFuelLevel).trim(),
            inspection_notes: inspectionNotes || notes || "Vehicle handed over to customer.",
            started_at: new Date(),
          },
        });
      }

      // 3. Update Booking status
      await tx.booking.update({
        where: { id: bookingId },
        data: {
          status,
          ...(notes ? { admin_notes: notes } : {}),
        },
      });

      // 3b. If status transitioned to cancelled, ensure cancellation record exists & release coupon quota
      if (status === "cancelled") {
        if (lockedBooking.coupon_id && resolvedOldStatus !== "cancelled") {
          await tx.coupon.updateMany({
            where: { id: lockedBooking.coupon_id, used_count: { gt: 0 } },
            data: { used_count: { decrement: 1 } },
          });
        }

        await tx.cancellation.upsert({
          where: { booking_id: bookingId },
          create: {
            booking_id: bookingId,
            reason: notes || `Cancelled via Admin Operations by ${admin.username}`,
            cancelled_by: `admin (${admin.username})`,
            refund_amount: 0,
            penalty_amount: 0,
            processed_at: new Date(),
          },
          update: {
            reason: notes || `Cancelled via Admin Operations by ${admin.username}`,
            cancelled_by: `admin (${admin.username})`,
            processed_at: new Date(),
          },
        });
      }

      // 4. Record Status History Audit Trail
      await tx.bookingStatusHistory.create({
        data: {
          booking_id: bookingId,
          from_status: resolvedOldStatus,
          to_status: status,
          changed_by_user_id: admin.id,
          changed_by_role: `admin (${admin.username})`,
          reason: notes || `Status transitioned to ${status} via Admin Operations`,
        },
      });

      // 5. Write Immutable Audit Log
      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "BOOKING_STATUS_CHANGED",
          entity: "Booking",
          entity_id: bookingId,
          before_state: { status: resolvedOldStatus },
          after_state: {
            status,
            notes,
            ...(status === "active"
              ? {
                  startOdometer,
                  startFuelLevel,
                  paymentCollected: paymentAmount ? Number(paymentAmount) : null,
                  paymentMethod: paymentMethod || null,
                  paymentRef: paymentRef || null,
                }
              : {}),
          },
        },
      });
    });

    recordForensicEvent({
      category: "BOOKING",
      action: "BOOKING_STATUS_CHANGED",
      actorType: "admin",
      actorId: admin.id,
      actorLabel: admin.username,
      entity: "Booking",
      entityId: bookingId,
      bookingCode: booking.booking_code,
      amount: paymentAmount ? Number(paymentAmount) : null,
      paymentRef: paymentRef ? String(paymentRef) : null,
      summary: `Admin ${admin.username} changed booking ${booking.booking_code} status ${oldStatus} -> ${status}`,
      meta: {
        fromStatus: oldStatus,
        toStatus: status,
        paymentMethod: paymentMethod || null,
      },
    });

    if (status === "cancelled") {
      dispatchNotificationSafe("notifyBookingCancelled", {
        customerId: booking.customer_id ?? undefined,
        customerName: booking.full_name || "Valued Customer",
        customerEmail: booking.email,
        customerPhone: booking.phone || "",
        bookingCode: booking.booking_code,
        carName: booking.car_name || "Vehicle",
      });
    } else if (oldStatus !== status) {
      dispatchNotificationSafe("notifyBookingStatusUpdate", {
        customerId: booking.customer_id ?? undefined,
        customerName: booking.full_name || "Valued Customer",
        customerPhone: booking.phone || "",
        customerEmail: booking.email,
        bookingCode: booking.booking_code,
        carName: booking.car_name || "Vehicle",
        fromStatus: oldStatus,
        toStatus: status,
        reason: typeof notes === "string" ? notes : undefined,
      });
    }

    return apiSuccess(
      {
        bookingId,
        previousStatus: oldStatus,
        newStatus: status,
      },
      "Booking status updated successfully."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to update booking status", 500);
  }
}
