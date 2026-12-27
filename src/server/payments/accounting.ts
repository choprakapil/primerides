/**
 * Shared server/client-safe payment accounting and multi-payment refund allocation helpers.
 * Keeps gross captured, net paid, pending verification, pending/completed/failed refunds,
 * and outstanding booking balances mathematically consistent across web, customer, and admin.
 */

export interface PaymentLike {
  id: number;
  booking_id?: number;
  transaction_ref?: string | null;
  gateway?: string | null;
  amount: unknown;
  currency?: string | null;
  status: string;
  payment_method?: string | null;
  metadata?: unknown;
  created_at?: string | Date;
}

export interface BookingPaymentSummary {
  grossCaptured: number;
  pendingGateway: number;
  pendingVerification: number;
  authorizedHolds: number;
  pendingPayments: number;
  manuallyVerified: number;
  completedRefunds: number;
  pendingRefunds: number;
  failedRefunds: number;
  completedRefundCount: number;
  pendingRefundCount: number;
  failedRefundCount: number;
  hasConflictingDuplicateRefunds: boolean;
  requiresReconciliation: boolean;
  reconciliationReasons: string[];
  netPaid: number;
  refundableBalance: number;
  outstandingBalance: number;
  isFullyPaid: boolean;
  // WS1 Slice 1 — six-bucket accounting concepts (REMEDIATION_PLAN §2,
  // implementing approved Q23 Option B policy direction). Derived from the
  // deduplicated refund dataset; existing fields above are unchanged.
  actualRefunded: number;
  pendingGatewayRefunds: number;
  pendingOfflineFinancePayouts: number;
  reservedAllocations: number;
  remainingRefundableBalance: number;
  outstandingFinanceLiability: number;
}

export interface DeduplicatedRefundDataset {
  completedRefundsList: PaymentLike[];
  pendingRefundsList: PaymentLike[];
  failedRefundsList: PaymentLike[];
  activeRefundsList: PaymentLike[];
  hasConflictingDuplicate: boolean;
  conflictingRefundKeys: string[];
  hasAmbiguousRefundIdentity: boolean;
}

export interface RefundAllocationChunk {
  capturedPaymentId: number;
  originalPaymentRef: string;
  gateway: string;
  currency: string;
  amount: number;
  availableBefore: number;
}

export interface RefundAllocationFailure {
  ok: false;
  error: string;
  totalAvailable: number;
  requiresReconciliation?: boolean;
  unattributedAmount?: number;
}

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Safely parses numeric currency amounts, rejecting booleans, arrays, objects, NaN, Infinity, or negative numbers.
 */
export function toSafeCurrencyAmount(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? roundCurrency(value) : 0;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || !/^\d+(\.\d+)?$/.test(trimmed)) return 0;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? roundCurrency(parsed) : 0;
  }
  if (value && typeof value === "object" && typeof (value as { toString?: unknown }).toString === "function") {
    // Support Prisma.Decimal instances safely without accepting plain objects/arrays
    if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) {
      const str = String(value).trim();
      if (/^\d+(\.\d+)?$/.test(str)) {
        const parsed = Number(str);
        return Number.isFinite(parsed) && parsed >= 0 ? roundCurrency(parsed) : 0;
      }
    }
  }
  return 0;
}

function normalizeStatus(status: unknown): string {
  return typeof status === "string" ? status.trim().toLowerCase() : "";
}

function normalizeMethod(method: unknown): string {
  return typeof method === "string" ? method.trim().toLowerCase() : "";
}

export function isCapturedPaymentRecord(p: PaymentLike): boolean {
  const s = normalizeStatus(p.status);
  const m = normalizeMethod(p.payment_method);
  return (s === "captured" || s === "successful") && m !== "refund";
}

export function isCompletedRefundRecord(p: PaymentLike): boolean {
  return normalizeMethod(p.payment_method) === "refund" && normalizeStatus(p.status) === "refunded";
}

export function isPendingRefundRecord(p: PaymentLike): boolean {
  return normalizeMethod(p.payment_method) === "refund" && normalizeStatus(p.status) === "pending";
}

export function isFailedRefundRecord(p: PaymentLike): boolean {
  return normalizeMethod(p.payment_method) === "refund" && normalizeStatus(p.status) === "failed";
}

const APPROVED_OFFLINE_REFUND_GATEWAYS = new Set(["cash", "admin_pos", "upi", "offline"]);

export type RefundGatewayClassification = "razorpay" | "offline" | "unknown";

/**
 * Refund gateway values are persisted on Payment.gateway. Unknown/missing
 * values are intentionally not treated as offline: doing so could turn an
 * unclassified gateway obligation into an approved Finance payout.
 */
export function classifyRefundGateway(p: PaymentLike): RefundGatewayClassification {
  const gateway = typeof p.gateway === "string" ? p.gateway.trim().toLowerCase() : "";
  if (gateway === "razorpay") return "razorpay";
  if (APPROVED_OFFLINE_REFUND_GATEWAYS.has(gateway)) return "offline";
  return "unknown";
}

type RefundIdentity = {
  internal?: string;
  gateway?: string;
  transaction?: string;
};

function normalizeRefundIdentifier(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return normalized || null;
}

function getRefundIdentity(p: PaymentLike): RefundIdentity {
  const meta =
    p.metadata && typeof p.metadata === "object" && !Array.isArray(p.metadata)
      ? (p.metadata as Record<string, unknown>)
      : {};
  return {
    internal: normalizeRefundIdentifier(meta.internalRefundRef) ?? undefined,
    gateway: normalizeRefundIdentifier(meta.gatewayRefundId) ?? undefined,
    transaction: normalizeRefundIdentifier(p.transaction_ref) ?? undefined,
  };
}

type RefundStatus = "pending" | "failed" | "refunded";

/**
 * Refund rows are updated in place through pending -> failed/refunded and
 * webhook reconciliation refuses to reverse refunded rows. When duplicate
 * rows exist for one stable identity, this state ordering selects the most
 * authoritative persisted state without using timestamps (timestamps can
 * conflict across retries and webhook delivery).
 */
function refundStatusPriority(status: unknown): number {
  switch (normalizeStatus(status) as RefundStatus) {
    case "refunded":
      return 3;
    case "failed":
      return 2;
    case "pending":
      return 1;
    default:
      return 0;
  }
}

/**
 * Resolve only identifiers that prove a relationship:
 * - an internal obligation reference links all attempts for that obligation;
 * - a gateway refund ID links source rows for that gateway attempt;
 * - transaction_ref is linked to a known internal/gateway identifier, because the
 *   application uses it for both the pre-gateway lock and post-gateway attempt ref.
 *
 * A gateway ID shared by two different internal obligations is explicitly
 * conflicting. Those rows are not silently collapsed.
 */
function deduplicateRefundRecords(refundRows: PaymentLike[]): {
  deduped: PaymentLike[];
  hasConflictingDuplicate: boolean;
  conflictingRefundKeys: string[];
} {
  const usable = refundRows.filter((r) => toSafeCurrencyAmount(r.amount) > 0);
  const identities = usable.map(getRefundIdentity);
  const parent = usable.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  const tokenOwners = new Map<string, number>();
  const knownGatewayIds = new Set(identities.map((i) => i.gateway).filter(Boolean));
  const knownInternalRefs = new Set(identities.map((i) => i.internal).filter(Boolean));
  const tokensFor = (identity: RefundIdentity): string[] => {
    const tokens: string[] = [];
    if (identity.internal) tokens.push(`internal:${identity.internal}`);
    if (identity.gateway) tokens.push(`gateway:${identity.gateway}`);
    if (identity.transaction) {
      tokens.push(`transaction:${identity.transaction}`);
      if (knownGatewayIds.has(identity.transaction)) tokens.push(`gateway:${identity.transaction}`);
      if (knownInternalRefs.has(identity.transaction)) tokens.push(`internal:${identity.transaction}`);
    }
    return tokens;
  };

  usable.forEach((_, index) => {
    for (const token of tokensFor(identities[index])) {
      const owner = tokenOwners.get(token);
      if (owner !== undefined) union(index, owner);
      else tokenOwners.set(token, index);
    }
  });

  const groups = new Map<number, number[]>();
  usable.forEach((_, index) => {
    const root = find(index);
    const group = groups.get(root) || [];
    group.push(index);
    groups.set(root, group);
  });

  const deduped: PaymentLike[] = [];
  let hasConflictingDuplicate = false;
  const conflictingRefundKeys: string[] = [];
  for (const indexes of groups.values()) {
    const groupRows = indexes.map((index) => usable[index]);
    const internals = new Set(indexes.map((index) => identities[index].internal).filter(Boolean));
    const gateways = new Set(indexes.map((index) => identities[index].gateway).filter(Boolean));
    const amounts = new Set(groupRows.map((r) => toSafeCurrencyAmount(r.amount)));
    const conflicting = internals.size > 1;
    if (conflicting || amounts.size > 1) {
      hasConflictingDuplicate = true;
      conflictingRefundKeys.push(
        [...internals, ...gateways].map((value) => String(value)).join("|") || "unknown"
      );
    }
    // Conflicting identity components are retained individually and escalated;
    // otherwise select the highest lifecycle state exactly once.
    if (conflicting) {
      deduped.push(...groupRows);
      continue;
    }
    const hasAttemptHistory = groupRows.some((row) => {
      const meta =
        row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
          ? (row.metadata as Record<string, unknown>)
          : {};
      return typeof meta.refundAttemptRef === "string" || typeof meta.refundRetryCount === "number";
    });
    const selected = groupRows.reduce((best, row) => {
      if (hasAttemptHistory) {
        const bestMeta = jsonObjectForAccounting(best.metadata);
        const rowMeta = jsonObjectForAccounting(row.metadata);
        const bestRetry =
          typeof bestMeta.refundRetryCount === "number" ? bestMeta.refundRetryCount : 0;
        const rowRetry =
          typeof rowMeta.refundRetryCount === "number" ? rowMeta.refundRetryCount : 0;
        if (rowRetry !== bestRetry) return rowRetry > bestRetry ? row : best;
        const bestTime = best.created_at ? new Date(best.created_at).getTime() : best.id;
        const rowTime = row.created_at ? new Date(row.created_at).getTime() : row.id;
        if (rowTime !== bestTime) return rowTime > bestTime ? row : best;
      }
      const bestPriority = refundStatusPriority(best.status);
      const rowPriority = refundStatusPriority(row.status);
      return rowPriority > bestPriority ||
        (rowPriority === bestPriority &&
          toSafeCurrencyAmount(row.amount) > toSafeCurrencyAmount(best.amount))
        ? row
        : best;
    });
    deduped.push(selected);
  }

  return { deduped, hasConflictingDuplicate, conflictingRefundKeys };
}

function jsonObjectForAccounting(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/**
 * Produces the canonical deduplicated refund dataset shared by balance math,
 * refund allocation, and customer/admin refund counters.
 */
export function getDeduplicatedRefundDataset(payments: PaymentLike[] = []): DeduplicatedRefundDataset {
  const rawRefundRows = payments.filter((p) => normalizeMethod(p.payment_method) === "refund");
  // Deduplicate before status classification. A pending lock, failed retry,
  // and completed webhook row may represent one obligation and must never
  // occupy multiple accounting buckets.
  const allResult = deduplicateRefundRecords(rawRefundRows);
  const completedRefundsList = allResult.deduped.filter(
    (p) => normalizeStatus(p.status) === "refunded"
  );
  const pendingRefundsList = allResult.deduped.filter(
    (p) => normalizeStatus(p.status) === "pending"
  );
  const failedRefundsList = allResult.deduped.filter(
    (p) => normalizeStatus(p.status) === "failed"
  );
  const activeRefundsList = allResult.deduped.filter((p) => {
    const s = normalizeStatus(p.status);
    return s === "refunded" || s === "pending";
  });

  return {
    completedRefundsList,
    pendingRefundsList,
    failedRefundsList,
    activeRefundsList,
    hasConflictingDuplicate: allResult.hasConflictingDuplicate,
    conflictingRefundKeys: allResult.conflictingRefundKeys,
    hasAmbiguousRefundIdentity: rawRefundRows.some((p) => {
      const identity = getRefundIdentity(p);
      return !identity.internal && !identity.gateway && !identity.transaction;
    }),
  };
}

export function computeBookingPaymentSummary(
  payments: PaymentLike[] = [],
  bookingTotalAmount: unknown = 0
): BookingPaymentSummary {
  let grossCaptured = 0;
  let pendingGateway = 0;
  let pendingVerification = 0;
  let authorizedHolds = 0;
  let manuallyVerified = 0;
  let completedRefunds = 0;
  let pendingRefunds = 0;
  let failedRefunds = 0;

  const refundDataset = getDeduplicatedRefundDataset(payments);

  for (const r of refundDataset.completedRefundsList) {
    completedRefunds = roundCurrency(completedRefunds + toSafeCurrencyAmount(r.amount));
  }
  for (const r of refundDataset.pendingRefundsList) {
    pendingRefunds = roundCurrency(pendingRefunds + toSafeCurrencyAmount(r.amount));
  }
  for (const r of refundDataset.failedRefundsList) {
    failedRefunds = roundCurrency(failedRefunds + toSafeCurrencyAmount(r.amount));
  }

  const capturedForAttribution: PaymentLike[] = [];
  for (const p of payments) {
    const amt = toSafeCurrencyAmount(p.amount);
    if (amt <= 0) continue;

    const status = normalizeStatus(p.status);
    const pm = normalizeMethod(p.payment_method);

    if (pm === "refund") {
      continue;
    }

    if (isCapturedPaymentRecord(p)) {
      grossCaptured = roundCurrency(grossCaptured + amt);
      capturedForAttribution.push(p);
      const meta = (p.metadata && typeof p.metadata === "object" ? p.metadata : {}) as Record<string, unknown>;
      const gw = typeof p.gateway === "string" ? p.gateway.trim().toLowerCase() : "";
      if (
        gw === "cash" ||
        gw === "admin_pos" ||
        gw === "upi" ||
        pm === "cash" ||
        pm === "card_pos" ||
        pm === "upi_pos" ||
        Boolean(meta.verified_by_admin_id) ||
        Boolean(meta.manual_admin_entry)
      ) {
        manuallyVerified = roundCurrency(manuallyVerified + amt);
      }
    } else if (status === "pending_verification") {
      pendingVerification = roundCurrency(pendingVerification + amt);
    } else if (status === "authorized") {
      authorizedHolds = roundCurrency(authorizedHolds + amt);
    } else if (status === "pending") {
      pendingGateway = roundCurrency(pendingGateway + amt);
    }
  }

  const reconciliationReasons: string[] = [];
  if (refundDataset.hasConflictingDuplicate) {
    reconciliationReasons.push(
      `Conflicting duplicate refund amounts detected for reference(s): ${refundDataset.conflictingRefundKeys.join(", ") || "unknown"}.`
    );
  }
  if (refundDataset.hasAmbiguousRefundIdentity) {
    reconciliationReasons.push(
      "Refund record(s) are missing a stable gateway refund ID or transaction reference."
    );
  }
  if (capturedForAttribution.length > 1 && refundDataset.activeRefundsList.length > 0) {
    const hasUnattributed = refundDataset.activeRefundsList.some((r) => {
      const meta =
        r.metadata && typeof r.metadata === "object" && !Array.isArray(r.metadata)
          ? (r.metadata as Record<string, unknown>)
          : {};
      const origId = typeof meta.original_payment_id === "number" ? meta.original_payment_id : null;
      const origRef =
        typeof meta.original_payment_ref === "string" && meta.original_payment_ref.trim()
          ? meta.original_payment_ref.trim()
          : typeof meta.originalPaymentRef === "string" && meta.originalPaymentRef.trim()
            ? meta.originalPaymentRef.trim()
            : null;
      const matched =
        (origId ? capturedForAttribution.some((c) => c.id === origId) : false) ||
        (origRef ? capturedForAttribution.some((c) => c.transaction_ref === origRef) : false);
      return !matched;
    });
    if (hasUnattributed) {
      reconciliationReasons.push(
        "Unattributed historical refund record(s) found across multiple captured payments."
      );
    }
  }

  grossCaptured = roundCurrency(grossCaptured);
  pendingGateway = roundCurrency(pendingGateway);
  pendingVerification = roundCurrency(pendingVerification);
  authorizedHolds = roundCurrency(authorizedHolds);
  manuallyVerified = roundCurrency(manuallyVerified);
  completedRefunds = roundCurrency(completedRefunds);
  pendingRefunds = roundCurrency(pendingRefunds);
  failedRefunds = roundCurrency(failedRefunds);

  const pendingPayments = roundCurrency(pendingGateway + pendingVerification + authorizedHolds);

  // Six-bucket derivation (WS1 Slice 1): buckets are computed from the
  // deduplicated refund dataset (each obligation counted once by refund key).
  const sumRefundAmounts = (list: PaymentLike[]) =>
    roundCurrency(list.reduce((sum, r) => sum + toSafeCurrencyAmount(r.amount), 0));
  const actualRefunded = completedRefunds;
  const pendingGatewayRefunds = sumRefundAmounts(
    refundDataset.pendingRefundsList.filter((p) => classifyRefundGateway(p) === "razorpay")
  );
  const pendingOfflineFinancePayouts = sumRefundAmounts(
    refundDataset.pendingRefundsList.filter((p) => classifyRefundGateway(p) === "offline")
  );
  const unclassifiedPendingRefunds = sumRefundAmounts(
    refundDataset.pendingRefundsList.filter((p) => classifyRefundGateway(p) === "unknown")
  );
  if (unclassifiedPendingRefunds > 0) {
    reconciliationReasons.push(
      "Pending refund record(s) have an unknown or missing gateway and are held as unresolved liability."
    );
  }
  // Unknown pending records remain reserved conservatively, but are not
  // reported as an approved offline Finance payout.
  const outstandingFinanceLiability = roundCurrency(
    pendingOfflineFinancePayouts + unclassifiedPendingRefunds + failedRefunds
  );
  const reservedAllocations = roundCurrency(pendingGatewayRefunds + outstandingFinanceLiability);
  const remainingRefundableBalance = Math.max(
    0,
    roundCurrency(grossCaptured - actualRefunded - reservedAllocations)
  );

  const netPaid = Math.max(0, roundCurrency(grossCaptured - completedRefunds));
  const refundableBalance = Math.max(
    0,
    roundCurrency(grossCaptured - completedRefunds - pendingRefunds)
  );

  const totalRequired = Math.max(0, toSafeCurrencyAmount(bookingTotalAmount));
  const outstandingBalance = Math.max(0, roundCurrency(totalRequired - netPaid));
  const isFullyPaid = totalRequired <= 0 ? true : netPaid >= totalRequired - 0.01;

  return {
    grossCaptured,
    pendingGateway,
    pendingVerification,
    authorizedHolds,
    pendingPayments,
    manuallyVerified,
    completedRefunds,
    pendingRefunds,
    failedRefunds,
    completedRefundCount: refundDataset.completedRefundsList.length,
    pendingRefundCount: refundDataset.pendingRefundsList.length,
    failedRefundCount: refundDataset.failedRefundsList.length,
    hasConflictingDuplicateRefunds: refundDataset.hasConflictingDuplicate,
    requiresReconciliation: reconciliationReasons.length > 0,
    reconciliationReasons,
    netPaid,
    refundableBalance,
    outstandingBalance,
    isFullyPaid,
    actualRefunded,
    pendingGatewayRefunds,
    pendingOfflineFinancePayouts,
    reservedAllocations,
    remainingRefundableBalance,
    outstandingFinanceLiability,
  };
}

/**
 * Allocates a requested refund amount across one or more captured payments without ever
 * exceeding any individual captured payment's remaining refundable balance.
 * Ambiguous unattributed refund records across multiple captured payments are escalated
 * for manual reconciliation instead of guessing which original payment was refunded.
 */
export function allocateRefundAcrossCapturedPayments(
  payments: PaymentLike[],
  requestedAmount: number
): { ok: true; allocations: RefundAllocationChunk[]; totalAvailable: number } | RefundAllocationFailure {
  const target = roundCurrency(requestedAmount);
  if (!Number.isFinite(target) || target <= 0) {
    return { ok: false, error: "Refund amount must be a positive number.", totalAvailable: 0 };
  }

  const captured = payments
    .filter((p) => isCapturedPaymentRecord(p) && Boolean(p.transaction_ref) && toSafeCurrencyAmount(p.amount) > 0)
    .slice()
    .sort((a, b) => {
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
      if (ta !== tb) return ta - tb;
      return a.id - b.id;
    });

  if (captured.length === 0) {
    return {
      ok: false,
      error: "Cannot process refund: No captured payments with a valid transaction reference exist.",
      totalAvailable: 0,
    };
  }

  // Track remaining balance per captured payment
  const perPaymentRemaining = new Map<number, number>();
  for (const cap of captured) {
    perPaymentRemaining.set(cap.id, toSafeCurrencyAmount(cap.amount));
  }

  const refundDataset = getDeduplicatedRefundDataset(payments);
  const activeRefunds = refundDataset.activeRefundsList;
  const { hasConflictingDuplicate, conflictingRefundKeys } = refundDataset;

  if (hasConflictingDuplicate) {
    return {
      ok: false,
      error: `Manual reconciliation required: Conflicting duplicate refund records detected under gateway/transaction reference(s): ${conflictingRefundKeys.join(", ")}.`,
      requiresReconciliation: true,
      totalAvailable: 0,
    };
  }

  let unattributedAmount = 0;
  let hasUnmatchedMultiSourceAmbiguity = false;

  for (const rfnd of activeRefunds) {
    const rfndAmt = toSafeCurrencyAmount(rfnd.amount);
    if (rfndAmt <= 0) continue;

    const meta = (rfnd.metadata && typeof rfnd.metadata === "object" ? rfnd.metadata : {}) as Record<string, unknown>;
    const origId = typeof meta.original_payment_id === "number" ? meta.original_payment_id : null;
    const origRef =
      typeof meta.original_payment_ref === "string"
        ? meta.original_payment_ref.trim()
        : typeof meta.originalPaymentRef === "string"
          ? meta.originalPaymentRef.trim()
          : null;

    const matchedCap =
      (origId ? captured.find((c) => c.id === origId) : undefined) ||
      (origRef ? captured.find((c) => c.transaction_ref === origRef) : undefined);

    if (matchedCap) {
      const prev = perPaymentRemaining.get(matchedCap.id) || 0;
      if (rfndAmt > prev + 0.001) {
        hasUnmatchedMultiSourceAmbiguity = true;
        unattributedAmount = roundCurrency(unattributedAmount + (rfndAmt - prev));
        perPaymentRemaining.set(matchedCap.id, 0);
      } else {
        perPaymentRemaining.set(matchedCap.id, Math.max(0, roundCurrency(prev - rfndAmt)));
      }
    } else {
      unattributedAmount = roundCurrency(unattributedAmount + rfndAmt);
    }
  }

  // Single captured payment: an unattributed legacy refund unambiguously came from that sole captured payment
  if (unattributedAmount > 0.001 && captured.length === 1 && !hasUnmatchedMultiSourceAmbiguity) {
    const soleCap = captured[0];
    const prev = perPaymentRemaining.get(soleCap.id) || 0;
    if (unattributedAmount > prev + 0.001) {
      return {
        ok: false,
        error: "Manual reconciliation required: Unattributed historical refund exceeds the sole captured payment amount.",
        requiresReconciliation: true,
        unattributedAmount,
        totalAvailable: 0,
      };
    }
    perPaymentRemaining.set(soleCap.id, Math.max(0, roundCurrency(prev - unattributedAmount)));
    unattributedAmount = 0;
  } else if (unattributedAmount > 0.001 || hasUnmatchedMultiSourceAmbiguity) {
    const rawTotalRemaining = roundCurrency(
      Array.from(perPaymentRemaining.values()).reduce((sum, v) => sum + v, 0)
    );
    return {
      ok: false,
      error:
        "Manual reconciliation required: Unattributed or over-allocated historical refund record(s) exist across multiple captured payments without an original payment reference.",
      requiresReconciliation: true,
      unattributedAmount,
      totalAvailable: Math.max(0, roundCurrency(rawTotalRemaining - unattributedAmount)),
    };
  }

  const totalAvailable = roundCurrency(
    Array.from(perPaymentRemaining.values()).reduce((sum, v) => sum + v, 0)
  );

  if (target > totalAvailable + 0.001) {
    return {
      ok: false,
      error: `Refund amount (₹${target.toLocaleString("en-IN")}) exceeds available refundable balance of ₹${totalAvailable.toLocaleString("en-IN")}.`,
      totalAvailable,
    };
  }

  const allocations: RefundAllocationChunk[] = [];
  let remainingToAllocate = target;

  for (const cap of captured) {
    if (remainingToAllocate <= 0.001) break;
    const avail = perPaymentRemaining.get(cap.id) || 0;
    if (avail <= 0.001) continue;

    const chunkAmount = Math.min(avail, remainingToAllocate);
    const roundedChunk = roundCurrency(chunkAmount);
    if (roundedChunk <= 0) continue;

    allocations.push({
      capturedPaymentId: cap.id,
      originalPaymentRef: String(cap.transaction_ref),
      gateway: String(cap.gateway || "razorpay"),
      currency: String(cap.currency || "INR"),
      amount: roundedChunk,
      availableBefore: avail,
    });

    remainingToAllocate = roundCurrency(remainingToAllocate - roundedChunk);
  }

  if (remainingToAllocate > 0.01 || allocations.length === 0) {
    return {
      ok: false,
      error: "Unable to allocate full refund across existing captured payments.",
      totalAvailable,
    };
  }

  return { ok: true, allocations, totalAvailable };
}
