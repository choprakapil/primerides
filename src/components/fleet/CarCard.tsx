"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, Gauge, Fuel, Users, Car as CarIcon, Check } from "lucide-react";
import { isMonthlyRentalPlan } from "@/lib/pricing";

export interface CarCardProps {
  car: any;
  startDate?: string;
  endDate?: string;
  planMode?: "daily" | "monthly";
  months?: string;
  variant?: "catalog" | "carousel" | "similar" | "admin";
  onAdminEdit?: (car: any) => void;
  ctaLabel?: string;
}

/**
 * PrimeRides Canonical Luxury Vehicle Card Component
 *
 * Used across:
 * 1. Fleet Catalog (/cars)
 * 2. Homepage Carousel (Most Booked Cars)
 * 3. Similar Vehicles (/cars/[slug])
 * 4. Admin Fleet Workspace (/admin/cars)
 */
export default function CarCard({
  car,
  startDate,
  endDate,
  planMode,
  months,
  variant = "catalog",
  onAdminEdit,
  ctaLabel,
}: CarCardProps) {
  // Normalize fields between Prisma DB Car and static CarItem fallback
  const slug = car.slug || car.id || "luxury-car";
  const carName = car.name || "PrimeRides Luxury Vehicle";
  const brand = car.brand || "Prime";
  const categoryName = car.category?.name || car.categoryLabel || "Luxury Class";
  const carImg = car.primary_image || car.img || "/assets/img/car.png";
  const badge = typeof car.badge === "string" && car.badge.trim() ? car.badge.trim() : "";
  const city = car.location?.city || (typeof car.location === "string" ? car.location : "Delhi NCR");
  const fuel = car.fuel_type || car.fuel || "Petrol";
  const transmissionText = (car.transmission || "Automatic").toLowerCase().includes("auto") ? "Auto" : "Manual";
  const modelYear =
    typeof car.model_year === "string" && car.model_year.trim()
      ? car.model_year.trim()
      : null;

  let seatsText = "5 Seats";
  if (typeof car.seats === "number") {
    seatsText = `${car.seats} Seats`;
  } else if (typeof car.seats === "string") {
    seatsText = car.seats.includes("Seats") ? car.seats : `${car.seats.split(" ")[0]} Seats`;
  }

  // Normalize real DB rental plans (do not fabricate unpersisted fake IDs when plans are empty)
  const rawPlans = Array.isArray(car.rental_plans) ? car.rental_plans : [];
  const visiblePlans =
    planMode === "monthly"
      ? rawPlans.filter((p: any) => isMonthlyRentalPlan(p))
      : planMode === "daily"
      ? rawPlans.filter((p: any) => !isMonthlyRentalPlan(p))
      : rawPlans;

  const resolvePlanIdForMode = (mode?: "daily" | "monthly") => {
    if (mode === "monthly") {
      return rawPlans.find((p: any) => isMonthlyRentalPlan(p))?.id || null;
    }
    if (mode === "daily") {
      return rawPlans.find((p: any) => !isMonthlyRentalPlan(p))?.id || null;
    }
    return rawPlans.find((p: any) => !isMonthlyRentalPlan(p))?.id || rawPlans[0]?.id || null;
  };

  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(() =>
    resolvePlanIdForMode(planMode)
  );

  useEffect(() => {
    setSelectedPlanId(resolvePlanIdForMode(planMode));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planMode, car.id]);

  const selectedPlan =
    visiblePlans.find((p: any) => p.id === selectedPlanId) ||
    visiblePlans[0] ||
    null;
  const isSelectedMonthly = isMonthlyRentalPlan(selectedPlan);
  const hasMissingMonthlyPlan = planMode === "monthly" && !selectedPlan;
  const activeMonths = isSelectedMonthly
    ? Math.max(1, Math.min(60, Math.floor(Number(months) || 1)))
    : 1;
  const unitPrice = selectedPlan
    ? Number(selectedPlan.price)
    : Number(car.priceRaw || car.price_per_day || 3999);
  const priceToDisplay = isSelectedMonthly ? unitPrice * activeMonths : unitPrice;
  const includedKm = Number(selectedPlan?.free_km || 0) * activeMonths;

  const urlParams = new URLSearchParams();
  if (startDate) urlParams.set("startDate", startDate);
  if (endDate && (!isSelectedMonthly || planMode === "monthly")) {
    urlParams.set("endDate", endDate);
  }
  urlParams.set("plan", isSelectedMonthly || planMode === "monthly" ? "monthly" : "daily");
  if (isSelectedMonthly) {
    urlParams.set("months", String(activeMonths));
  }
  if (selectedPlan?.id) urlParams.set("planId", String(selectedPlan.id));
  const resolvedLocation = car.location?.name || city || "";
  if (resolvedLocation) urlParams.set("location", resolvedLocation);
  const queryStr = urlParams.toString();
  const bookingUrl = `/cars/${slug}${queryStr ? `?${queryStr}` : ""}`;

  // WS9: unknown availability must not fabricate scarcity — only a real
  // count of 1 shows "1 Car Left"; unknown count shows no scarcity badge.
  const availableUnits = car.available_units ?? car.fleet_count;
  const isSoldOut = car.is_sold_out || (availableUnits !== undefined && availableUnits <= 0);

  return (
    <div className={`modern-car-card d-flex flex-column h-100 ${isSoldOut ? "opacity-75" : ""}`}>
      {/* Car Image Preview */}
      <Link href={bookingUrl} className="modern-car-img-box position-relative d-block text-decoration-none">
        <img
          src={carImg}
          alt={car.name ? `${car.name} Rental Car in ${car.location?.city || "Delhi NCR"}` : "PrimeRides Luxury Rental Car"}
          className="modern-car-img"
          loading="lazy"
        />

        {/* Optional Admin-Assigned Tag (hidden unless configured in Admin) */}
        {badge && (
          <span className="modern-car-badge position-absolute top-0 start-0 m-2">
            {badge}
          </span>
        )}

        {/* Location Pill on Bottom Right */}
        {city && (
          <span className="position-absolute bottom-0 end-0 m-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/95 text-slate-800 shadow-xs border border-slate-200 d-inline-flex align-items-center gap-1">
            <MapPin className="w-3 h-3 text-[#c59b27]" />
            <span>{city}</span>
          </span>
        )}

        {/* Sold Out / Scarcity Badge on Bottom Left */}
        {isSoldOut ? (
          <span className="position-absolute bottom-0 start-0 m-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-danger text-white shadow-xs">
            Sold Out
          </span>
        ) : availableUnits === 1 ? (
          <span className="position-absolute bottom-0 start-0 m-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-warning text-dark shadow-xs animate-pulse">
            1 Car Left
          </span>
        ) : null}
      </Link>

      {/* Card Body */}
      <div className="modern-car-body d-flex flex-column flex-grow-1 justify-content-between">
        <div>
          {/* Brand & Category Subtitle */}
          <div className="d-flex align-items-center gap-1 text-[11px] font-bold text-uppercase text-muted mb-1">
            <span className="text-[#c59b27]">{brand}</span>
            <span>•</span>
            <span>{categoryName}</span>
          </div>

          {/* Car Name */}
          <Link href={bookingUrl} className="text-decoration-none text-dark d-block">
            <h3 className="modern-car-name mb-2">
              {carName}
            </h3>
          </Link>

          {/* Specs Row: Transmission, Fuel, Seats, Car Model */}
          <div className="modern-car-specs d-flex align-items-center gap-3 mb-2">
            <span className="spec-item d-flex align-items-center gap-1">
              <Gauge aria-hidden="true" />
              <span>{transmissionText}</span>
            </span>
            <span className="spec-item d-flex align-items-center gap-1">
              <Fuel aria-hidden="true" />
              <span>{fuel}</span>
            </span>
            <span className="spec-item d-flex align-items-center gap-1">
              <Users aria-hidden="true" />
              <span>{seatsText}</span>
            </span>
            {modelYear && (
              <span className="spec-item d-flex align-items-center gap-1">
                <CarIcon aria-hidden="true" />
                <span>{modelYear}</span>
              </span>
            )}
          </div>

          {/* Price Line */}
          <div className="modern-car-price mb-2">
            {hasMissingMonthlyPlan ? (
              <span className="price-unit">Monthly plan on request</span>
            ) : (
              <>
                <span className="price-val">₹{priceToDisplay.toLocaleString("en-IN")}</span>
                <span className="price-unit">
                  {isSelectedMonthly
                    ? activeMonths > 1
                      ? ` / ${activeMonths} mos (${includedKm.toLocaleString("en-IN")} km)`
                      : ` / month (${includedKm.toLocaleString("en-IN")} km)`
                    : ` / ${selectedPlan?.free_km ? `${selectedPlan.free_km} km` : "day"}`}
                </span>
              </>
            )}
          </div>

          {/* KM / Monthly Package Selector */}
          {visiblePlans.length > 0 && (
            <div className="modern-km-packages d-flex align-items-center gap-1 mb-3">
              {visiblePlans.slice(0, 4).map((plan: any) => {
                const isSelected = plan.id === selectedPlan?.id;
                const planIsMonthly = isMonthlyRentalPlan(plan);
                const pillText = planIsMonthly ? "Monthly" : `${plan.free_km} KM`;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    className={`km-pill-btn ${isSelected ? "active" : ""}`}
                    aria-pressed={isSelected}
                    aria-label={`Select ${planIsMonthly ? "Monthly Plan" : `${plan.free_km} KM package`} for ${carName}`}
                    onClick={() => setSelectedPlanId(plan.id)}
                  >
                    <span className={`km-checkbox ${isSelected ? "checked" : ""}`} aria-hidden="true">
                      {isSelected && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                    </span>
                    <span>{pillText}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* View Car Details / Book Button or Admin Controls */}
        <div className="pt-2">
          {variant === "admin" && onAdminEdit ? (
            <button
              type="button"
              onClick={() => onAdminEdit(car)}
              className="modern-card-btn w-100 d-flex align-items-center justify-content-center gap-2"
            >
              <span>Edit Fleet Unit</span>
              <i className="fa-solid fa-pen-to-square arrow-icon"></i>
            </button>
          ) : (
            <Link
              href={bookingUrl}
              className={`modern-card-btn w-100 d-flex align-items-center justify-content-center gap-2 text-decoration-none ${
                isSoldOut ? "opacity-50 pointer-events-none" : ""
              }`}
            >
              <span>{isSoldOut ? "Sold Out" : ctaLabel || "View Details & Book"}</span>
              {!isSoldOut && <i className="fa-solid fa-arrow-right arrow-icon"></i>}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
