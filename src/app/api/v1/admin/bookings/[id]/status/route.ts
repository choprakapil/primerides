import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { hasVerifiedDrivingLicense } from "@/server/kyc";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { isValidBookingStatus, ALL_BOOKING_STATUSES } from "@/shared/domain";
import { evaluateBookingTransition } from "@/shared/domain/transitions";
import { computeBookingPaymentSummary, roundCurrency } from "@/server/payments/accounting";
import { dispatchNotificationSafe } from "@/server/utils/notify-safe";

const ALLOWED_HANDOVER_OFFLINE_METHODS = [
  "cash",
  "card_pos",
  "upi_pos",
  "upi",
  "bank_transfer",
  "cheque",
] as const;

function parseStrictPositiveAmount(val: unknown): number | null {
  if (typeof val === "number") {
    return Number.isFinite(val) && val > 0 ? roundCurrency(val) : null;
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed > 0 ? roundCurrency(parsed) : null;
  }
  return null;
}

/**
 * PATCH /api/v1/admin/bookings/[id]/status
 * Updates a booking status (bookings.manage required).
 * 
 * ENFORCEMENT RULES FOR HANDOVER (status === "active"):
 * 1. Customer must have verified Driving License in tbl_identity_documents.
 * 2. Booking must either already be paid (net paid covers total in tbl_payments),
 *    OR admin must provide valid collected payment details (paymentAmount, paymentMethod, paymentRef) inside atomic tx.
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
    const bookingId = /^\d+$/.test(id.trim()) ? parseInt(id.trim(), 10) : NaN;
    if (!Number.isSafeInteger(bookingId) || bookingId <= 0) {
      return apiError("Invalid booking ID.", 400);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return apiError("Malformed status update payload.", 400);
    }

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
    } = body as Record<string, unknown>;

    if (typeof status !== "string" || !status.trim()) {
      return apiError("New status is required.", 400);
    }
    const targetStatus = status.trim();

    if (!isValidBookingStatus(targetStatus)) {
      return apiError(
        `Invalid booking status "${targetStatus}". Allowed values: ${ALL_BOOKING_STATUSES.join(", ")}.`,
        400
      );
    }

    const cleanNotes = typeof notes === "string" ? notes.trim() : undefined;

    // Q19 (owner-approved, D3): every admin status transition requires a
    // reason of at least 10 characters.
    if (!cleanNotes || cleanNotes.length < 10) {
      return apiError("A reason of at least 10 characters is required for booking status transitions.", 400);
    }
    const cleanInspectionNotes =
      typeof inspectionNotes === "string" ? inspectionNotes.trim() : undefined;

    // Validate trip fields eagerly before entering transaction for handover activation
    let parsedOdometer = 0;
    let cleanFuelLevel = "";
    if (targetStatus === "active") {
      if (typeof startOdometer === "number") {
        parsedOdometer = Number.isSafeInteger(startOdometer) ? startOdometer : NaN;
      } else if (typeof startOdometer === "string" && /^\d+$/.test(startOdometer.trim())) {
        parsedOdometer = parseInt(startOdometer.trim(), 10);
      } else {
        parsedOdometer = NaN;
      }

      if (!Number.isFinite(parsedOdometer) || parsedOdometer <= 0) {
        return apiError(
          "Handover Blocked: Starting odometer reading is required before vehicle release.",
          400
        );
      }

      cleanFuelLevel = typeof startFuelLevel === "string" ? startFuelLevel.trim() : "";
      if (!cleanFuelLevel) {
        return apiError(
          "Handover Blocked: Starting fuel level is required before vehicle release.",
          400
        );
      }
    }

    // Validate optional payment payload shape strictly when provided
    const hasAnyPaymentField =
      paymentAmount !== undefined || paymentMethod !== undefined || paymentRef !== undefined;
    let parsedPaymentAmount: number | null = null;
    let normalizedPaymentMethod = "";
    let normalizedPaymentRef = "";

    if (targetStatus === "active" && hasAnyPaymentField) {
      parsedPaymentAmount = parseStrictPositiveAmount(paymentAmount);
      normalizedPaymentMethod =
        typeof paymentMethod === "string" ? paymentMethod.trim().toLowerCase() : "";
      normalizedPaymentRef = typeof paymentRef === "string" ? paymentRef.trim() : "";
    }

    let txResult;
    try {
      txResult = await prisma.$transaction(async (tx) => {
        // 1. Lock booking row to serialize concurrent status updates / handover activations
        // Fail-closed (WS4-S4): the lock is mandatory — never skip it silently.
        await tx.$queryRaw`SELECT id FROM tbl_bookings WHERE id = ${bookingId} FOR UPDATE`;

        // 2. Re-read authoritative booking and all payment/refund records inside transaction
        const booking = await tx.booking.findUnique({
          where: { id: bookingId },
          include: {
            payments: true,
          },
        });

        if (!booking || booking.deleted_at) {
          return { error: "Booking not found.", status: 404 as const };
        }

        const oldStatus = booking.status;

        // WS4-S4 / Q19 (D3+D4): enforce the approved transition matrix and
        // Superadmin-only override semantics server-side (role from session).
        const evaluation = evaluateBookingTransition(
          oldStatus as (typeof ALL_BOOKING_STATUSES)[number],
          targetStatus as (typeof ALL_BOOKING_STATUSES)[number],
          { isSuperadmin: admin.role === "superadmin" }
        );
        if (!evaluation.allowed) {
          await tx.auditLog.create({
            data: {
              actor_id: admin.id,
              actor_type: "admin",
              action: "BOOKING_TRANSITION_REJECTED",
              entity: "Booking",
              entity_id: bookingId,
              before_state: { status: oldStatus },
              after_state: {
                requestedStatus: targetStatus,
                reason: cleanNotes,
                overrideAttempted: admin.role === "superadmin",
                denialReason: evaluation.reason ?? null,
              },
            },
          });
          return {
            error: evaluation.reason || `Transition from "${oldStatus}" to "${targetStatus}" is not permitted.`,
            status: 400 as const,
          };
        }
        const overrideUsed = evaluation.override;

        if (targetStatus === "active") {
          if (oldStatus === "active") {
            return {
              error: "Conflict: Vehicle handover has already been activated for this booking.",
              status: 409 as const,
            };
          }
          if (oldStatus === "cancelled" || oldStatus === "completed") {
            return {
              error: `Cannot activate handover for a booking in "${oldStatus}" status.`,
              status: 400 as const,
            };
          }

          // 2a. Re-check Driving License Verification Gate inside transaction.
          // WS4-S4 (D3): never skipped — a booking without a customer cannot
          // prove a verified DL and is blocked explicitly.
          if (!booking.customer_id) {
            return {
              error:
                "Handover Blocked: Booking has no associated customer; driving license verification cannot be completed.",
              status: 400 as const,
            };
          }
          const hasDL = await hasVerifiedDrivingLicense(booking.customer_id, tx);
          if (!hasDL) {
            return {
              error:
                "Handover Blocked: Customer driving license is not verified. Please verify documents in KYC Queue before vehicle handover.",
              status: 400 as const,
            };
          }

          // 2b. Recompute net paid & outstanding balance from latest committed payments/refunds
          const handoverSummary = computeBookingPaymentSummary(
            booking.payments || [],
            booking.total_amount
          );
          const isAlreadyPaid = handoverSummary.isFullyPaid;

          let handoverPaymentCollected: number | null = null;
          if (!isAlreadyPaid) {
            if (parsedPaymentAmount === null) {
              parsedPaymentAmount = parseStrictPositiveAmount(paymentAmount);
            }
            if (!normalizedPaymentMethod && typeof paymentMethod === "string") {
              normalizedPaymentMethod = paymentMethod.trim().toLowerCase();
            }
            if (!normalizedPaymentRef && typeof paymentRef === "string") {
              normalizedPaymentRef = paymentRef.trim();
            }

            if (parsedPaymentAmount === null) {
              return {
                error: `Handover Blocked: A valid finite positive paymentAmount is required to settle the remaining balance of ₹${handoverSummary.outstandingBalance.toLocaleString("en-IN")}.`,
                status: 400 as const,
              };
            }

            if (
              !ALLOWED_HANDOVER_OFFLINE_METHODS.includes(
                normalizedPaymentMethod as (typeof ALLOWED_HANDOVER_OFFLINE_METHODS)[number]
              )
            ) {
              return {
                error: `Handover Blocked: Unsupported offline paymentMethod "${normalizedPaymentMethod || ""}". Allowed: ${ALLOWED_HANDOVER_OFFLINE_METHODS.join(", ")}.`,
                status: 400 as const,
              };
            }

            if (typeof paymentRef !== "string" || normalizedPaymentRef.length < 3) {
              return {
                error:
                  "Handover Blocked: A valid string paymentRef (at least 3 characters) is required for payment collection.",
                status: 400 as const,
              };
            }

            if (
              handoverSummary.outstandingBalance > 0 &&
              parsedPaymentAmount < handoverSummary.outstandingBalance - 0.01
            ) {
              return {
                error: `Handover Blocked: Collected amount (₹${parsedPaymentAmount.toLocaleString("en-IN")}) does not satisfy remaining balance of ₹${handoverSummary.outstandingBalance.toLocaleString("en-IN")}.`,
                status: 400 as const,
              };
            }

            if (
              handoverSummary.outstandingBalance > 0 &&
              parsedPaymentAmount > handoverSummary.outstandingBalance + 0.01
            ) {
              return {
                error: `Handover Blocked: Collected amount (₹${parsedPaymentAmount.toLocaleString("en-IN")}) exceeds remaining balance of ₹${handoverSummary.outstandingBalance.toLocaleString("en-IN")}.`,
                status: 400 as const,
              };
            }

            // Prevent duplicate transaction references
            const duplicatePaymentRef = await tx.payment.findFirst({
              where: { transaction_ref: normalizedPaymentRef },
            });
            if (duplicatePaymentRef) {
              return {
                error: "Conflict: This payment transaction reference has already been recorded.",
                status: 409 as const,
              };
            }

            // Guard against multiple simultaneous handover payment records on the same booking
            const existingHandoverPayment = (booking.payments || []).find((p: any) => {
              if (p.payment_method === "refund") return false;
              if (p.status !== "captured" && p.status !== "successful") return false;
              const meta =
                p.metadata && typeof p.metadata === "object"
                  ? (p.metadata as Record<string, unknown>)
                  : {};
              return Boolean(meta.collected_at_handover);
            });
            if (existingHandoverPayment && handoverSummary.outstandingBalance <= 0.01) {
              return {
                error: "Conflict: A handover payment record already exists for this booking.",
                status: 409 as const,
              };
            }

            const gateway =
              normalizedPaymentMethod === "cash"
                ? "cash"
                : normalizedPaymentMethod === "upi" || normalizedPaymentMethod === "upi_pos"
                  ? "upi"
                  : "admin_pos";

            await tx.payment.create({
              data: {
                booking_id: bookingId,
                transaction_ref: normalizedPaymentRef,
                gateway,
                amount: parsedPaymentAmount,
                currency: "INR",
                status: "captured",
                payment_method: normalizedPaymentMethod,
                metadata: {
                  collected_at_handover: true,
                  collected_by_admin: admin.username,
                  collected_by_admin_id: admin.id,
                  start_odometer: parsedOdometer,
                },
              },
            });

            handoverPaymentCollected = parsedPaymentAmount;
          }

          // 2c. Record Trip in tbl_trips atomically
          await tx.trip.upsert({
            where: { booking_id: bookingId },
            create: {
              booking_id: bookingId,
              start_odometer: parsedOdometer,
              start_fuel_level: cleanFuelLevel,
              inspection_notes:
                cleanInspectionNotes || cleanNotes || "Vehicle handed over to customer.",
              started_at: new Date(),
            },
            update: {
              start_odometer: parsedOdometer,
              start_fuel_level: cleanFuelLevel,
              inspection_notes:
                cleanInspectionNotes || cleanNotes || "Vehicle handed over to customer.",
              started_at: new Date(),
            },
          });

          // 2d. Conditionally update booking status atomically (never activate twice)
          const bookingClaim = await tx.booking.updateMany({
            where: { id: bookingId, status: oldStatus },
            data: {
              status: "active",
              ...(cleanNotes ? { admin_notes: cleanNotes } : {}),
            },
          });
          if (bookingClaim.count === 0) {
            return {
              error: "Conflict: Booking status changed concurrently during handover.",
              status: 409 as const,
            };
          }

          await tx.bookingStatusHistory.create({
            data: {
              booking_id: bookingId,
              from_status: oldStatus,
              to_status: "active",
              changed_by_user_id: admin.id,
              changed_by_role: `admin (${admin.username})`,
              reason: cleanNotes || "Status transitioned to active via Admin Operations",
            },
          });

          await tx.auditLog.create({
            data: {
              actor_id: admin.id,
              actor_type: "admin",
              action: "BOOKING_STATUS_CHANGED",
              entity: "Booking",
              entity_id: bookingId,
              before_state: { status: oldStatus },
              after_state: {
                status: "active",
                ...(overrideUsed ? { override: true } : {}),
                notes: cleanNotes ?? null,
                startOdometer: parsedOdometer,
                startFuelLevel: cleanFuelLevel,
                paymentCollected: handoverPaymentCollected,
                paymentMethod: handoverPaymentCollected ? normalizedPaymentMethod : null,
                paymentRef: handoverPaymentCollected ? normalizedPaymentRef : null,
              },
            },
          });

          return { error: null, previousStatus: oldStatus, newStatus: "active", booking };
        }

        // Non-handover status transition inside the same locked transaction
        await tx.booking.update({
          where: { id: bookingId },
          data: {
            status: targetStatus,
            ...(cleanNotes ? { admin_notes: cleanNotes } : {}),
          },
        });

        if (targetStatus === "cancelled") {
          await tx.cancellation.upsert({
            where: { booking_id: bookingId },
            create: {
              booking_id: bookingId,
              reason: cleanNotes || `Cancelled via Admin Operations by ${admin.username}`,
              cancelled_by: `admin (${admin.username})`,
              refund_amount: 0,
              penalty_amount: 0,
              processed_at: new Date(),
            },
            update: {
              reason: cleanNotes || `Cancelled via Admin Operations by ${admin.username}`,
              cancelled_by: `admin (${admin.username})`,
              processed_at: new Date(),
            },
          });
        }

        await tx.bookingStatusHistory.create({
          data: {
            booking_id: bookingId,
            from_status: oldStatus,
            to_status: targetStatus,
            changed_by_user_id: admin.id,
            changed_by_role: `admin (${admin.username})`,
            reason: cleanNotes || `Status transitioned to ${targetStatus} via Admin Operations`,
          },
        });

        await tx.auditLog.create({
          data: {
            actor_id: admin.id,
            actor_type: "admin",
            action: "BOOKING_STATUS_CHANGED",
            entity: "Booking",
            entity_id: bookingId,
            before_state: { status: oldStatus },
            after_state: {
              status: targetStatus,
              ...(overrideUsed ? { override: true } : {}),
              notes: cleanNotes ?? null,
            },
          },
        });

        return { error: null, previousStatus: oldStatus, newStatus: targetStatus, booking };
      });
    } catch (txErr: any) {
      if (txErr?.code === "P2002") {
        return apiError("Conflict: Duplicate transaction reference detected.", 409);
      }
      throw txErr;
    }

    if (txResult.error) {
      return apiError(txResult.error, txResult.status);
    }

    if (txResult.newStatus === "cancelled" && txResult.booking) {
      dispatchNotificationSafe("notifyBookingCancelled", {
        customerId: txResult.booking.customer_id ?? undefined,
        customerName: txResult.booking.full_name || "Valued Customer",
        customerEmail: txResult.booking.email,
        customerPhone: txResult.booking.phone || "",
        bookingCode: txResult.booking.booking_code,
        carName: txResult.booking.car_name || "Vehicle",
      });
    } else if (txResult.previousStatus !== txResult.newStatus && txResult.booking) {
      dispatchNotificationSafe("notifyBookingStatusUpdate", {
        customerId: txResult.booking.customer_id ?? undefined,
        customerName: txResult.booking.full_name || "Valued Customer",
        customerPhone: txResult.booking.phone || "",
        customerEmail: txResult.booking.email,
        bookingCode: txResult.booking.booking_code,
        carName: txResult.booking.car_name || "Vehicle",
        fromStatus: txResult.previousStatus,
        toStatus: txResult.newStatus,
        reason: cleanNotes,
      });
    }

    return apiSuccess(
      {
        bookingId,
        previousStatus: txResult.previousStatus,
        newStatus: txResult.newStatus,
      },
      "Booking status updated successfully."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to update booking status", 500);
  }
}
