"use client";

import React, { useState, useMemo, useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Calendar,
  Clock,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  Sparkles,
  MapPin,
  Check,
  RotateCcw,
  Tag,
  X,
  Truck,
  Building2,
} from "lucide-react";
import { calculateBookingTariff } from "@/lib/pricing";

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
}

export default function CarBookingCard({ car, customer, slug }: CarBookingCardProps) {
  const router = useRouter();

  // Safely read searchParams for server rendering / test environments
  let searchParams: any = null;
  try {
    searchParams = useSearchParams();
  } catch {}

  const plans = car.rentalPlans || [];
  const [selectedPlanId, setSelectedPlanId] = useState<number>(plans[0]?.id || 1);

  const selectedPlan = useMemo(() => {
    return plans.find((p) => p.id === selectedPlanId) || plans[0];
  }, [plans, selectedPlanId]);

  // Read dates from query params if available, else default to tomorrow 10:00 AM
  const defaultStart = useMemo(() => {
    const qStart = searchParams?.get?.("startDate");
    if (qStart) {
      try {
        const d = new Date(qStart);
        if (!isNaN(d.getTime())) return d.toISOString().slice(0, 16);
      } catch {}
    }
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(10, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  }, [searchParams]);

  const defaultEnd = useMemo(() => {
    const qEnd = searchParams?.get?.("endDate");
    if (qEnd) {
      try {
        const d = new Date(qEnd);
        if (!isNaN(d.getTime())) return d.toISOString().slice(0, 16);
      } catch {}
    }
    const d = new Date();
    const addDays = selectedPlan?.duration_days || 1;
    d.setDate(d.getDate() + 1 + addDays);
    d.setHours(10, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  }, [selectedPlan, searchParams]);

  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [withChauffeur, setWithChauffeur] = useState(false);
  const [notes, setNotes] = useState("");

  // Handover Mode: Delivery vs Hub Pickup
  const [handoverMode, setHandoverMode] = useState<"hub" | "delivery">("hub");
  const [selectedHub, setSelectedHub] = useState(car.location?.name || "Delhi NCR Hub - IGI T3 Valet Station");
  const [deliveryAddress, setDeliveryAddress] = useState("");

  const effectivePickupLocation = useMemo(() => {
    if (handoverMode === "delivery") {
      return deliveryAddress.trim()
        ? `Doorstep Delivery: ${deliveryAddress.trim()}`
        : `Doorstep Delivery (${car.location?.city || "Delhi NCR"})`;
    }
    return `${selectedHub} (Hub Self-Pickup)`;
  }, [handoverMode, deliveryAddress, selectedHub, car.location?.city]);

  // Modal open/close state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Prevent background page scrolling and enable Escape key close when modal is open
  useEffect(() => {
    if (!isModalOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsModalOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isModalOpen]);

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

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isConflictError, setIsConflictError] = useState(false);

  // Standardized Canonical Price calculations
  const tariff = useMemo(() => {
    return calculateBookingTariff({
      startDate,
      endDate,
      planPrice: Number(selectedPlan?.price || car.pricePerDay || 3999),
      securityDeposit: Number(selectedPlan?.security_deposit ?? (car.securityDeposit || 5000)),
      withChauffeur,
      discountAmount: appliedCoupon ? appliedCoupon.discountAmount : 0,
    });
  }, [startDate, endDate, selectedPlan, car, withChauffeur, appliedCoupon]);

  const planPrice = tariff.planPrice;
  const depositAmount = tariff.securityDeposit;
  const extraKmRate = Number(selectedPlan?.extra_km_rate || 7);
  const freeKm = Number(selectedPlan?.free_km || 300);

  const chauffeurFee = tariff.chauffeurFee;
  const netTotalAmount = tariff.taxableAmount;
  const discountAmount = tariff.discountAmount;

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
      const callback = `/cars/${slug}?planId=${selectedPlan?.id || 1}&startDate=${startDate}&endDate=${endDate}`;
      router.push(`/account/login?callbackUrl=${encodeURIComponent(callback)}`);
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setIsConflictError(false);

    try {
      const start = new Date(startDate);
      const end = new Date(endDate);

      const handoverNote =
        handoverMode === "delivery"
          ? `[RECEIVE MODE: Doorstep Delivery to ${deliveryAddress.trim() || car.location?.city || "Customer Address"}]`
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
          withChauffeur,
          notes: [notes, handoverNote].filter(Boolean).join(" | "),
          couponCode: appliedCoupon ? appliedCoupon.code : undefined,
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

      // Close modal and redirect to customer account reservations page
      setIsModalOpen(false);
      router.push(`/account/bookings?newBooking=${data.data?.bookingCode || ""}`);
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
      <div className="p-4 sm:p-6 md:p-8 rounded-3xl bg-white border border-slate-200/90 shadow-[0_15px_45px_rgba(0,0,0,0.06)] space-y-5">
        {/* Header: Starting Price & Location Hub */}
        <div className="pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
              Starting Package Rate
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-black text-[#090e1a] tracking-tight">
                ₹{planPrice.toLocaleString("en-IN")}
              </span>
              <span className="text-xs text-slate-500 font-semibold">
                / {selectedPlan?.name || "300 km"}
              </span>
            </div>
          </div>

          <div className="text-right shrink-0">
            <span className="text-[10px] text-slate-600 block uppercase font-bold">Inventory Hub</span>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-800 mt-1 bg-slate-50 px-2.5 py-1 rounded-full border border-slate-200">
              <MapPin className="w-3.5 h-3.5 text-amber-600" />
              <span>{car.location?.city || "Delhi NCR"}</span>
            </span>
          </div>
        </div>

        {/* KM Package Selector */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Select KM Package
            </span>
            <span className="text-[11px] text-amber-800 font-bold bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200/80">
              Extra KM: ₹{extraKmRate}/km
            </span>
          </div>

          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-2.5" role="group" aria-label="Available KM Rental Packages">
            {plans.map((p) => {
              const isSelected = selectedPlanId === p.id;
              return (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => setSelectedPlanId(p.id)}
                  aria-pressed={isSelected}
                  aria-label={`${p.name}: ₹${Number(p.price).toLocaleString("en-IN")}, ${p.free_km} km included`}
                  className={`w-full p-3 rounded-2xl text-left cursor-pointer transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c59b27] ${
                    isSelected
                      ? "bg-[#fdfaf2] border-2 border-[#c59b27] shadow-sm shadow-amber-500/10"
                      : "bg-slate-50/80 border-slate-200/90 hover:border-amber-300 hover:bg-white"
                  }`}
                >
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-xs font-bold text-[#090e1a]">{p.name}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-amber-600 font-bold" />}
                  </div>
                  <span className="text-sm font-extrabold text-amber-800 block">
                    ₹{Number(p.price).toLocaleString("en-IN")}
                  </span>
                  <span className="block text-[10.5px] text-slate-500 font-medium mt-0.5">
                    {p.free_km} km included
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Trip Schedule & Handover Capsule (Opens Modal) */}
        <div
          onClick={() => setIsModalOpen(true)}
          className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 hover:border-amber-300 hover:bg-amber-50 transition-all cursor-pointer group space-y-1.5 shadow-2xs"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setIsModalOpen(true);
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-amber-700" />
              <span>Trip Schedule &amp; Handover Mode</span>
            </span>
            <span className="text-[11px] font-bold text-amber-900 group-hover:underline flex items-center gap-0.5">
              <span>Change / Mode</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-800 gap-1 pt-0.5">
            <span className="font-bold text-slate-900">
              {formatDateTimeDisplay(startDate)} → {formatDateTimeDisplay(endDate)}
            </span>
            <span className="text-[11px] font-semibold text-slate-700">
              {handoverMode === "delivery" ? (
                <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  🚚 Doorstep Delivery
                </span>
              ) : (
                <span className="text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                  🏢 Hub Self-Pickup
                </span>
              )}
            </span>
          </div>

          <div className="text-[11px] text-slate-500 font-medium truncate pt-0.5">
            📍 {effectivePickupLocation}
          </div>
        </div>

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
            href={`/account/login?callbackUrl=${encodeURIComponent(`/cars/${slug}?planId=${selectedPlan?.id || 1}&startDate=${startDate}&endDate=${endDate}`)}`}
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
            <div className="min-h-full flex items-center justify-center p-2.5 sm:p-4 md:p-6 text-center">
              <div
                className="relative w-full max-w-lg sm:max-w-xl md:max-w-2xl bg-white rounded-2xl sm:rounded-3xl shadow-[0_25px_70px_rgba(0,0,0,0.35)] border border-slate-200/90 text-left overflow-hidden flex flex-col max-h-[calc(100dvh-20px)] sm:max-h-[min(88vh,780px)] my-auto animate-in fade-in zoom-in-95 duration-150"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Sticky Header */}
                <div className="flex-shrink-0 sticky top-0 bg-[#fcfbf9] px-4 sm:px-6 py-3 sm:py-3.5 border-b border-slate-100 flex items-center justify-between z-10">
                  <div className="flex items-center gap-2.5 sm:gap-3">
                    <div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center shadow-2xs shrink-0">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 id="trip-schedule-modal-title" className="font-bold text-slate-900 text-sm sm:text-base font-heading">
                        Trip Schedule &amp; Reservation Details
                      </h3>
                      <p className="text-[11px] text-slate-500 font-light mb-0">
                        Select dates, delivery hub, and apply promo discounts for {car.name}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    aria-label="Close modal"
                    className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Scrollable Body */}
                <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-3.5 sm:py-4 space-y-3.5 sm:space-y-4 text-xs overscroll-contain">
                  {/* 1. Trip Schedule */}
                  <div className="space-y-2">
                    <label htmlFor="booking-pickup-datetime" className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                      <Clock className="w-3.5 h-3.5 text-amber-700" />
                      <span>Pickup Date and Time</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="booking-pickup-datetime" className="text-[11px] text-slate-500 font-medium block mb-1">Pickup Date and Time</label>
                        <input
                          id="booking-pickup-datetime"
                          aria-label="Pickup Date and Time"
                          type="datetime-local"
                          value={startDate}
                          min={new Date().toISOString().slice(0, 16)}
                          onChange={(e) => setStartDate(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-slate-800 bg-white font-medium text-xs shadow-2xs"
                          required
                        />
                      </div>
                      <div>
                        <label htmlFor="booking-return-datetime" className="text-[11px] text-slate-500 font-medium block mb-1">Return Date and Time</label>
                        <input
                          id="booking-return-datetime"
                          aria-label="Return Date and Time"
                          type="datetime-local"
                          value={endDate}
                          min={startDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-slate-800 bg-white font-medium text-xs shadow-2xs"
                          required
                        />
                      </div>
                    </div>
                  </div>

                  {/* 2. Handover Mode: Hub vs Doorstep */}
                  <div className="space-y-2">
                    <label htmlFor="booking-pickup-address" className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                      <MapPin className="w-3.5 h-3.5 text-amber-700" />
                      <span>Pickup and Return Address</span>
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setHandoverMode("hub")}
                        className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                          handoverMode === "hub"
                            ? "border-amber-500 bg-amber-50/70 shadow-2xs font-bold"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="text-xs text-slate-900">🏢 Hub Self-Pickup</span>
                          <span className="text-[9.5px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">FREE</span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-normal mb-0">At airport or city hub</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setHandoverMode("delivery")}
                        className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                          handoverMode === "delivery"
                            ? "border-amber-500 bg-amber-50/70 shadow-2xs font-bold"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="text-xs text-slate-900">🚚 Doorstep Delivery</span>
                          <span className="text-[9.5px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">VIP</span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-normal mb-0">Delivered to your address</p>
                      </button>
                    </div>

                    {handoverMode === "hub" ? (
                      <select
                        id="booking-pickup-address"
                        aria-label="Pickup and Return Address"
                        value={selectedHub}
                        onChange={(e) => setSelectedHub(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-slate-800 bg-white text-xs font-medium shadow-2xs"
                      >
                        <option value={car.location?.name || "Delhi NCR Hub - IGI T3 Valet"}>
                          {car.location?.name || "Delhi NCR Hub"} (Terminal 3 VIP Valet Desk)
                        </option>
                        <option value={`${car.location?.city || "Delhi NCR"} Central Executive Station`}>
                          {car.location?.city || "Delhi NCR"} Central Executive Station
                        </option>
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
                    <input
                      id="booking-promo-code"
                      aria-label="Enter promo or coupon code"
                      type="text"
                      placeholder="e.g. FIRST15, WEEKEND20"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-800 uppercase tracking-wider font-semibold bg-white text-xs"
                    />
                  </div>
                </div>

                {/* Sticky Footer */}
                <div className="flex-shrink-0 sticky bottom-0 bg-white px-4 sm:px-6 py-3 sm:py-3.5 border-t border-slate-100 flex items-center justify-between gap-2.5 sm:gap-3 z-10 pb-[max(12px,env(safe-area-inset-bottom))]">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 text-xs font-semibold transition-all cursor-pointer"
                  >
                    Close &amp; Keep Schedule
                  </button>
                  <Link
                    href={`/account/login?callbackUrl=${encodeURIComponent(`/cars/${slug}?planId=${selectedPlan?.id || 1}&startDate=${startDate}&endDate=${endDate}`)}`}
                    className="flex-1 py-2.5 px-6 rounded-xl bg-gradient-to-r from-[#c59b27] via-[#d4a838] to-[#b88d22] text-[#0b0f19] font-bold text-xs text-center shadow-xs text-decoration-none hover:brightness-105"
                  >
                    Sign In to Confirm Reservation →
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
    <div className="p-4 sm:p-6 md:p-8 rounded-3xl bg-white border border-slate-200/80 shadow-xl space-y-6">
      {/* Session State Header */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-100">
        <div>
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#936e16] block">
            Active Reservation Rate
          </span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-2xl font-black text-[#0b0f19]">
              ₹{planPrice.toLocaleString("en-IN")}
            </span>
            <span className="text-xs text-slate-500 font-medium">
              / {selectedPlan?.name || "300 km Package"}
            </span>
          </div>
          <span className="text-[10px] text-slate-600 block uppercase font-bold">Inventory Hub: {car.location?.name || "Delhi NCR Hub"}</span>
        </div>

        <div className="text-right">
          <span className="text-[10px] font-bold text-slate-600 uppercase">Customer Session</span>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            {customer.fullName.toLowerCase()}
          </span>
        </div>
      </div>

      {/* Main Reservation Form on Card */}
      <form onSubmit={(e) => { e.preventDefault(); setIsModalOpen(true); }} className="space-y-4">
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
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-800 uppercase tracking-wide">
              1. Choose Rental Package
            </label>
            <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
              Extra KM: ₹{extraKmRate}/km
            </span>
          </div>

          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-2.5" role="group" aria-label="Rental Package Options">
            {plans.map((p) => {
              const isSelected = p.id === selectedPlanId;
              return (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => setSelectedPlanId(p.id)}
                  aria-pressed={isSelected}
                  aria-label={`${p.name}: ₹${Number(p.price).toLocaleString("en-IN")}, ${p.free_km} km included`}
                  className={`p-3 rounded-2xl border text-left transition-all relative cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c59b27] ${
                    isSelected
                      ? "border-amber-500 bg-amber-50/50 shadow-xs"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 text-amber-700 absolute top-2.5 right-2.5" />
                  )}
                  <span className="block text-xs font-bold text-slate-900 leading-tight">
                    {p.name}
                  </span>
                  <span className="block text-sm font-black text-slate-900 mt-1">
                    ₹{Number(p.price).toLocaleString("en-IN")}
                  </span>
                  <span className="block text-[10.5px] text-slate-500 mt-0.5">
                    {p.free_km} km included
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Trip Schedule & Handover Mode Trigger Capsule */}
        <div
          onClick={() => setIsModalOpen(true)}
          className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 hover:border-amber-300 hover:bg-amber-50 transition-all cursor-pointer group space-y-1.5 shadow-2xs"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setIsModalOpen(true);
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-amber-700" />
              <span>Trip Schedule &amp; Handover Mode</span>
            </span>
            <span className="text-[11px] font-bold text-amber-900 group-hover:underline flex items-center gap-0.5">
              <span>Change / Mode</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-800 gap-1 pt-0.5">
            <span className="font-bold text-slate-900">
              {formatDateTimeDisplay(startDate)} → {formatDateTimeDisplay(endDate)}
            </span>
            <span className="text-[11px] font-semibold text-slate-700">
              {handoverMode === "delivery" ? (
                <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  🚚 Doorstep Delivery
                </span>
              ) : (
                <span className="text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                  🏢 Hub Self-Pickup
                </span>
              )}
            </span>
          </div>

          <div className="text-[11px] text-slate-500 font-medium truncate pt-0.5">
            📍 {effectivePickupLocation}
          </div>

          {appliedCoupon && (
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10.5px] font-bold mt-1">
              <Tag className="w-3 h-3" />
              <span>Coupon {appliedCoupon.code} Applied (-₹{appliedCoupon.discountAmount.toLocaleString("en-IN")})</span>
            </div>
          )}
        </div>

        {/* Chauffeur Addon Option */}
        <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200">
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
                Uniformed, verified driver (+₹1,500/day)
              </span>
            </label>
          </div>
          {withChauffeur && (
            <span className="text-xs font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
              +₹{chauffeurFee.toLocaleString("en-IN")}
            </span>
          )}
        </div>

        {/* Live Price Breakdown Card */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
          <div className="flex justify-between text-slate-600">
            <span>Selected Package ({selectedPlan?.name}):</span>
            <span className="text-slate-900 font-bold">₹{planPrice.toLocaleString("en-IN")}</span>
          </div>
          {withChauffeur && (
            <div className="flex justify-between text-slate-600">
              <span>Chauffeur Service:</span>
              <span className="text-slate-900 font-bold">+₹{chauffeurFee.toLocaleString("en-IN")}</span>
            </div>
          )}
          {appliedCoupon && (
            <div className="flex justify-between text-emerald-700 font-bold">
              <span className="flex items-center gap-1">
                <Tag className="w-3 h-3" />
                <span>Promo Discount ({appliedCoupon.code}):</span>
              </span>
              <span>-₹{appliedCoupon.discountAmount.toLocaleString("en-IN")}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-600">
            <span>Free Kilometers Included:</span>
            <span className="text-emerald-700 font-bold">{freeKm} KM</span>
          </div>
          <div className="flex justify-between text-slate-500 text-[11px]">
            <span>Refundable Security Deposit:</span>
            <span>₹{depositAmount.toLocaleString("en-IN")} (Refunded post-trip)</span>
          </div>
          <div className="flex justify-between text-[#090e1a] font-bold pt-2.5 border-t border-slate-200 text-sm">
            <span>Total Payable Amount:</span>
            <div className="text-right">
              {appliedCoupon && (
                <span className="text-xs text-slate-600 line-through mr-2 font-medium">
                  ₹{netTotalAmount.toLocaleString("en-IN")}
                </span>
              )}
              <span className="text-amber-800 text-base font-black">
                ₹{(netTotalAmount - discountAmount).toLocaleString("en-IN")}
              </span>
            </div>
          </div>
        </div>

        {/* Submit Booking CTA / Conflicted State */}
        {isConflictError ? (
          <div className="space-y-2.5">
            <button
              type="button"
              disabled
              className="w-full py-3.5 px-4 rounded-2xl bg-slate-100 text-slate-400 font-bold text-xs sm:text-sm border border-slate-300 flex items-center justify-center gap-2 cursor-not-allowed shadow-none"
            >
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>All Units Booked for Selected Dates</span>
            </button>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(true);
                  setIsConflictError(false);
                }}
                className="text-amber-800 hover:text-amber-950 font-bold underline cursor-pointer flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Choose Alternative Dates</span>
              </button>
              <Link
                href={`/cars?location=${encodeURIComponent(car.location?.city || "Delhi NCR")}`}
                className="text-slate-600 hover:text-slate-900 font-medium underline"
              >
                Explore Other Cars in {car.location?.city || "Hub"} →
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
          <div className="min-h-full flex items-center justify-center p-2.5 sm:p-4 md:p-6 text-center">
            <div
              className="relative w-full max-w-lg sm:max-w-xl md:max-w-2xl bg-white rounded-2xl sm:rounded-3xl shadow-[0_25px_70px_rgba(0,0,0,0.35)] border border-slate-200/90 text-left overflow-hidden flex flex-col max-h-[calc(100dvh-20px)] sm:max-h-[min(88vh,780px)] my-auto animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Sticky Header */}
              <div className="flex-shrink-0 sticky top-0 bg-[#fcfbf9] px-4 sm:px-6 py-3 sm:py-3.5 border-b border-slate-100 flex items-center justify-between z-10">
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center shadow-2xs shrink-0">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 id="trip-schedule-modal-title" className="font-bold text-slate-900 text-sm sm:text-base font-heading">
                      Trip Schedule &amp; Reservation Details
                    </h3>
                    <p className="text-[11px] text-slate-500 font-light mb-0">
                      Select dates, delivery hub, and apply promo discounts for {car.name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Close modal"
                  className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-3.5 sm:py-4 space-y-3.5 sm:space-y-4 text-xs overscroll-contain">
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
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Active Selection</span>
                    <p className="font-bold text-slate-900 text-xs sm:text-sm mb-0">{car.name} • {selectedPlan?.name}</p>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-black text-amber-800">₹{planPrice.toLocaleString("en-IN")}</span>
                    <span className="block text-[10.5px] text-emerald-700 font-bold">{freeKm} KM Included</span>
                  </div>
                </div>

                {/* 1. Trip Schedule Date & Time Pickers */}
                <div className="space-y-2">
                  <label htmlFor="booking-pickup-datetime" className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                    <Clock className="w-3.5 h-3.5 text-amber-700" />
                    <span>Trip Schedule (IST)</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="booking-pickup-datetime" className="text-[11px] text-slate-500 font-medium block mb-1">Pickup Date and Time</label>
                      <input
                        id="booking-pickup-datetime"
                        aria-label="Pickup Date and Time"
                        type="datetime-local"
                        value={startDate}
                        min={new Date().toISOString().slice(0, 16)}
                        onChange={(e) => {
                          setStartDate(e.target.value);
                          setIsConflictError(false);
                          setErrorMessage(null);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-slate-800 focus:outline-none focus:border-amber-600 bg-white font-medium text-xs shadow-2xs"
                        required
                      />
                    </div>
                    <div>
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
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-slate-800 focus:outline-none focus:border-amber-600 bg-white font-medium text-xs shadow-2xs"
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Handover Mode: Hub Pickup vs Doorstep Delivery */}
                <div className="space-y-2">
                  <label htmlFor="booking-pickup-address" className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                    <MapPin className="w-3.5 h-3.5 text-amber-700" />
                    <span>Pickup and Return Address</span>
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setHandoverMode("hub")}
                      className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                        handoverMode === "hub"
                          ? "border-amber-500 bg-amber-50/70 shadow-2xs font-bold"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-xs text-slate-900">🏢 Hub Self-Pickup</span>
                        <span className="text-[9.5px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">FREE</span>
                      </div>
                      <p className="text-[10px] text-slate-500 font-normal mb-0">At airport or city hub</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setHandoverMode("delivery")}
                      className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                        handoverMode === "delivery"
                          ? "border-amber-500 bg-amber-50/70 shadow-2xs font-bold"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-xs text-slate-900">🚚 Doorstep Delivery</span>
                        <span className="text-[9.5px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">VIP</span>
                      </div>
                      <p className="text-[10px] text-slate-500 font-normal mb-0">Delivered to your address</p>
                    </button>
                  </div>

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
                        <option value={car.location?.name || "Delhi NCR Hub - IGI T3 Valet"}>
                          {car.location?.name || "Delhi NCR Hub"} (Terminal 3 VIP Valet Desk)
                        </option>
                        <option value={`${car.location?.city || "Delhi NCR"} Central Executive Station`}>
                          {car.location?.city || "Delhi NCR"} Central Executive Station
                        </option>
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
                    <div className="flex gap-2">
                      <input
                        id="booking-promo-code"
                        aria-label="Enter promo or coupon code"
                        type="text"
                        placeholder="e.g. FIRST15, WEEKEND20"
                        value={couponInput}
                        onChange={(e) => {
                          setCouponInput(e.target.value.toUpperCase());
                          setCouponError(null);
                        }}
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-slate-800 uppercase tracking-wider font-semibold focus:outline-none focus:border-amber-600 bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        disabled={couponLoading || !couponInput.trim()}
                        className="px-4 py-2 rounded-xl bg-[#0b0f19] hover:bg-slate-800 text-amber-400 font-bold text-xs transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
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
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Selected Package Rate:</span>
                    <span className="text-slate-900 font-bold">₹{planPrice.toLocaleString("en-IN")}</span>
                  </div>
                  {withChauffeur && (
                    <div className="flex justify-between text-slate-600">
                      <span>Chauffeur Service:</span>
                      <span className="text-slate-900 font-bold">+₹{chauffeurFee.toLocaleString("en-IN")}</span>
                    </div>
                  )}
                  {appliedCoupon && (
                    <div className="flex justify-between text-emerald-700 font-bold">
                      <span>Promo Discount ({appliedCoupon.code}):</span>
                      <span>-₹{appliedCoupon.discountAmount.toLocaleString("en-IN")}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-500 text-[11px]">
                    <span>Refundable Security Deposit:</span>
                    <span>₹{depositAmount.toLocaleString("en-IN")} (Refunded post-trip)</span>
                  </div>
                  <div className="flex justify-between text-[#090e1a] font-bold pt-2 border-t border-slate-200 text-xs sm:text-sm">
                    <span>Total Payable Amount:</span>
                    <span className="text-amber-800 font-black">
                      ₹{(netTotalAmount - (appliedCoupon ? appliedCoupon.discountAmount : 0)).toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>
              </div>

              {/* Sticky Footer CTA */}
              <div className="flex-shrink-0 sticky bottom-0 bg-white px-4 sm:px-6 py-3 sm:py-3.5 border-t border-slate-100 flex items-center justify-between gap-2.5 sm:gap-3 z-10 pb-[max(12px,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 text-xs font-semibold transition-all cursor-pointer"
                >
                  Close &amp; Keep Schedule
                </button>
                <button
                  type="button"
                  onClick={() => handleBookingSubmit()}
                  disabled={loading}
                  className="flex-1 py-2.5 px-6 rounded-xl bg-gradient-to-r from-[#c59b27] via-[#d4a838] to-[#b88d22] hover:brightness-105 text-[#0b0f19] font-bold text-xs text-center shadow-xs disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {loading ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-[#0b0f19] border-t-transparent rounded-full animate-spin" />
                      <span>Securing Vehicle...</span>
                    </>
                  ) : (
                    <>
                      <span>Confirm &amp; Book Ride →</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
