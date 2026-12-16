"use client";

import React from "react";
import { Building2, Check, Truck } from "lucide-react";

export type HandoverModeValue = "hub" | "delivery";

export interface HandoverModeSelectorProps {
  value: HandoverModeValue;
  onChange: (mode: HandoverModeValue) => void;
  name?: string;
  label?: string;
  hubTitle?: string;
  hubSubtitle?: string;
  hubBadge?: string;
  deliveryTitle?: string;
  deliverySubtitle?: string;
  deliveryBadge?: string;
  compact?: boolean;
  className?: string;
}

export default function HandoverModeSelector({
  value,
  onChange,
  name = "handover-mode",
  label,
  hubTitle = "Hub Self-Pickup",
  hubSubtitle = "At airport or city hub",
  hubBadge = "FREE",
  deliveryTitle = "Doorstep Delivery",
  deliverySubtitle = "Delivered to your address",
  deliveryBadge = "VIP",
  compact = false,
  className = "",
}: HandoverModeSelectorProps) {
  const options: Array<{
    id: HandoverModeValue;
    title: string;
    subtitle: string;
    badge: string;
    badgeTone: "emerald" | "gold";
    icon: React.ReactNode;
  }> = [
    {
      id: "hub",
      title: hubTitle,
      subtitle: hubSubtitle,
      badge: hubBadge,
      badgeTone: "emerald",
      icon: <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: "delivery",
      title: deliveryTitle,
      subtitle: deliverySubtitle,
      badge: deliveryBadge,
      badgeTone: "gold",
      icon: <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
  ];

  return (
    <fieldset
      className={`pr-handover-fieldset ${compact ? "pr-handover-fieldset--compact" : ""} ${className}`.trim()}
    >
      {label ? (
        <legend className="pr-handover-legend">{label}</legend>
      ) : (
        <legend className="sr-only">Vehicle Handover Preference</legend>
      )}

      <div className="pr-handover-grid">
        {options.map((option) => {
          const isSelected = value === option.id;
          return (
            <label
              key={option.id}
              className={`pr-handover-card ${isSelected ? "is-selected" : ""}`}
            >
              <input
                type="radio"
                name={name}
                value={option.id}
                checked={isSelected}
                onChange={() => onChange(option.id)}
                className="pr-handover-radio"
              />

              <span className="pr-handover-card__top">
                <span className="pr-handover-card__identity">
                  <span className="pr-handover-card__icon" aria-hidden="true">
                    {option.icon}
                  </span>
                  <span className="pr-handover-card__title">{option.title}</span>
                </span>

                <span className="pr-handover-card__meta">
                  <span
                    className={`pr-handover-badge pr-handover-badge--${option.badgeTone}`}
                  >
                    {option.badge}
                  </span>
                  <span className="pr-handover-check" aria-hidden="true">
                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                </span>
              </span>

              <span className="pr-handover-card__subtitle">{option.subtitle}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
