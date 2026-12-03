import { BookingStatus, ALL_BOOKING_STATUSES, isValidBookingStatus } from "./status";

/**
 * PrimeRides Booking State Transition Matrix
 * 
 * Rules:
 * - pending: Can transition to confirmed, cancelled, or expired
 * - confirmed: Can transition to active (vehicle handed over) or cancelled
 * - active: Can transition to completed (vehicle returned) or cancelled (emergency break)
 * - completed: Terminal state (cannot transition)
 * - cancelled: Terminal state (cannot transition)
 * - expired: Terminal state (cannot transition)
 */
export const ALLOWED_BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  pending: ["confirmed", "cancelled", "expired"],
  confirmed: ["active", "cancelled"],
  active: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
  expired: [],
};

export function canTransitionBooking(
  currentStatus: BookingStatus,
  targetStatus: BookingStatus,
  isAdminOverride: boolean = false
): { allowed: boolean; reason?: string } {
  if (currentStatus === targetStatus) {
    return { allowed: true };
  }

  if (isAdminOverride) {
    return { allowed: true };
  }

  const allowedTargets = ALLOWED_BOOKING_TRANSITIONS[currentStatus] || [];
  if (allowedTargets.includes(targetStatus)) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: `Invalid status transition from "${currentStatus}" to "${targetStatus}". Permitted destination statuses: ${
      allowedTargets.length > 0 ? allowedTargets.join(", ") : "None (Terminal State)"
    }.`,
  };
}

