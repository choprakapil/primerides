"use client";

import React, { useId } from "react";
import { Check } from "lucide-react";
import { isMonthlyRentalPlan } from "@/lib/pricing";

export interface PackageOption {
  id: number;
  name: string;
  plan_type: string;
  free_km: number;
  price: number | string;
  extra_km_rate: number | string;
  duration_days?: number;
}

interface PackageSelectorProps {
  plans: PackageOption[];
  selectedPlanId: number;
  onSelect: (planId: number) => void;
  extraKmRate: number;
  heading?: string;
  monthlyCount?: number;
}

/**
 * PrimeRides luxury theme KM package selector used inside CarBookingCard.
 * Matches homepage `.km-pill-btn` / Obsidian & Prime Gold visual tokens.
 */
export default function PackageSelector({
  plans,
  selectedPlanId,
  onSelect,
  extraKmRate,
  heading = "Select KM Package",
  monthlyCount = 1,
}: PackageSelectorProps) {
  const groupId = useId();
  const groupName = `pr-km-package-${groupId}`;

  return (
    <fieldset className="pr-package-fieldset border-0 p-0 m-0 min-w-0">
      <legend className="pr-visually-hidden">{heading}</legend>

      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <span className="text-[10.5px] sm:text-[11px] font-extrabold text-[#090e1a] uppercase tracking-wide whitespace-nowrap">
            {heading}
          </span>
          <span className="pr-extra-km-chip whitespace-nowrap shrink-0">Extra KM: ₹{extraKmRate}/km</span>
        </div>

        <div className="pr-package-list">
          {plans.map((p) => {
            const isSelected = p.id === selectedPlanId;
            const isMonthly = isMonthlyRentalPlan(p);
            const units = isMonthly ? Math.max(1, monthlyCount) : 1;
            const unitPrice = Number(p.price);
            const totalPrice = unitPrice * units;
            const formattedPrice = totalPrice.toLocaleString("en-IN");
            const totalFreeKm = Number(p.free_km || 0) * units;
            const effectiveDays = isMonthly
              ? units * 30
              : typeof p.duration_days === "number" && p.duration_days > 0
              ? p.duration_days
              : 0;
            const durationLabel =
              effectiveDays > 0
                ? isMonthly
                  ? ` • ${units} ${units === 1 ? "Month" : "Months"} (${effectiveDays} days)`
                  : ` • ${effectiveDays} ${effectiveDays === 1 ? "day" : "days"}`
                : "";

            return (
              <label
                key={p.id}
                className={`pr-package-option ${isSelected ? "is-selected" : ""}`}
              >
                <input
                  type="radio"
                  name={groupName}
                  value={p.id}
                  checked={isSelected}
                  onChange={() => onSelect(p.id)}
                  className="pr-visually-hidden"
                />

                <span className="pr-package-main">
                  <span className="pr-package-radio" aria-hidden="true">
                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                  <span className="pr-package-copy">
                    <span className="pr-package-name">{p.name}</span>
                    <span className="pr-package-meta">
                      {totalFreeKm.toLocaleString("en-IN")} km included{durationLabel}
                    </span>
                  </span>
                </span>

                <span className="pr-package-price-col">
                  <span className="pr-package-price">₹{formattedPrice}</span>
                  {isMonthly && units > 1 ? (
                    <span className="text-[10px] text-slate-500 font-semibold whitespace-nowrap">
                      ₹{unitPrice.toLocaleString("en-IN")}/mo
                    </span>
                  ) : null}
                  {isSelected && (
                    <span className="pr-package-selected-tag">Selected</span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      </div>
    </fieldset>
  );
}
