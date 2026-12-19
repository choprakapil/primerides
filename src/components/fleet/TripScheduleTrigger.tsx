"use client";

import React from "react";
import { ArrowRight, Building2, Calendar, MapPin, Tag, Truck } from "lucide-react";

export interface TripScheduleTriggerProps {
  startDisplay: string;
  endDisplay: string;
  handoverMode: "hub" | "delivery";
  locationLabel: string;
  onOpen: () => void;
  appliedCouponCode?: string | null;
  discountAmount?: number;
}

export default function TripScheduleTrigger({
  startDisplay,
  endDisplay,
  handoverMode,
  locationLabel,
  onOpen,
  appliedCouponCode,
  discountAmount = 0,
}: TripScheduleTriggerProps) {
  const isDelivery = handoverMode === "delivery";

  return (
    <button
      type="button"
      onClick={onOpen}
      className="pr-schedule-capsule"
      aria-label="Edit trip schedule, pickup hub, and vehicle handover mode"
    >
      <div className="pr-schedule-capsule__header">
        <span className="pr-schedule-capsule__eyebrow">
          <Calendar className="w-3.5 h-3.5 shrink-0 text-[#a57b19]" aria-hidden="true" />
          <span>Trip Schedule &amp; Handover</span>
        </span>
        <span className="pr-schedule-capsule__action">
          <span>Edit</span>
          <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
        </span>
      </div>

      <div className="pr-schedule-capsule__body">
        <div className="pr-schedule-capsule__dates">
          <span className="pr-schedule-capsule__date-text">{startDisplay}</span>
          <ArrowRight className="w-3 h-3 shrink-0 text-slate-400" aria-hidden="true" />
          <span className="pr-schedule-capsule__date-text">{endDisplay}</span>
        </div>

        <span
          className={`pr-schedule-capsule__mode ${
            isDelivery ? "pr-schedule-capsule__mode--delivery" : "pr-schedule-capsule__mode--hub"
          }`}
        >
          {isDelivery ? (
            <>
              <Truck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Doorstep Delivery</span>
            </>
          ) : (
            <>
              <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Hub Self-Pickup</span>
            </>
          )}
        </span>
      </div>

      <div className="pr-schedule-capsule__footer">
        <MapPin className="w-3.5 h-3.5 shrink-0 text-[#a57b19] mt-0.5" aria-hidden="true" />
        <span className="pr-schedule-capsule__location">{locationLabel}</span>
      </div>

      {appliedCouponCode && discountAmount > 0 && (
        <div className="pr-schedule-capsule__promo">
          <Tag className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>
            Promo {appliedCouponCode}: −₹{discountAmount.toLocaleString("en-IN")} applied
          </span>
        </div>
      )}
    </button>
  );
}
