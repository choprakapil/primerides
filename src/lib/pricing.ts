/**
 * PrimeRides Canonical Pricing & Tariff Utilities
 *
 * Mirrors server-side calculation from src/server/booking/index.ts
 * Ensures 100% pricing parity across:
 * 1. Customer Vehicle Detail Booking Card
 * 2. Admin Desk Walk-In Reservation Modal
 * 3. Server Booking Engine & Invoicing
 */

export const CHAUFFEUR_RATE_PER_DAY = 1500;
export const DEFAULT_SECURITY_DEPOSIT = 5000;
export const DEFAULT_GST_RATE_PERCENTAGE = 18;

export const RENTAL_MODES = ["self_drive", "chauffeur", "both"] as const;
export type RentalMode = (typeof RENTAL_MODES)[number];

/**
 * Normalizes a vehicle rental_mode value to a supported option, defaulting to "both".
 */
export function normalizeRentalMode(val: unknown): RentalMode {
  if (typeof val !== "string") return "both";
  const normalized = val.trim().toLowerCase();
  if (normalized === "self_drive" || normalized === "chauffeur" || normalized === "both") {
    return normalized;
  }
  return "both";
}

/**
 * Validates and resolves the daily chauffeur fee rate: car override -> global setting -> canonical fallback.
 */
export function resolveEffectiveChauffeurRate(
  carRate?: number | string | null,
  globalDefaultRate?: number | string | null
): number {
  if (carRate !== undefined && carRate !== null && carRate !== "") {
    const parsedCar = Number(carRate);
    if (Number.isFinite(parsedCar) && parsedCar >= 0) {
      return parsedCar;
    }
  }
  if (globalDefaultRate !== undefined && globalDefaultRate !== null && globalDefaultRate !== "") {
    const parsedGlobal = Number(globalDefaultRate);
    if (Number.isFinite(parsedGlobal) && parsedGlobal >= 0) {
      return parsedGlobal;
    }
  }
  return CHAUFFEUR_RATE_PER_DAY;
}

export interface BookingTariffInput {
  startDate: Date | string;
  endDate: Date | string;
  planPrice: number;
  securityDeposit?: number;
  withChauffeur?: boolean;
  chauffeurRatePerDay?: number;
  discountAmount?: number;
  gstRatePercentage?: number;
  isMonthlyPlan?: boolean;
  freeKm?: number;
}

export interface BookingTariffEstimate {
  diffHours: number;
  diffDays: number;
  billingUnits: number;
  unitPlanPrice: number;
  planPrice: number;
  effectiveFreeKm: number;
  chauffeurRatePerDay: number;
  chauffeurFee: number;
  grossAmount: number;
  discountAmount: number;
  taxableAmount: number;
  gstAmount: number;
  securityDeposit: number;
  netPayableAmount: number;
  grandTotal: number;
}

/**
 * Checks whether a rental plan represents a monthly subscription package.
 */
export function isMonthlyRentalPlan(
  plan?: {
    plan_type?: string | null;
    name?: string | null;
    duration_days?: number | null;
  } | null
): boolean {
  if (!plan) return false;
  const pt = String(plan.plan_type || "").toLowerCase();
  const nm = String(plan.name || "").toLowerCase();
  return pt.includes("month") || nm.includes("month") || Number(plan.duration_days || 0) >= 28;
}

/**
 * Deterministically computes monthly billing cycles (1–60) from start & end timestamps.
 * Exact 30-day steps (e.g. from Hero / CarBookingCard month stepper) map 1:1 (30->1, 60->2, ..., 1800->60);
 * calendar-month spans within 31 days count as 1 month, longer spans round cleanly to the nearest month.
 */
export function calculateMonthlyBillingUnits(
  startDate: Date | string,
  endDate: Date | string
): number {
  const start = typeof startDate === "string" ? new Date(startDate) : startDate;
  const end = typeof endDate === "string" ? new Date(endDate) : endDate;
  const sTime = start.getTime();
  const eTime = end.getTime();

  if (isNaN(sTime) || isNaN(eTime) || eTime <= sTime) return 1;

  const diffDays = Math.max(1, Math.round((eTime - sTime) / (1000 * 60 * 60 * 24)));
  if (diffDays <= 31) return 1;
  if (diffDays % 30 === 0) {
    return Math.max(1, Math.min(60, diffDays / 30));
  }
  return Math.max(1, Math.min(60, Math.round(diffDays / 30.4375)));
}

/**
 * Adds N 30-day monthly cycles to an ISO-local datetime string (YYYY-MM-DDTHH:mm).
 */
export function addMonthsToIsoLocal(startIso: string, months: number): string {
  const safeMonths = Math.max(1, Math.min(60, Math.floor(Number(months) || 1)));
  const parsed = new Date(startIso);
  if (isNaN(parsed.getTime())) return startIso;
  const next = new Date(parsed.getTime());
  next.setDate(next.getDate() + safeMonths * 30);
  const local = new Date(next.getTime() - next.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

/**
 * Calculates standardized rental tariff estimate.
 */
export function calculateBookingTariff(input: BookingTariffInput): BookingTariffEstimate {
  const start = typeof input.startDate === "string" ? new Date(input.startDate) : input.startDate;
  const end = typeof input.endDate === "string" ? new Date(input.endDate) : input.endDate;

  const sTime = start.getTime();
  const eTime = end.getTime();

  let diffHours = 24;
  let diffDays = 1;

  if (!isNaN(sTime) && !isNaN(eTime) && eTime > sTime) {
    const diffMs = eTime - sTime;
    diffHours = Math.ceil(diffMs / (1000 * 60 * 60));
    diffDays = Math.max(1, Math.ceil(diffHours / 24));
  }

  const unitPlanPrice = Number(input.planPrice) || 0;
  const billingUnits = input.isMonthlyPlan ? calculateMonthlyBillingUnits(start, end) : 1;
  const planPrice = unitPlanPrice * billingUnits;
  const effectiveFreeKm = Math.max(0, Number(input.freeKm || 0) * billingUnits);
  const chauffeurRatePerDay = resolveEffectiveChauffeurRate(input.chauffeurRatePerDay);
  const chauffeurFee = input.withChauffeur ? diffDays * chauffeurRatePerDay : 0;
  const grossAmount = planPrice + chauffeurFee;
  const discountAmount = Math.max(0, Number(input.discountAmount) || 0);
  const taxableAmount = Math.max(0, grossAmount - discountAmount);

  const gstRate = typeof input.gstRatePercentage === "number" ? input.gstRatePercentage : DEFAULT_GST_RATE_PERCENTAGE;
  const gstAmount = Math.round((taxableAmount * gstRate) / 100);

  const securityDeposit = typeof input.securityDeposit === "number" ? input.securityDeposit : DEFAULT_SECURITY_DEPOSIT;

  // Rental payable + deposit
  const netPayableAmount = taxableAmount + gstAmount;
  const grandTotal = netPayableAmount + securityDeposit;

  return {
    diffHours,
    diffDays,
    billingUnits,
    unitPlanPrice,
    planPrice,
    effectiveFreeKm,
    chauffeurRatePerDay,
    chauffeurFee,
    grossAmount,
    discountAmount,
    taxableAmount,
    gstAmount,
    securityDeposit,
    netPayableAmount,
    grandTotal,
  };
}

/**
 * Formats a number to Indian Rupee standard: e.g. ₹3,999
 */
export function formatInr(amount: number | string | null | undefined): string {
  const val = typeof amount === "string" ? parseFloat(amount) : Number(amount);
  if (isNaN(val)) return "₹0";
  return `₹${val.toLocaleString("en-IN")}`;
}

