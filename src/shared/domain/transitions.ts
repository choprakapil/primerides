import { BookingStatus, ALL_BOOKING_STATUSES, isValidBookingStatus } from "./status";

/**
 * PrimeRides Booking State Transition Matrix (WS4 S0 owner decisions D3/D4,
 * docs/ai/OWNER_DECISIONS.md §3; formal matrix in
 * docs/audits/WS4_S0_OWNER_DECISION_PACK.md Decision 3).
 *
 * Admin-API rules (expiry is SYSTEM-only via cron, never via this API):
 * - pending: Can transition to confirmed or cancelled (never directly to active)
 * - confirmed: Can transition to active (vehicle handed over) or cancelled
 * - active: Can transition to completed; cancelled is Superadmin-only
 * - completed / cancelled / expired: Terminal states (cannot transition, never overridable)
 *
 * Override (D4): Superadmin role only; never from terminal states; never
 * backwards; never to "expired" (system-only); never pending -> active;
 * never skips KYC/payment prerequisites (enforced by the caller route).
 */
export const ALLOWED_BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["active", "cancelled"],
  active: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
  expired: [],
};

const TERMINAL_BOOKING_STATUSES: BookingStatus[] = ["completed", "cancelled", "expired"];

const BOOKING_STATUS_RANK: Record<BookingStatus, number> = {
  pending: 0,
  confirmed: 1,
  active: 2,
  completed: 3,
  cancelled: 3,
  expired: 3,
};

export interface BookingTransitionEvaluation {
  allowed: boolean;
  /** True when allowed only via the Superadmin override path (D4). */
  override: boolean;
  reason?: string;
}

/**
 * Evaluates a booking status transition under the approved Q19 matrix (D3)
 * and Superadmin override policy (D4). `isSuperadmin` must come from the
 * server-side session role — never from client input.
 */
export function evaluateBookingTransition(
  currentStatus: BookingStatus,
  targetStatus: BookingStatus,
  opts: { isSuperadmin?: boolean } = {}
): BookingTransitionEvaluation {
  const isSuperadmin = opts.isSuperadmin === true;

  if (currentStatus === targetStatus) {
    return {
      allowed: false,
      override: false,
      reason: `Booking is already in "${currentStatus}" status.`,
    };
  }

  const matrixTargets = ALLOWED_BOOKING_TRANSITIONS[currentStatus] || [];
  const isSuperadminOnlyRow = currentStatus === "active" && targetStatus === "cancelled";
  if (matrixTargets.includes(targetStatus) && (!isSuperadminOnlyRow || isSuperadmin)) {
    return { allowed: true, override: false };
  }

  const deny = (reason: string): BookingTransitionEvaluation => ({
    allowed: false,
    override: false,
    reason,
  });

  if (!isSuperadmin) {
    return deny(
      `Transition from "${currentStatus}" to "${targetStatus}" is not permitted. Permitted destination statuses: ${
        matrixTargets.length > 0 ? matrixTargets.join(", ") : "None (Terminal State)"
      }.`
    );
  }

  // Superadmin override eligibility (D4): narrow, never from terminal
  // states, never backwards, never into system-only expiry, never
  // pending -> active (handover requires confirmed first).
  if (TERMINAL_BOOKING_STATUSES.includes(currentStatus)) {
    return deny(`"${currentStatus}" is a terminal status and cannot be transitioned.`);
  }
  if (targetStatus === "expired") {
    return deny("Expiry is system-only and cannot be set via the admin API.");
  }
  if (currentStatus === "pending" && targetStatus === "active") {
    return deny("Booking must be confirmed before handover (pending -> active is not permitted).");
  }
  if (BOOKING_STATUS_RANK[targetStatus] < BOOKING_STATUS_RANK[currentStatus]) {
    return deny("Backwards booking status transitions are not permitted.");
  }

  return { allowed: true, override: true };
}

export function canTransitionBooking(
  currentStatus: BookingStatus,
  targetStatus: BookingStatus,
  isAdminOverride: boolean = false
): { allowed: boolean; reason?: string } {
  const evaluation = evaluateBookingTransition(currentStatus, targetStatus, {
    isSuperadmin: isAdminOverride,
  });
  return { allowed: evaluation.allowed, reason: evaluation.reason };
}

