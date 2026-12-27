"use client";

import React, { useState, useMemo, useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useFocusTrap } from "@/lib/useFocusTrap";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Calendar,
  Clock,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  Sparkles,
  MapPin,
  RotateCcw,
  Tag,
  X,
  FileText,
  Info,
} from "lucide-react";
import { DEFAULT_POLICIES_CONFIG, CommercialTermsConfig } from "@/types/siteSettings";
import {
  addMonthsToIsoLocal,
  calculateBookingTariff,
  DEFAULT_GST_RATE_PERCENTAGE,
  isMonthlyRentalPlan,
  normalizeRentalMode,
  resolveEffectiveChauffeurRate,
} from "@/lib/pricing";
import PackageSelector from "@/components/fleet/PackageSelector";
import HandoverModeSelector from "@/components/fleet/HandoverModeSelector";
import TripScheduleTrigger from "@/components/fleet/TripScheduleTrigger";

export interface RentalPlanData {
  id: number;
  name: string;
  plan_type: string;
  free_km: number;
  price: number | string;
  security_deposit: number | string;
  extra_km_rate: number | string;
  duration_days: number;
}

interface CarBookingCardProps {
  car: {
    id: number;
    name: string;
    slug: string;
    brand: string;
    pricePerDay: number;
    securityDeposit?: number | null;
    primaryImage?: string;
    rentalMode?: string;
    chauffeurRatePerDay?: number | null;
    location?: {
      id: number;
      name: string;
      city: string;
      address?: string | null;
    } | null;
    rentalPlans?: RentalPlanData[];
  };
  customer: {
    id: number;
    fullName: string;
    phone: string;
    email: string | null;
  } | null;
  slug: string;
  /** Admin-configured GST rate from site settings (server page-sourced). */
  gstRatePercentage?: number;
  pickupHubs?: string[];
}

function toLocalDateTimeInputValue(d: Date): string {
  // Format reliably as YYYY-MM-DDTHH:mm in IST (+05:30)
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const pick = (t: string) => parts.find((p) => p.type === t)?.value || "";
  const hh = pick("hour") === "24" ? "00" : pick("hour");
  return `${pick("year")}-${pick("month")}-${pick("day")}T${hh}:${pick("minute")}`;
}

function resolveInitialStartDateTime(qStart?: string | null): string {
  const trimmed = qStart?.trim();
  if (trimmed) {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed)) return trimmed.slice(0, 16);
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return `${trimmed}T10:00`;
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) return toLocalDateTimeInputValue(parsed);
  }
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return toLocalDateTimeInputValue(d);
}

function resolveInitialEndDateTime(
  qEnd: string | null | undefined,
  startIsoLocal: string,
  durationDays: number,
  requestedMonths: number
): string {
  const trimmed = qEnd?.trim();
  if (trimmed) {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed)) return trimmed.slice(0, 16);
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return `${trimmed}T10:00`;
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) return toLocalDateTimeInputValue(parsed);
  }
  const addDays = requestedMonths > 0 ? requestedMonths * 30 : durationDays || 1;
  const base = new Date(startIsoLocal);
  if (!isNaN(base.getTime())) {
    base.setDate(base.getDate() + addDays);
    return toLocalDateTimeInputValue(base);
  }
  const d = new Date();
  d.setDate(d.getDate() + 1 + addDays);
  d.setHours(10, 0, 0, 0);
  return toLocalDateTimeInputValue(d);
}

export default function CarBookingCard({
  car,
  customer,
  slug,
  gstRatePercentage: gstRatePercentageProp,
  pickupHubs = [],
}: CarBookingCardProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const plans = car.rentalPlans || [];
  const requestedPlanParam = searchParams?.get("plan") || "";
  const requestedPlanIdParam = Number(searchParams?.get("planId") || 0);
  const qStartParam = searchParams?.get("startDate");
  const qEndParam = searchParams?.get("endDate");
  const qMonthsParam = Number(searchParams?.get("months") || 0);
  const qHandoverParam = searchParams?.get("handover") === "delivery" ? "delivery" : "hub";
  const qHubParam = searchParams?.get("hub") || "";
  const qAddressParam = searchParams?.get("address") || "";

  const initialPlanId = (() => {
    if (requestedPlanIdParam > 0 && plans.some((p) => p.id === requestedPlanIdParam)) {
      return requestedPlanIdParam;
    }
    if (requestedPlanParam === "monthly") {
      const monthlyMatch = plans.find((p) => isMonthlyRentalPlan(p));
      if (monthlyMatch) return monthlyMatch.id;
    }
    return plans[0]?.id || 1;
  })();
  const [selectedPlanId, setSelectedPlanId] = useState<number>(initialPlanId);

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || plans[0];

  const requestedMonths =
    Number.isFinite(qMonthsParam) && qMonthsParam > 0 ? Math.min(60, Math.floor(qMonthsParam)) : 0;

  const defaultStart = resolveInitialStartDateTime(qStartParam);
  const defaultEnd = resolveInitialEndDateTime(
    qEndParam,
    defaultStart,
    selectedPlan?.duration_days || 1,
    requestedMonths
  );

  const rentalMode = normalizeRentalMode(car.rentalMode);
  const resolvedChauffeurRate = resolveEffectiveChauffeurRate(car.chauffeurRatePerDay);

  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [withChauffeur, setWithChauffeur] = useState(rentalMode === "chauffeur");
  const [notes, setNotes] = useState("");

  // Handover Mode: Delivery vs Hub Pickup
  const [handoverMode, setHandoverMode] = useState<"hub" | "delivery">(qHandoverParam);
  const hubSelectOptions = useMemo(() => {
    if (pickupHubs.length > 0) return pickupHubs;
    const items: string[] = [];
    if (car.location?.name) {
      items.push(
        car.location.address
          ? `${car.location.name} (${car.location.address})`
          : car.location.name
      );
    }
    if (items.length === 0) items.push("Delhi NCR Hub - IGI T3 Valet Station");
    return items;
  }, [pickupHubs, car.location]);
  const [selectedHub, setSelectedHub] = useState(
    qHubParam && hubSelectOptions.includes(qHubParam) ? qHubParam : hubSelectOptions[0]
  );
  const [deliveryAddress, setDeliveryAddress] = useState(qAddressParam);

  const effectivePickupLocation = useMemo(() => {
    if (handoverMode === "delivery") {
      return deliveryAddress.trim()
        ? deliveryAddress.trim()
        : `Doorstep Delivery (${car.location?.city || "Delhi NCR"})`;
    }
    return selectedHub;
  }, [handoverMode, deliveryAddress, selectedHub, car.location?.city]);

  // Modal open/close state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  // Reset selected plan/coupon state when navigating across car slugs
  useEffect(() => {
    setSelectedPlanId(initialPlanId);
    setCouponInput("");
    setCouponError(null);
    setCouponSuccess(null);
    setAppliedCoupon(null);
    setErrorMessage(null);
    setIsConflictError(false);
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  // Key Commercial Terms (Click-to-Read Points Popup Modal — no checkbox, no PDF)
  const [commercialTerms, setCommercialTerms] = useState<CommercialTermsConfig>(
    DEFAULT_POLICIES_CONFIG.commercialTerms!
  );
  const [isCommercialModalOpen, setIsCommercialModalOpen] = useState(false);
  const scheduleModalRef = useFocusTrap<HTMLDivElement>({
    isOpen: isModalOpen && !isCommercialModalOpen,
    onClose: () => setIsModalOpen(false),
    initialFocus: "first",
  });
  const commercialModalRef = useFocusTrap<HTMLDivElement>({
    isOpen: isCommercialModalOpen,
    onClose: () => setIsCommercialModalOpen(false),
    initialFocus: "first",
  });

  useEffect(() => {
    setMounted(true);
    fetch("/api/v1/cms/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.success && json.data?.commercialTerms) {
          setCommercialTerms((prev) => ({
            ...prev,
            ...json.data.commercialTerms,
          }));
        }
      })
      .catch(() => {});
  }, []);

  // Prevent background page scrolling and enable Escape key close when modal is open
  useEffect(() => {
    if (!isModalOpen && !isCommercialModalOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isCommercialModalOpen) {
          setIsCommercialModalOpen(false);
        } else {
          setIsModalOpen(false);
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isModalOpen, isCommercialModalOpen]);

  // Promo Coupon State
  const [couponInput, setCouponInput] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponSuccess, setCouponSuccess] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
    finalTotal: number;
  } | null>(null);

  // Clear stale promo discount if rental parameters change
  useEffect(() => {
    setAppliedCoupon((prev) => (prev ? null : prev));
    setCouponSuccess(null);
  }, [selectedPlanId, startDate, endDate, withChauffeur]);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isConflictError, setIsConflictError] = useState(false);

  // Standardized Canonical Price calculations
  const effectiveWithChauffeur =
    rentalMode === "chauffeur" ? true : rentalMode === "self_drive" ? false : withChauffeur;

  const isSelectedMonthly = isMonthlyRentalPlan(selectedPlan);

  const tariff = useMemo(() => {
    return calculateBookingTariff({
      startDate,
      endDate,
      planPrice: Number(selectedPlan?.price || car.pricePerDay || 3999),
      securityDeposit: Number(selectedPlan?.security_deposit ?? (car.securityDeposit || 5000)),
      withChauffeur: effectiveWithChauffeur,
      chauffeurRatePerDay: resolvedChauffeurRate,
      discountAmount: appliedCoupon ? appliedCoupon.discountAmount : 0,
      gstRatePercentage: gstRatePercentageProp,
      isMonthlyPlan: isSelectedMonthly,
      freeKm: Number(selectedPlan?.free_km || 300),
    });
  }, [
    startDate,
    endDate,
    selectedPlan,
    car,
    effectiveWithChauffeur,
    resolvedChauffeurRate,
    appliedCoupon,
    gstRatePercentageProp,
    isSelectedMonthly,
  ]);

  const unitPlanPrice = tariff.unitPlanPrice;
  const billingMonths = isSelectedMonthly ? tariff.billingUnits : 1;
  const planPrice = tariff.planPrice;
  const depositAmount = tariff.securityDeposit;
  const extraKmRate = Number(selectedPlan?.extra_km_rate || 7);
  const freeKm = tariff.effectiveFreeKm || Number(selectedPlan?.free_km || 300);

  const handlePlanChange = (nextPlanId: number) => {
    const prevMonthly = isMonthlyRentalPlan(selectedPlan);
    const nextPlan = plans.find((p) => p.id === nextPlanId);
    const nextMonthly = isMonthlyRentalPlan(nextPlan);
    setSelectedPlanId(nextPlanId);
    if (nextMonthly && !prevMonthly) {
      const targetMonths = Math.max(1, requestedMonths || 1);
      setEndDate(addMonthsToIsoLocal(startDate, targetMonths));
    } else if (!nextMonthly && prevMonthly) {
      const parsedStart = new Date(startDate);
      if (!isNaN(parsedStart.getTime())) {
        const nextEnd = new Date(parsedStart.getTime());
        nextEnd.setDate(nextEnd.getDate() + (nextPlan?.duration_days || 1));
        const local = new Date(nextEnd.getTime() - nextEnd.getTimezoneOffset() * 60_000);
        setEndDate(local.toISOString().slice(0, 16));
      }
    }
  };

  const handleMonthsStep = (nextMonths: number) => {
    const clamped = Math.max(1, Math.min(60, Math.floor(nextMonths || 1)));
    setEndDate(addMonthsToIsoLocal(startDate, clamped));
    setIsConflictError(false);
    setErrorMessage(null);
  };

  const buildLoginHref = () => {
    const cbParams = new URLSearchParams();
    cbParams.set("planId", String(selectedPlan?.id || 1));
    cbParams.set("plan", isSelectedMonthly ? "monthly" : "daily");
    cbParams.set("startDate", startDate);
    cbParams.set("endDate", endDate);
    cbParams.set("handover", handoverMode);
    if (handoverMode === "hub" && selectedHub) {
      cbParams.set("hub", selectedHub);
    }
    if (handoverMode === "delivery" && deliveryAddress.trim()) {
      cbParams.set("address", deliveryAddress.trim());
    }
    if (isSelectedMonthly) {
      cbParams.set("months", String(billingMonths));
    }
    return `/account/login?callbackUrl=${encodeURIComponent(`/cars/${slug}?${cbParams.toString()}`)}`;
  };

  const chauffeurFee = tariff.chauffeurFee;
  const netTotalAmount = tariff.taxableAmount;
  const discountAmount = tariff.discountAmount;
  // WS7.1: authoritative payable mirrors the server grand total
  // (taxable + GST + refundable deposit). The old display subtracted the
  // discount a second time and omitted GST + deposit from the total.
  const gstAmount = tariff.gstAmount;
  const grandTotalAmount = tariff.grandTotal;
  // R-01: display rate mirrors the configured rate actually used in the
  // tariff (server page passes the settings value; missing/invalid falls
  // back exactly like the server calculation does).
  const resolvedGstRate =
    typeof gstRatePercentageProp === "number" && Number.isFinite(gstRatePercentageProp)
      ? gstRatePercentageProp
      : DEFAULT_GST_RATE_PERCENTAGE;
  const preDiscountGrandTotal =
    tariff.grossAmount + Math.round((tariff.grossAmount * resolvedGstRate) / 100) + tariff.securityDeposit;

  // Format date time helper for cards and modals
  const formatDateTimeDisplay = (isoStr: string) => {
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      return d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
    } catch {
      return isoStr;
    }
  };

  // Handle Apply Promo Code
  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) {
      setCouponError("Please enter a promo code.");
      return;
    }
    setCouponLoading(true);
    setCouponError(null);
    setCouponSuccess(null);

    try {
      const res = await fetch("/api/v1/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: couponInput.trim().toUpperCase(),
          amount: tariff.grossAmount,
          customerId: customer?.id,
          phone: customer?.phone,
          platform: "web",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setCouponError(data.error || "Invalid or expired coupon code.");
        setAppliedCoupon(null);
      } else {
        const disc = data.data?.discountAmount || 0;
        setAppliedCoupon({
          code: data.data.code,
          discountAmount: disc,
          finalTotal: data.data.netPayableAmount,
        });
        setCouponSuccess(`Coupon ${data.data.code} applied! Saved ₹${disc.toLocaleString("en-IN")}.`);
      }
    } catch {
      setCouponError("Failed to validate coupon code.");
    } finally {
      setCouponLoading(false);
    }
  };

  // Handle Remove Promo Code
  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponSuccess(null);
    setCouponError(null);
  };

  // Submit Booking
  const handleBookingSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!customer) {
      router.push(buildLoginHref());
      return;
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (!startDate || !endDate || isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
      setErrorMessage("Return date and time must be later than the pickup date and time.");
      setIsModalOpen(true);
      return;
    }

    if (handoverMode === "delivery" && !deliveryAddress.trim()) {
      setErrorMessage("Please enter your doorstep delivery address before confirming.");
      setIsModalOpen(true);
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setIsConflictError(false);

    try {
      const handoverNote =
        handoverMode === "delivery"
          ? `[RECEIVE MODE: Doorstep Delivery to ${deliveryAddress.trim()}]`
          : `[RECEIVE MODE: Hub Self-Pickup at ${selectedHub}]`;

      const res = await fetch("/api/v1/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          carId: car.id,
          rentalPlanId: selectedPlan?.id,
          locationId: car.location?.id,
          startDate: start.toISOString(),
          endDate: end.toISOString(),
          pickupLocation: effectivePickupLocation,
          dropLocation: effectivePickupLocation,
          withChauffeur: effectiveWithChauffeur,
          notes: [notes, handoverNote].filter(Boolean).join(" | "),
          couponCode: appliedCoupon ? appliedCoupon.code : undefined,
          platform: "web",
        }),
      });

      if (res.status === 409) {
        setIsConflictError(true);
        const errText = `All units of ${car.name} are already reserved for the selected dates in ${car.location?.name || "Delhi NCR Hub"}. Please choose alternative dates.`;
        setErrorMessage(errText);
        setIsModalOpen(true);
        return;
      }

      const data = await res.json();

      if (!res.ok || !data.success) {
        setErrorMessage(data.error || "Failed to confirm reservation.");
        setIsModalOpen(true);
        return;
      }

      // Redirect immediately to Payment Checkout so user selects Advance % or Full Payment
      setIsModalOpen(false);
      const booking = data.data;
      const bookingCode = booking?.booking_code || booking?.bookingCode;
      const bookingId = booking?.id;
      const paymentParams = new URLSearchParams();
      if (bookingId) {
        paymentParams.set("bookingId", String(bookingId));
        paymentParams.set("checkout", "1");
      }
      if (bookingCode) paymentParams.set("bookingCode", String(bookingCode));
      router.push(
        bookingId
          ? `/account/payments?${paymentParams.toString()}`
          : "/account/bookings?confirmed=true"
      );
    } catch (err: any) {
      setErrorMessage(err.message || "An unexpected error occurred. Please try again.");
      setIsModalOpen(true);
    } finally {
      setLoading(false);
    }
  };

  // ========================================================
  // 1. UNAUTHENTICATED VISITOR VIEW
  // ========================================================
  if (!customer) {
    return (
      <div className="p-3.5 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl bg-white border border-slate-200/90 shadow-[0_15px_45px_rgba(0,0,0,0.06)] flex flex-col gap-3.5">
        {/* Header: Starting Price & Location Hub */}
        <div className="pr-booking-rate-hero">
          <div>
            <span className="pr-booking-rate-eyebrow">Starting Package Rate</span>
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="pr-booking-rate-value">
                ₹{planPrice.toLocaleString("en-IN")}
              </span>
              <span className="pr-booking-rate-unit">
                / {isSelectedMonthly
                  ? billingMonths > 1
                    ? `${billingMonths} Months (₹${unitPlanPrice.toLocaleString("en-IN")}/mo)`
                    : "Monthly Plan"
                  : selectedPlan?.name || "300 km"}
              </span>
            </div>
          </div>

          <div className="pr-booking-hub-chip shrink-0">
            <MapPin className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
            <span>{car.location?.city || "Delhi NCR"}</span>
          </div>
        </div>

        {/* Package Selection */}
        {plans.length === 0 ? (
          <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 space-y-1">
            <div className="font-bold">Pricing Plans Unavailable</div>
            <p className="mb-0 text-slate-600">
              Rental packages for this vehicle are being updated. Contact our concierge desk for instant quotation.
            </p>
          </div>
        ) : (
          <PackageSelector
            plans={plans}
            selectedPlanId={selectedPlanId}
            onSelect={handlePlanChange}
            extraKmRate={extraKmRate}
            heading="Select KM / Monthly Package"
            monthlyCount={isSelectedMonthly ? billingMonths : 1}
          />
        )}

        {/* Monthly Duration Stepper (visible when Monthly package selected) */}
        {isSelectedMonthly && (
          <div className="p-3 rounded-2xl bg-[#fffbf0] border border-[#e6d7ad] flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-extrabold text-[#090e1a] block">
                Subscription Duration
              </span>
              <span className="text-[10.5px] text-slate-600">
                {freeKm.toLocaleString("en-IN")} km total • {billingMonths * 30} days
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5 bg-white px-2 py-1 rounded-full border border-[#dfb34a] shadow-2xs shrink-0">
              <button
                type="button"
                aria-label="Decrease months"
                disabled={billingMonths <= 1}
                onClick={() => handleMonthsStep(billingMonths - 1)}
                className="w-6 h-6 rounded-full bg-slate-100 hover:bg-[#090e1a] hover:text-[#f7d58b] text-[#090e1a] font-bold text-xs flex items-center justify-center disabled:opacity-40 cursor-pointer border-0"
              >
                −
              </button>
              <span className="text-xs font-extrabold text-[#855f13] px-1.5 tabular-nums whitespace-nowrap">
                {billingMonths} {billingMonths === 1 ? "Month" : "Months"}
              </span>
              <button
                type="button"
                aria-label="Increase months"
                disabled={billingMonths >= 60}
                onClick={() => handleMonthsStep(billingMonths + 1)}
                className="w-6 h-6 rounded-full bg-slate-100 hover:bg-[#090e1a] hover:text-[#f7d58b] text-[#090e1a] font-bold text-xs flex items-center justify-center disabled:opacity-40 cursor-pointer border-0"
              >
                +
              </button>
            </div>
          </div>
        )}

        {/* Trip Schedule & Handover Capsule (Opens Modal) */}
        <TripScheduleTrigger
          startDisplay={formatDateTimeDisplay(startDate)}
          endDisplay={formatDateTimeDisplay(endDate)}
          handoverMode={handoverMode}
          locationLabel={effectivePickupLocation}
          onOpen={() => setIsModalOpen(true)}
        />

        {/* Instant Online Reservation Dark Luxury Box */}
        <div className="p-4 rounded-2xl bg-[#0b0f19] text-white border border-[#1a2333] shadow-md space-y-1.5">
          <div className="flex items-center gap-2 text-[#c59b27] font-bold text-xs uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-[#c59b27]" />
            <span>Instant Reservation Online</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed font-normal">
            Sign in to reserve the <strong className="text-white font-semibold">{car.name}</strong> with real-time date locking. Receive vehicle via doorstep delivery or hub pickup. Refundable deposit (₹{depositAmount.toLocaleString("en-IN")}) post-trip.
          </p>
        </div>

        {/* Sign In CTA */}
        <div className="space-y-2.5 pt-1">
          <Link
            href={buildLoginHref()}
            className="modern-card-btn w-full flex items-center justify-center gap-2 text-decoration-none shadow-md"
          >
            <span>Sign In to Select Package &amp; Book</span>
            <ArrowRight className="w-4 h-4 arrow-icon" />
          </Link>
        </div>

        {/* Assurance Footer */}
        <div className="pt-2 flex items-center justify-center gap-2 text-[11px] text-slate-500 font-medium">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Atomic Vehicle Lock • Guaranteed Handover • Fair KM Tariff</span>
        </div>

        {/* Modal for Unauthenticated Visitor */}
        {isModalOpen && mounted && typeof document !== "undefined" && createPortal(
          <div
            className="fixed inset-0 z-[999999] overflow-y-auto overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-labelledby="trip-schedule-modal-title"
          >
            {/* Backdrop */}
            <div
              className="fixed inset-0 bg-black/75 backdrop-blur-xs transition-opacity"
              onClick={() => setIsModalOpen(false)}
              aria-hidden="true"
            />

            {/* Viewport centering wrapper that prevents flex overflow clipping */}
            <div className="min-h-full flex items-center justify-center p-1.5 sm:p-4 md:p-6 text-center">
              <div
                ref={!customer ? scheduleModalRef : undefined}
                className="relative w-full max-w-lg sm:max-w-xl md:max-w-2xl bg-white rounded-2xl sm:rounded-3xl shadow-[0_25px_70px_rgba(0,0,0,0.35)] border border-slate-200/90 text-left overflow-hidden flex flex-col max-h-[calc(100dvh-12px)] sm:max-h-[min(88vh,780px)] my-auto animate-in fade-in zoom-in-95 duration-150"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Sticky Header */}
                <div className="flex-shrink-0 sticky top-0 bg-[#fcfbf9] px-3.5 sm:px-6 py-3 sm:py-3.5 border-b border-[#e6d7ad]/60 flex items-center justify-between gap-2.5 sm:gap-3 z-10">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-[#fffbf0] border border-[#e5b94f]/60 text-[#936e16] flex items-center justify-center shadow-2xs shrink-0">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 id="trip-schedule-modal-title" className="pr-modal-title font-bold text-[#090e1a] !text-[15px] sm:!text-base font-heading leading-snug m-0">
                        Trip Schedule &amp; Reservation Details
                      </h3>
                      <p className="text-[11px] text-slate-500 font-normal mb-0 truncate">
                        Select dates, delivery hub, and promo code for {car.name}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    aria-label="Close modal"
                    className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-[#090e1a] hover:border-[#090e1a] hover:text-[#f7d58b] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Scrollable Body */}
                <div className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-6 py-3.5 sm:py-4 flex flex-col gap-3.5 sm:gap-4 text-xs overscroll-contain">
                  {/* 1. Trip Schedule */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                        <Clock className="w-3.5 h-3.5 text-amber-700" />
                        <span>Trip Schedule (IST)</span>
                      </div>
                      {isSelectedMonthly && (
                        <div className="inline-flex items-center gap-1 bg-[#fffbf0] px-2 py-0.5 rounded-full border border-[#dfb34a]">
                          <button
                            type="button"
                            disabled={billingMonths <= 1}
                            onClick={() => handleMonthsStep(billingMonths - 1)}
                            className="w-5 h-5 rounded-full bg-white border border-slate-200 text-[#090e1a] font-bold text-xs flex items-center justify-center disabled:opacity-40 cursor-pointer"
                          >
                            −
                          </button>
                          <span className="text-[11px] font-extrabold text-[#855f13] px-1 tabular-nums">
                            {billingMonths} {billingMonths === 1 ? "Mo" : "Mos"}
                          </span>
                          <button
                            type="button"
                            disabled={billingMonths >= 60}
                            onClick={() => handleMonthsStep(billingMonths + 1)}
                            className="w-5 h-5 rounded-full bg-white border border-slate-200 text-[#090e1a] font-bold text-xs flex items-center justify-center disabled:opacity-40 cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="min-w-0">
                        <label htmlFor="booking-pickup-datetime" className="text-[11px] text-slate-500 font-medium block mb-1">Pickup Date and Time</label>
                        <input
                          id="booking-pickup-datetime"
                          aria-label="Pickup Date and Time"
                          type="datetime-local"
                          value={startDate}
                          min={toLocalDateTimeInputValue(new Date())}
                          onChange={(e) => {
                            const val = e.target.value;
                            setStartDate(val);
                            if (isSelectedMonthly && val) {
                              setEndDate(addMonthsToIsoLocal(val, billingMonths));
                            }
                          }}
                          className="w-full min-w-0 px-3 py-2.5 rounded-xl border border-slate-300 text-slate-800 focus:outline-none focus:border-amber-600 bg-white font-medium text-xs shadow-2xs"
                          required
                        />
                      </div>
                      <div className="min-w-0">
                        <label htmlFor="booking-return-datetime" className="text-[11px] text-slate-500 font-medium block mb-1">Return Date and Time</label>
                        <input
                          id="booking-return-datetime"
                          aria-label="Return Date and Time"
                          type="datetime-local"
                          value={endDate}
                          min={startDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className="w-full min-w-0 px-3 py-2.5 rounded-xl border border-slate-300 text-slate-800 focus:outline-none focus:border-amber-600 bg-white font-medium text-xs shadow-2xs"
                          required
                        />
                      </div>
                    </div>
                  </div>

                  {/* 2. Handover Mode: Hub vs Doorstep */}
                  <div className="flex flex-col gap-3">
                    <label htmlFor="booking-pickup-address" className="font-bold text-slate-800 flex items-center gap-1.5 text-xs mb-0">
                      <MapPin className="w-3.5 h-3.5 text-amber-700" />
                      <span>Handover Mode &amp; Address</span>
                    </label>

                    <HandoverModeSelector
                      value={handoverMode}
                      onChange={setHandoverMode}
                      name="visitor-handover-mode"
                      compact
                    />

                    {handoverMode === "hub" ? (
                      <select
                        id="booking-pickup-address"
                        aria-label="Pickup and Return Address"
                        value={selectedHub}
                        onChange={(e) => setSelectedHub(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-slate-800 bg-white text-xs font-medium shadow-2xs"
                      >
                        {hubSelectOptions.map((hubLabel) => (
                          <option key={hubLabel} value={hubLabel}>
                            {hubLabel}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id="booking-pickup-address"
                        aria-label="Pickup and Return Address"
                        type="text"
                        placeholder="Enter exact doorstep address (Hotel / Residence / Office)..."
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-slate-800 bg-white text-xs font-medium shadow-2xs"
                      />
                    )}
                  </div>

                  {/* 3. Promo Code */}
                  <div className="space-y-1.5 pt-1">
                    <label htmlFor="booking-promo-code" className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                      <Tag className="w-3.5 h-3.5 text-amber-700" />
                      <span>Enter promo or coupon code</span>
                    </label>
                    <div className="flex flex-wrap sm:flex-nowrap gap-2">
                      <input
                        id="booking-promo-code"
                        aria-label="Enter promo or coupon code"
                        type="text"
                        placeholder="e.g. WELCOME10, FLAT500"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-slate-800 uppercase tracking-wider font-semibold bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => router.push(buildLoginHref())}
                        className="shrink-0 px-4 py-2 rounded-full bg-[#090e1a] text-[#f7d58b] text-[11px] font-bold hover:brightness-110 cursor-pointer border-0 whitespace-nowrap"
                      >
                        Sign In to Apply
                      </button>
                    </div>
                  </div>

                  {/* Key Commercial Terms Click-to-Read Row (Visitor Preview) */}
                  {commercialTerms.enabled !== false && (
                    <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/80 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-amber-700" />
                        <span>{(commercialTerms.linkLabel || "Key Commercial Terms").replace(/\s*\(pdf\)/gi, "").trim() || "Key Commercial Terms"}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsCommercialModalOpen(true)}
                        className="px-3 py-1 rounded-full bg-[#090e1a] text-[#f7d58b] text-[11px] font-bold hover:brightness-110 cursor-pointer border-0 inline-flex items-center gap-1"
                      >
                        <Info className="w-3 h-3" />
                        <span>Read Terms</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Sticky Footer */}
                <div className="flex-shrink-0 sticky bottom-0 bg-[#fcfbf9] px-3.5 sm:px-6 py-3 sm:py-3.5 border-t border-[#e6d7ad]/60 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2 sm:gap-3 z-10 pb-[max(12px,env(safe-area-inset-bottom))]">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="pr-modal-btn-secondary w-full sm:w-auto"
                  >
                    Close &amp; Keep Schedule
                  </button>
                  <Link
                    href={buildLoginHref()}
                    className="pr-modal-btn-primary w-full sm:flex-1"
                  >
                    <span>Sign In to Confirm Reservation</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </Link>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
    );
  }

  // ========================================================
  // 2. AUTHENTICATED CUSTOMER VIEW
  // ========================================================
  return (
    <div className="p-3.5 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl bg-white border border-slate-200/90 shadow-[0_15px_45px_rgba(0,0,0,0.06)] flex flex-col gap-3.5">
      {/* Session State Header */}
      <div className="pr-booking-rate-hero">
        <div>
          <span className="pr-booking-rate-eyebrow">Active Reservation Rate</span>
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="pr-booking-rate-value">
              ₹{planPrice.toLocaleString("en-IN")}
            </span>
            <span className="pr-booking-rate-unit">
              / {isSelectedMonthly
                ? billingMonths > 1
                  ? `${billingMonths} Months (₹${unitPlanPrice.toLocaleString("en-IN")}/mo)`
                  : "Monthly Plan"
                : selectedPlan?.name || "300 km Package"}
            </span>
          </div>
          <span className="text-[11px] text-slate-500 font-semibold block mt-1">
            {car.location?.name || "Delhi NCR Hub"}
          </span>
        </div>

        <div className="pr-booking-hub-chip shrink-0">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
          <span>{customer.fullName}</span>
        </div>
      </div>

      {/* Main Reservation Form on Card */}
      <form onSubmit={(e) => { e.preventDefault(); setIsModalOpen(true); }} className="flex flex-col gap-4">
        {/* Error Notification */}
        {errorMessage && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1 text-xs leading-relaxed font-medium">
              {errorMessage}
            </div>
          </div>
        )}

        {/* 1. CHOOSE RENTAL PACKAGE */}
        <PackageSelector
          plans={plans}
          selectedPlanId={selectedPlanId}
          onSelect={handlePlanChange}
          extraKmRate={extraKmRate}
          heading="Select KM / Monthly Package"
          monthlyCount={isSelectedMonthly ? billingMonths : 1}
        />

        {/* Monthly Duration Stepper (visible when Monthly package selected) */}
        {isSelectedMonthly && (
          <div className="p-3 rounded-2xl bg-[#fffbf0] border border-[#e6d7ad] flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-extrabold text-[#090e1a] block">
                Subscription Duration
              </span>
              <span className="text-[10.5px] text-slate-600">
                {freeKm.toLocaleString("en-IN")} km total • {billingMonths * 30} days
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5 bg-white px-2 py-1 rounded-full border border-[#dfb34a] shadow-2xs shrink-0">
              <button
                type="button"
                aria-label="Decrease months"
                disabled={billingMonths <= 1}
                onClick={() => handleMonthsStep(billingMonths - 1)}
                className="w-6 h-6 rounded-full bg-slate-100 hover:bg-[#090e1a] hover:text-[#f7d58b] text-[#090e1a] font-bold text-xs flex items-center justify-center disabled:opacity-40 cursor-pointer border-0"
              >
                −
              </button>
              <span className="text-xs font-extrabold text-[#855f13] px-1.5 tabular-nums whitespace-nowrap">
                {billingMonths} {billingMonths === 1 ? "Month" : "Months"}
              </span>
              <button
                type="button"
                aria-label="Increase months"
                disabled={billingMonths >= 60}
                onClick={() => handleMonthsStep(billingMonths + 1)}
                className="w-6 h-6 rounded-full bg-slate-100 hover:bg-[#090e1a] hover:text-[#f7d58b] text-[#090e1a] font-bold text-xs flex items-center justify-center disabled:opacity-40 cursor-pointer border-0"
              >
                +
              </button>
            </div>
          </div>
        )}

        {/* Trip Schedule & Handover Mode Trigger Capsule */}
        <TripScheduleTrigger
          startDisplay={formatDateTimeDisplay(startDate)}
          endDisplay={formatDateTimeDisplay(endDate)}
          handoverMode={handoverMode}
          locationLabel={effectivePickupLocation}
          onOpen={() => setIsModalOpen(true)}
          appliedCouponCode={appliedCoupon?.code}
          discountAmount={appliedCoupon?.discountAmount}
        />

        {/* Driving / Chauffeur Mode Section (Dynamic per car.rentalMode) */}
        {rentalMode === "self_drive" ? (
          <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
            <span className="font-bold text-slate-800">Self-Drive Rental Only</span>
            <span className="text-[11px] font-semibold text-slate-500">Customer Drives</span>
          </div>
        ) : rentalMode === "chauffeur" ? (
          <div className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-[#fffdf7] border border-[#e6d7ad] text-xs">
            <div>
              <span className="block font-bold text-[#090e1a]">Chauffeur-Driven Included</span>
              <span className="block text-[10.5px] text-slate-500">
                Uniformed, verified driver (+₹{resolvedChauffeurRate.toLocaleString("en-IN")}/day)
              </span>
            </div>
            <span className="text-xs font-bold text-[#936e16] bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 shrink-0 tabular-nums">
              +₹{chauffeurFee.toLocaleString("en-IN")}
            </span>
          </div>
        ) : (
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="chauffeurToggle"
                  checked={withChauffeur}
                  onChange={(e) => setWithChauffeur(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500 w-4 h-4 cursor-pointer"
                />
                <label htmlFor="chauffeurToggle" className="text-xs text-slate-800 font-bold cursor-pointer">
                  Add Professional Chauffeur
                  <span className="block text-[10.5px] text-slate-500 font-normal">
                    Uniformed, verified driver (+₹{resolvedChauffeurRate.toLocaleString("en-IN")}/day)
                  </span>
                </label>
              </div>
              {effectiveWithChauffeur && (
                <span className="text-xs font-bold text-[#936e16] bg-amber-50 px-2 py-0.5 rounded border border-amber-200 tabular-nums">
                  +₹{chauffeurFee.toLocaleString("en-IN")}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Live Price Breakdown Card */}
        <div className="p-4 rounded-2xl bg-[#fcfbf9] border border-[#e6d7ad]/80 space-y-2.5 text-xs shadow-2xs">
          <div className="flex items-baseline justify-between gap-3 text-slate-600">
            <span className="min-w-0">
              Selected Package ({selectedPlan?.name}
              {isSelectedMonthly && billingMonths > 1 ? ` × ${billingMonths} mos` : ""}):
            </span>
            <span className="text-[#090e1a] font-bold tabular-nums whitespace-nowrap shrink-0">
              ₹{planPrice.toLocaleString("en-IN")}
            </span>
          </div>
          {effectiveWithChauffeur && (
            <div className="flex items-baseline justify-between gap-3 text-slate-600">
              <span className="min-w-0">Chauffeur Service:</span>
              <span className="text-[#090e1a] font-bold tabular-nums whitespace-nowrap shrink-0">
                +₹{chauffeurFee.toLocaleString("en-IN")}
              </span>
            </div>
          )}
          {appliedCoupon && (
            <div className="flex items-baseline justify-between gap-3 text-emerald-700 font-bold">
              <span className="flex items-center gap-1 min-w-0">
                <Tag className="w-3 h-3 shrink-0" />
                <span>Promo Discount ({appliedCoupon.code}):</span>
              </span>
              <span className="tabular-nums whitespace-nowrap shrink-0">
                -₹{appliedCoupon.discountAmount.toLocaleString("en-IN")}
              </span>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-3 text-slate-600">
            <span className="min-w-0">Free Kilometers Included:</span>
            <span className="text-emerald-700 font-bold tabular-nums whitespace-nowrap shrink-0">
              {freeKm.toLocaleString("en-IN")} KM
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 text-slate-600">
            <span className="min-w-0">GST ({resolvedGstRate}% on taxable amount):</span>
            <span className="text-[#090e1a] font-bold tabular-nums whitespace-nowrap shrink-0">
              +₹{gstAmount.toLocaleString("en-IN")}
            </span>
          </div>
          <div className="flex items-start justify-between gap-3 text-slate-600 pt-0.5">
            <div className="min-w-0">
              <span className="block font-medium text-slate-700">Refundable Security Deposit</span>
              <span className="block text-[10.5px] text-slate-500">Refunded post-trip inspection</span>
            </div>
            <span className="text-[#090e1a] font-semibold tabular-nums whitespace-nowrap shrink-0">
              ₹{depositAmount.toLocaleString("en-IN")}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 text-[#090e1a] font-bold pt-3 mt-0.5 border-t border-[#e6d7ad]/80 text-sm">
            <span>Total Payable Amount</span>
            <div className="text-right shrink-0 whitespace-nowrap">
              {appliedCoupon && (
                <span className="text-xs text-slate-600 line-through mr-2 font-medium tabular-nums">
                  ₹{preDiscountGrandTotal.toLocaleString("en-IN")}
                </span>
              )}
              <span className="text-[#936e16] text-base sm:text-lg font-extrabold tabular-nums">
                ₹{grandTotalAmount.toLocaleString("en-IN")}
              </span>
            </div>
          </div>
        </div>

        {/* Submit Booking CTA / Conflicted State */}
        {isConflictError ? (
          <div className="space-y-3 pt-1">
            <div
              role="status"
              className="w-full py-3 px-4 rounded-2xl bg-amber-50/90 text-amber-950 font-semibold text-xs sm:text-sm border border-amber-300/80 flex items-center justify-center gap-2 text-center"
            >
              <AlertTriangle className="w-4 h-4 text-[#c59b27] shrink-0" />
              <span>All Units Booked for Selected Dates</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(true);
                  setIsConflictError(false);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#090e1a] hover:bg-slate-800 text-[#f7d58b] font-semibold text-xs transition-all cursor-pointer whitespace-nowrap shadow-xs"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Choose Alternative Dates</span>
              </button>
              <Link
                href={`/cars?location=${encodeURIComponent(car.location?.city || "Delhi NCR")}`}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-white border border-slate-300 hover:border-[#c59b27] text-slate-700 hover:text-[#936e16] font-semibold text-xs transition-all text-decoration-none whitespace-nowrap shadow-2xs"
              >
                <span>Explore Other Cars in {car.location?.city || "Hub"}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </Link>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            disabled={loading}
            className="modern-card-btn w-full flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-md"
          >
            {loading ? (
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Securing Vehicle Reservation...</span>
              </div>
            ) : (
              <>
                <span>Confirm &amp; Book Ride</span>
                <ArrowRight className="w-4 h-4 arrow-icon" />
              </>
            )}
          </button>
        )}
      </form>

      {/* Assurance Footer */}
      <div className="pt-1 flex items-center justify-center gap-2 text-[11px] text-slate-500">
        <ShieldCheck className="w-4 h-4 text-emerald-600" />
        <span>Atomic Vehicle Lock • Guaranteed Handover • Fair KM Tariff</span>
      </div>

      {/* ========================================================
          TRIP SCHEDULE, PROMO CODE & DELIVERY CUSTOMIZATION MODAL
         ======================================================== */}
      {isModalOpen && mounted && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[999999] overflow-y-auto overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-labelledby="trip-schedule-modal-title"
        >
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs transition-opacity"
            onClick={() => setIsModalOpen(false)}
            aria-hidden="true"
          />

          {/* Viewport centering wrapper that prevents flex overflow clipping */}
          <div className="min-h-full flex items-center justify-center p-1.5 sm:p-4 md:p-6 text-center">
            <div
              ref={customer ? scheduleModalRef : undefined}
              className="relative w-full max-w-lg sm:max-w-xl md:max-w-2xl bg-white rounded-2xl sm:rounded-3xl shadow-[0_25px_70px_rgba(0,0,0,0.35)] border border-slate-200/90 text-left overflow-hidden flex flex-col max-h-[calc(100dvh-12px)] sm:max-h-[min(88vh,780px)] my-auto animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Sticky Header */}
              <div className="flex-shrink-0 sticky top-0 bg-[#fcfbf9] px-3.5 sm:px-6 py-3 sm:py-3.5 border-b border-[#e6d7ad]/60 flex items-center justify-between gap-2.5 sm:gap-3 z-10">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[#fffbf0] border border-[#e5b94f]/60 text-[#936e16] flex items-center justify-center shadow-2xs shrink-0">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 id="trip-schedule-modal-title" className="pr-modal-title font-bold text-[#090e1a] !text-[15px] sm:!text-base font-heading leading-snug m-0">
                      Trip Schedule &amp; Reservation Details
                    </h3>
                    <p className="text-[11px] text-slate-500 font-normal mb-0 truncate">
                      Select dates, delivery hub, and promo code for {car.name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Close modal"
                  className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-[#090e1a] hover:border-[#090e1a] hover:text-[#f7d58b] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-6 py-3.5 sm:py-4 flex flex-col gap-3.5 sm:gap-4 text-xs overscroll-contain">
                {/* Conflict / Error Alert */}
                {errorMessage && (
                  <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <div className="flex-1 text-xs leading-relaxed font-medium">
                      {errorMessage}
                    </div>
                  </div>
                )}

                {/* Selected Package Summary Pill */}
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Active Selection</span>
                    <p className="font-bold text-slate-900 text-xs sm:text-sm mb-0">
                      {car.name} • {selectedPlan?.name}
                      {isSelectedMonthly && billingMonths > 1 ? ` (${billingMonths} Months)` : ""}
                    </p>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <span className="text-sm font-black text-amber-800">₹{planPrice.toLocaleString("en-IN")}</span>
                    <span className="block text-[10.5px] text-emerald-700 font-bold">{freeKm.toLocaleString("en-IN")} KM Included</span>
                  </div>
                </div>

                {/* 1. Trip Schedule Date & Time Pickers */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                      <Clock className="w-3.5 h-3.5 text-amber-700" />
                      <span>Trip Schedule (IST)</span>
                    </div>
                    {isSelectedMonthly && (
                      <div className="inline-flex items-center gap-1 bg-[#fffbf0] px-2 py-0.5 rounded-full border border-[#dfb34a]">
                        <button
                          type="button"
                          disabled={billingMonths <= 1}
                          onClick={() => handleMonthsStep(billingMonths - 1)}
                          className="w-5 h-5 rounded-full bg-white border border-slate-200 text-[#090e1a] font-bold text-xs flex items-center justify-center disabled:opacity-40 cursor-pointer"
                        >
                          −
                        </button>
                        <span className="text-[11px] font-extrabold text-[#855f13] px-1 tabular-nums">
                          {billingMonths} {billingMonths === 1 ? "Month" : "Months"}
                        </span>
                        <button
                          type="button"
                          disabled={billingMonths >= 60}
                          onClick={() => handleMonthsStep(billingMonths + 1)}
                          className="w-5 h-5 rounded-full bg-white border border-slate-200 text-[#090e1a] font-bold text-xs flex items-center justify-center disabled:opacity-40 cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="min-w-0">
                      <label htmlFor="booking-pickup-datetime" className="text-[11px] text-slate-500 font-medium block mb-1">Pickup Date and Time</label>
                      <input
                        id="booking-pickup-datetime"
                        aria-label="Pickup Date and Time"
                        type="datetime-local"
                        value={startDate}
                        min={toLocalDateTimeInputValue(new Date())}
                        onChange={(e) => {
                          const val = e.target.value;
                          setStartDate(val);
                          if (isSelectedMonthly && val) {
                            setEndDate(addMonthsToIsoLocal(val, billingMonths));
                          }
                          setIsConflictError(false);
                          setErrorMessage(null);
                        }}
                        className="w-full min-w-0 px-3 py-2.5 rounded-xl border border-slate-300 text-slate-800 focus:outline-none focus:border-amber-600 bg-white font-medium text-xs shadow-2xs"
                        required
                      />
                    </div>
                    <div className="min-w-0">
                      <label htmlFor="booking-return-datetime" className="text-[11px] text-slate-500 font-medium block mb-1">Return Date and Time</label>
                      <input
                        id="booking-return-datetime"
                        aria-label="Return Date and Time"
                        type="datetime-local"
                        value={endDate}
                        min={startDate}
                        onChange={(e) => {
                          setEndDate(e.target.value);
                          setIsConflictError(false);
                          setErrorMessage(null);
                        }}
                        className="w-full min-w-0 px-3 py-2.5 rounded-xl border border-slate-300 text-slate-800 focus:outline-none focus:border-amber-600 bg-white font-medium text-xs shadow-2xs"
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Handover Mode: Hub Pickup vs Doorstep Delivery */}
                <div className="flex flex-col gap-3">
                  <label htmlFor="booking-pickup-address" className="font-bold text-slate-800 flex items-center gap-1.5 text-xs mb-0">
                    <MapPin className="w-3.5 h-3.5 text-amber-700" />
                    <span>Handover Mode &amp; Address</span>
                  </label>

                  <HandoverModeSelector
                    value={handoverMode}
                    onChange={setHandoverMode}
                    name="customer-handover-mode"
                    compact
                  />

                  {handoverMode === "hub" ? (
                    <div>
                      <label htmlFor="booking-pickup-address" className="text-[11px] text-slate-500 font-medium block mb-1">
                        Select Station
                      </label>
                      <select
                        id="booking-pickup-address"
                        aria-label="Pickup and Return Address"
                        value={selectedHub}
                        onChange={(e) => setSelectedHub(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-slate-800 focus:outline-none focus:border-amber-600 bg-white text-xs font-medium shadow-2xs"
                      >
                        {hubSelectOptions.map((hubLabel) => (
                          <option key={hubLabel} value={hubLabel}>
                            {hubLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="booking-pickup-address" className="text-[11px] text-slate-700 font-bold block mb-1">
                        Enter Doorstep Delivery Address *
                      </label>
                      <input
                        id="booking-pickup-address"
                        aria-label="Pickup and Return Address"
                        type="text"
                        placeholder="e.g. Hotel Pullman Aerocity / Tower B, DLF Phase 5, Gurugram"
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-slate-800 focus:outline-none focus:border-amber-600 bg-white text-xs font-medium shadow-2xs"
                      />
                      <p className="text-[10.5px] text-emerald-700 font-medium mt-1">
                        ✓ Our fleet executive will deliver your sanitized vehicle directly to this address.
                      </p>
                    </div>
                  )}
                </div>

                {/* 3. Promo / Coupon Code Section */}
                <div className="space-y-1.5 pt-1">
                  <label htmlFor="booking-promo-code" className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                    <Tag className="w-3.5 h-3.5 text-amber-700" />
                    <span>Enter promo or coupon code</span>
                  </label>
                  {appliedCoupon ? (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-emerald-200 text-emerald-800 flex items-center justify-center font-bold text-xs">
                          ✓
                        </div>
                        <div>
                          <span className="font-bold text-emerald-950 text-xs">
                            {appliedCoupon.code} Applied
                          </span>
                          <span className="block text-[11px] text-emerald-700 font-medium">
                            Saved ₹{appliedCoupon.discountAmount.toLocaleString("en-IN")} on this booking
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleRemoveCoupon}
                        className="text-[11px] font-bold text-red-600 hover:text-red-800 underline cursor-pointer"
                      >
                        Remove Code
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap sm:flex-nowrap gap-2">
                      <input
                        id="booking-promo-code"
                        aria-label="Enter promo or coupon code"
                        type="text"
                        placeholder="e.g. WELCOME10, FLAT500"
                        value={couponInput}
                        onChange={(e) => {
                          setCouponInput(e.target.value.toUpperCase());
                          setCouponError(null);
                        }}
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-slate-800 uppercase tracking-wider font-semibold focus:outline-none focus:border-amber-600 bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        disabled={couponLoading || !couponInput.trim()}
                        className="shrink-0 px-5 py-2.5 rounded-full bg-[#090e1a] hover:bg-slate-800 text-[#f7d58b] font-bold text-xs transition-colors disabled:opacity-50 cursor-pointer shadow-xs whitespace-nowrap"
                      >
                        {couponLoading ? "Checking..." : "Apply Code"}
                      </button>
                    </div>
                  )}
                  {couponError && (
                    <p className="text-[11px] text-red-600 font-medium">{couponError}</p>
                  )}
                  {couponSuccess && !appliedCoupon && (
                    <p className="text-[11px] text-emerald-600 font-medium">{couponSuccess}</p>
                  )}
                </div>

                {/* 4. Special Trip Notes (Optional) */}
                <div className="space-y-1">
                  <label className="font-bold text-slate-800 text-xs">
                    Special Trip Notes / Flight No. <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Flight 6E-205 arriving at 10:15 AM, need booster child seat"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-800 focus:outline-none focus:border-amber-600 bg-white text-xs"
                  />
                </div>

                {/* Itemized Price Breakdown Inside Modal */}
                <div className="p-3.5 rounded-2xl bg-[#fcfbf9] border border-[#e6d7ad]/80 space-y-2 text-xs shadow-2xs">
                  <div className="flex items-baseline justify-between gap-3 text-slate-600">
                    <span className="min-w-0">Selected Package Rate:</span>
                    <span className="text-[#090e1a] font-bold tabular-nums whitespace-nowrap shrink-0">
                      ₹{planPrice.toLocaleString("en-IN")}
                    </span>
                  </div>
                  {effectiveWithChauffeur && (
                    <div className="flex items-baseline justify-between gap-3 text-slate-600">
                      <span className="min-w-0">Chauffeur Service:</span>
                      <span className="text-[#090e1a] font-bold tabular-nums whitespace-nowrap shrink-0">
                        +₹{chauffeurFee.toLocaleString("en-IN")}
                      </span>
                    </div>
                  )}
                  {appliedCoupon && (
                    <div className="flex items-baseline justify-between gap-3 text-emerald-700 font-bold">
                      <span className="min-w-0">Promo Discount ({appliedCoupon.code}):</span>
                      <span className="tabular-nums whitespace-nowrap shrink-0">
                        -₹{appliedCoupon.discountAmount.toLocaleString("en-IN")}
                      </span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between gap-3 text-slate-600">
                    <span className="min-w-0">GST ({resolvedGstRate}% on taxable amount):</span>
                    <span className="text-[#090e1a] font-bold tabular-nums whitespace-nowrap shrink-0">
                      +₹{gstAmount.toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-3 text-slate-600">
                    <div className="min-w-0">
                      <span className="block font-medium text-slate-700">Refundable Security Deposit</span>
                      <span className="block text-[10.5px] text-slate-500">Refunded post-trip inspection</span>
                    </div>
                    <span className="text-[#090e1a] font-semibold tabular-nums whitespace-nowrap shrink-0">
                      ₹{depositAmount.toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 text-[#090e1a] font-bold pt-2.5 border-t border-[#e6d7ad]/80 text-xs sm:text-sm">
                    <span>Total Payable Amount</span>
                    <span className="text-[#936e16] font-extrabold text-sm sm:text-base tabular-nums whitespace-nowrap shrink-0">
                      ₹{grandTotalAmount.toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>

                {/* Key Commercial Terms Click-to-Read Row */}
                {commercialTerms.enabled !== false && (
                  <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-300/80 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                      <FileText className="w-4 h-4 text-[#c59b27] shrink-0" />
                      <span>{(commercialTerms.linkLabel || "Key Commercial Terms").replace(/\s*\(pdf\)/gi, "").trim() || "Key Commercial Terms"}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsCommercialModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#090e1a] text-[#f7d58b] text-[11px] font-bold border-0 cursor-pointer hover:brightness-110"
                    >
                      <Info className="w-3.5 h-3.5" />
                      <span>Read Terms</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Sticky Footer CTA */}
              <div className="flex-shrink-0 sticky bottom-0 bg-[#fcfbf9] px-3.5 sm:px-6 py-3 sm:py-3.5 border-t border-[#e6d7ad]/60 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2 sm:gap-3 z-10 pb-[max(12px,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="pr-modal-btn-secondary w-full sm:w-auto"
                >
                  Close &amp; Keep Schedule
                </button>
                <button
                  type="button"
                  onClick={() => handleBookingSubmit()}
                  disabled={loading}
                  className="pr-modal-btn-primary w-full sm:flex-1 disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-[#090e1a] border-t-transparent rounded-full animate-spin" />
                      <span>Securing Vehicle...</span>
                    </>
                  ) : (
                    <>
                      <span>Confirm &amp; Proceed to Payment</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Key Commercial Points Reader Overlay Modal (Click-Only) */}
      {isCommercialModalOpen && mounted && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[1000000] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-xs"
          onClick={() => setIsCommercialModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            ref={commercialModalRef}
            className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-6 py-3.5 bg-[#fcfbf9] border-b border-amber-200/70 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck className="w-5 h-5 text-[#c59b27] shrink-0" />
                <div className="min-w-0">
                  <h4 className="font-bold text-sm sm:text-base text-slate-900 mb-0 truncate">
                    {(commercialTerms.linkLabel || "Key Commercial Terms").replace(/\s*\(pdf\)/gi, "").trim() || "Key Commercial Terms"}
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    Important commercial terms &amp; rental guidelines
                  </span>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close commercial terms"
                onClick={() => setIsCommercialModalOpen(false)}
                className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-200/80">
                <h6 className="font-bold text-slate-900 text-sm mb-2.5">
                  {commercialTerms.hoverTitle || "Key Commercial Points"}
                </h6>
                <ul className="space-y-2.5 text-xs text-slate-700 ps-4 mb-0">
                  {(commercialTerms.points || []).map((pt, i) => (
                    <li key={i} className="leading-relaxed">{pt}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="px-4 sm:px-6 py-3 bg-slate-50 border-t flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCommercialModalOpen(false)}
                className="pr-modal-btn-primary"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
