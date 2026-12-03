/**
 * PrimeRides Centralized Domain Status & Enum Registry (SSOT)
 * 
 * Single Source of Truth for all entity statuses across:
 * - Public Web
 * - Customer Portal (/account)
 * - Operations Admin Portal (/admin)
 * - Mobile Applications (iOS / Android)
 * - Backend APIs & Invoicing Engine
 */

// =============================================================================
// 1. BOOKING STATUS REGISTRY
// =============================================================================

export type BookingStatus =
  | "pending"
  | "confirmed"
  | "active"
  | "completed"
  | "cancelled"
  | "expired";

export interface BookingStatusMeta {
  key: BookingStatus;
  label: string;
  shortLabel?: string;
  description: string;
  badgeClass: string;
  dotClass: string;
  iconName: "Clock" | "CheckCircle2" | "Car" | "Check" | "XCircle" | "ClockAlert";
  isTerminal: boolean;
  releasesFleet: boolean;
  showInFilterTabs: boolean;
  filterOrder: number;
}

export const BOOKING_STATUS_CONFIG: Record<BookingStatus, BookingStatusMeta> = {
  pending: {
    key: "pending",
    label: "Pending",
    shortLabel: "Pending",
    description: "Awaiting customer checkout, verification, or payment settlement",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100",
    dotClass: "bg-amber-500",
    iconName: "Clock",
    isTerminal: false,
    releasesFleet: false,
    showInFilterTabs: true,
    filterOrder: 1,
  },
  confirmed: {
    key: "confirmed",
    label: "Confirmed",
    shortLabel: "Confirmed",
    description: "Reservation locked on fleet; awaiting curbside vehicle handover",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100",
    dotClass: "bg-emerald-500",
    iconName: "CheckCircle2",
    isTerminal: false,
    releasesFleet: false,
    showInFilterTabs: true,
    filterOrder: 2,
  },
  active: {
    key: "active",
    label: "Active (On Trip)",
    shortLabel: "Active",
    description: "Vehicle released to customer; odometer reading recorded on road",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100",
    dotClass: "bg-sky-500",
    iconName: "Car",
    isTerminal: false,
    releasesFleet: false,
    showInFilterTabs: true,
    filterOrder: 3,
  },
  completed: {
    key: "completed",
    label: "Completed",
    shortLabel: "Completed",
    description: "Vehicle returned to hub in good condition; trip finished",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200",
    dotClass: "bg-slate-500",
    iconName: "Check",
    isTerminal: true,
    releasesFleet: true,
    showInFilterTabs: true,
    filterOrder: 4,
  },
  cancelled: {
    key: "cancelled",
    label: "Cancelled",
    shortLabel: "Cancelled",
    description: "Reservation cancelled by customer or admin; dates freed for fleet",
    badgeClass: "bg-red-50 text-red-700 border-red-200 hover:bg-red-100",
    dotClass: "bg-red-500",
    iconName: "XCircle",
    isTerminal: true,
    releasesFleet: true,
    showInFilterTabs: true,
    filterOrder: 5,
  },
  expired: {
    key: "expired",
    label: "Expired",
    shortLabel: "Expired",
    description: "Pending reservation window elapsed without payment; inventory released",
    badgeClass: "bg-zinc-100 text-zinc-700 border-zinc-300 hover:bg-zinc-200",
    dotClass: "bg-zinc-400",
    iconName: "ClockAlert",
    isTerminal: true,
    releasesFleet: true,
    showInFilterTabs: true,
    filterOrder: 6,
  },
};

export const ALL_BOOKING_STATUSES: BookingStatus[] = [
  "pending",
  "confirmed",
  "active",
  "completed",
  "cancelled",
  "expired",
];

export function isValidBookingStatus(status: unknown): status is BookingStatus {
  return typeof status === "string" && ALL_BOOKING_STATUSES.includes(status as BookingStatus);
}

export function getBookingStatusMeta(status: string | null | undefined): BookingStatusMeta {
  if (status && isValidBookingStatus(status)) {
    return BOOKING_STATUS_CONFIG[status];
  }
  return {
    key: "pending",
    label: status ? String(status).toUpperCase() : "Unknown",
    description: "Status unrecognized",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
    dotClass: "bg-slate-400",
    iconName: "Clock",
    isTerminal: false,
    releasesFleet: false,
    showInFilterTabs: false,
    filterOrder: 99,
  };
}

export function getBookingFilterTabs(): Array<{ key: string; label: string }> {
  const tabs = Object.values(BOOKING_STATUS_CONFIG)
    .filter((meta) => meta.showInFilterTabs)
    .sort((a, b) => a.filterOrder - b.filterOrder)
    .map((meta) => ({
      key: meta.key,
      label: meta.label,
    }));

  return [{ key: "all", label: "All" }, ...tabs];
}

// =============================================================================
// 2. PAYMENT STATUS REGISTRY
// =============================================================================

export type PaymentStatus =
  | "pending"
  | "captured"
  | "successful"
  | "failed"
  | "refunded"
  | "partial"
  | "scheduled_at_handover";

export interface PaymentStatusMeta {
  key: PaymentStatus;
  label: string;
  badgeClass: string;
  isPaid: boolean;
}

export const PAYMENT_STATUS_CONFIG: Record<string, PaymentStatusMeta> = {
  captured: {
    key: "captured",
    label: "Paid",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    isPaid: true,
  },
  successful: {
    key: "successful",
    label: "Paid",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    isPaid: true,
  },
  partial: {
    key: "partial",
    label: "Partially Paid",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
    isPaid: false,
  },
  pending: {
    key: "pending",
    label: "Unpaid",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    isPaid: false,
  },
  scheduled_at_handover: {
    key: "scheduled_at_handover",
    label: "Pay at Handover",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    isPaid: false,
  },
  failed: {
    key: "failed",
    label: "Failed",
    badgeClass: "bg-red-100 text-red-800 border-red-200",
    isPaid: false,
  },
  refunded: {
    key: "refunded",
    label: "Refunded",
    badgeClass: "bg-purple-100 text-purple-800 border-purple-200",
    isPaid: false,
  },
};

export function getPaymentStatusMeta(status: string | null | undefined): PaymentStatusMeta {
  const norm = (status || "pending").toLowerCase();
  return (
    PAYMENT_STATUS_CONFIG[norm] || {
      key: "pending",
      label: norm.toUpperCase(),
      badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
      isPaid: false,
    }
  );
}

// =============================================================================
// 3. KYC / IDENTITY DOCUMENT STATUS REGISTRY
// =============================================================================

export type KycStatus = "missing" | "pending" | "verified" | "rejected";

export interface KycStatusMeta {
  key: KycStatus;
  label: string;
  badgeClass: string;
  isHandoverEligible: boolean;
}

export const KYC_STATUS_CONFIG: Record<KycStatus, KycStatusMeta> = {
  verified: {
    key: "verified",
    label: "Verified DL",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    isHandoverEligible: true,
  },
  pending: {
    key: "pending",
    label: "Review Pending",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    isHandoverEligible: false,
  },
  rejected: {
    key: "rejected",
    label: "Rejected DL",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
    isHandoverEligible: false,
  },
  missing: {
    key: "missing",
    label: "DL Required",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    isHandoverEligible: false,
  },
};

export function getKycStatusMeta(status: string | null | undefined, hasVerifiedDL?: boolean): KycStatusMeta {
  if (hasVerifiedDL) {
    return KYC_STATUS_CONFIG.verified;
  }
  const norm = (status || "missing").toLowerCase() as KycStatus;
  return KYC_STATUS_CONFIG[norm] || KYC_STATUS_CONFIG.missing;
}

// =============================================================================
// 4. FLEET / VEHICLE STATUS REGISTRY
// =============================================================================

export type CarStatus = "active" | "maintenance" | "disabled";

export interface CarStatusMeta {
  key: CarStatus;
  label: string;
  badgeClass: string;
  isBookable: boolean;
}

export const CAR_STATUS_CONFIG: Record<CarStatus, CarStatusMeta> = {
  active: {
    key: "active",
    label: "Available",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    isBookable: true,
  },
  maintenance: {
    key: "maintenance",
    label: "Maintenance",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    isBookable: false,
  },
  disabled: {
    key: "disabled",
    label: "Disabled",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    isBookable: false,
  },
};

