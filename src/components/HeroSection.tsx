"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import SiteIcon from "@/components/SiteIcon";

import { DEFAULT_HOMEPAGE_CONFIG, type HeroCityStopGroup, type HeroMonthlyDurationOption } from "@/types/siteSettings";

interface LocationRow {
  id?: number;
  name: string;
  city: string;
  slug: string;
  address?: string | null;
}

interface HeroSectionProps {
  initialLocations?: LocationRow[];
  heroData?: {
    badgeText?: string;
    titleLine1?: string;
    titleLine2?: string;
    subtext?: string;
    bgImage?: string;
    mediaMode?: "video" | "image";
    videoUrl?: string;
    posterImage?: string;
    enableMonthlyMode?: boolean;
    dailyLabel?: string;
    dailyIcon?: string;
    monthlyLabel?: string;
    monthlyIcon?: string;
    cityLabel?: string;
    pickupLabel?: string;
    dropoffLabel?: string;
    startDateLabel?: string;
    monthlyStartDateLabel?: string;
    returnDateLabel?: string;
    planDurationLabel?: string;
    monthlyPlanValueText?: string;
    searchCtaText?: string;
    usp1?: string;
    usp1Icon?: string;
    usp2?: string;
    usp2Icon?: string;
    usp3?: string;
    usp3Icon?: string;
    cityIcon?: string;
    pickupIcon?: string;
    dropoffIcon?: string;
    startDateIcon?: string;
    returnDateIcon?: string;
    monthlyPlanIcon?: string;
    cityStops?: Record<string, HeroCityStopGroup>;
    monthlyDurations?: HeroMonthlyDurationOption[];
  };
}

type PlaceOption = { value: string; label: string };
type CityGroup = {
  slug: string;
  label: string;
  pickup: PlaceOption[];
  drop: PlaceOption[];
};

function buildCityGroups(
  locations?: LocationRow[],
  cmsCityStops?: Record<string, HeroCityStopGroup>
): CityGroup[] {
  const configuredStops =
    cmsCityStops && Object.keys(cmsCityStops).length > 0
      ? cmsCityStops
      : DEFAULT_HOMEPAGE_CONFIG.heroData.cityStops || {};

  if (!Array.isArray(locations) || locations.length === 0) {
    return Object.entries(configuredStops).map(([slug, cfg]) => ({
      slug,
      label: cfg.cityLabel || (slug === "delhi-ncr" ? "Delhi NCR" : slug.replace(/-/g, " ")),
      pickup: cfg.pickup || [],
      drop: cfg.drop || [],
    }));
  }

  const byKey = new Map<string, CityGroup>();

  for (const loc of locations) {
    const cityTitle = loc.city?.trim() || loc.name?.trim() || "Delhi NCR";
    const lowerCity = cityTitle.toLowerCase();
    const isDelhiGroup =
      lowerCity.includes("delhi") || lowerCity.includes("gurugram") || lowerCity.includes("noida") || lowerCity.includes("ncr");
    const slug = isDelhiGroup
      ? "delhi-ncr"
      : lowerCity.includes("lucknow")
      ? "lucknow"
      : loc.slug || lowerCity.replace(/[^a-z0-9]+/g, "-");

    const preset = configuredStops[slug];
    const label = preset?.cityLabel?.trim() || (isDelhiGroup ? "Delhi NCR" : lowerCity.includes("lucknow") ? "Lucknow" : cityTitle);

    if (!byKey.has(slug)) {
      if (preset && (preset.pickup?.length > 0 || preset.drop?.length > 0)) {
        byKey.set(slug, {
          slug,
          label,
          pickup: [...(preset.pickup || [])],
          drop: [...(preset.drop || [])],
        });
      } else {
        byKey.set(slug, {
          slug,
          label,
          pickup: [
            { value: `${loc.name}${loc.address ? ` (${loc.address})` : ""}`, label: loc.name || label },
            { value: `${label} - Doorstep Handover (Home / Hotel)`, label: "Doorstep delivery" },
          ],
          drop: [
            { value: loc.name || label, label: loc.name || label },
            { value: `${label} - Outstation Trip`, label: "Outstation" },
            { value: "Same as Pickup Location", label: "Same as pickup" },
          ],
        });
      }
    } else {
      const existing = byKey.get(slug)!;
      if (loc.name && !existing.pickup.some((p) => p.label === loc.name || p.value === loc.name)) {
        existing.pickup.push({ value: `${loc.name}${loc.address ? ` (${loc.address})` : ""}`, label: loc.name });
        existing.drop.push({ value: loc.name, label: loc.name });
      }
    }
  }

  for (const [slug, cfg] of Object.entries(configuredStops)) {
    if (!byKey.has(slug) && ((cfg.pickup?.length || 0) > 0 || (cfg.drop?.length || 0) > 0)) {
      byKey.set(slug, {
        slug,
        label: cfg.cityLabel || slug.replace(/-/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase()),
        pickup: [...(cfg.pickup || [])],
        drop: [...(cfg.drop || [])],
      });
    }
  }

  return Array.from(byKey.values());
}

const HOUR_12_VALUES = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

function parse24Hour(hhmm: string): { hour12: number; period: "AM" | "PM" } {
  const h = Number((hhmm || "10:00").split(":")[0]);
  const safeH = Number.isFinite(h) ? Math.max(0, Math.min(23, Math.floor(h))) : 10;
  const period: "AM" | "PM" = safeH >= 12 ? "PM" : "AM";
  const hour12 = safeH % 12 === 0 ? 12 : safeH % 12;
  return { hour12, period };
}

function to24Hour(hour12: number, period: "AM" | "PM"): string {
  const normalized12 = hour12 % 12;
  const h24 = period === "PM" ? normalized12 + 12 : normalized12;
  return `${String(h24).padStart(2, "0")}:00`;
}

function formatLocalDate(value = new Date()) {
  const localValue = new Date(value.getTime() - value.getTimezoneOffset() * 60_000);
  return localValue.toISOString().slice(0, 10);
}

function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function formatDateHourLabel(dateStr: string, hourVal: string): string {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const { hour12, period } = parse24Hour(hourVal);
  return `${d} ${months[m - 1] || ""} · ${hour12}:00 ${period}`;
}

export default function HeroSection({ heroData, initialLocations }: HeroSectionProps) {
  const router = useRouter();
  const cityGroups = useMemo(
    () => buildCityGroups(initialLocations, heroData?.cityStops),
    [initialLocations, heroData?.cityStops]
  );
  const monthlyDurationOptions = useMemo(() => {
    const raw = heroData?.monthlyDurations;
    if (Array.isArray(raw) && raw.length > 0) return raw;
    return DEFAULT_HOMEPAGE_CONFIG.heroData.monthlyDurations || [
      { months: 1, label: "1 Month" },
      { months: 2, label: "2 Months" },
      { months: 3, label: "3 Months" },
      { months: 6, label: "6 Months" },
      { months: 12, label: "12 Months" },
    ];
  }, [heroData?.monthlyDurations]);

  const [citySlug, setCitySlug] = useState<string>(cityGroups[0]?.slug || "delhi-ncr");
  const activeGroup = useMemo(
    () => cityGroups.find((g) => g.slug === citySlug) || cityGroups[0],
    [cityGroups, citySlug]
  );

  const [pickupLoc, setPickupLoc] = useState(activeGroup?.pickup[0]?.value || "");
  const [dropoffLoc, setDropoffLoc] = useState(activeGroup?.drop[0]?.value || "");
  const [rentalMode, setRentalMode] = useState<"daily" | "monthly">("daily");
  const [pickupDate, setPickupDate] = useState("");
  const [pickupHour, setPickupHour] = useState("10:00");
  const [returnDate, setReturnDate] = useState("");
  const [returnHour, setReturnHour] = useState("10:00");
  const [monthlyMonths, setMonthlyMonths] = useState(
    String(monthlyDurationOptions[0]?.months || 1)
  );
  const [minimumDate, setMinimumDate] = useState("");
  const [formError, setFormError] = useState("");
  const [activePopover, setActivePopover] = useState<"pickup" | "return" | null>(null);
  const searchCardRef = useRef<HTMLDivElement | null>(null);
  const pickupDateInputRef = useRef<HTMLInputElement | null>(null);
  const returnDateInputRef = useRef<HTMLInputElement | null>(null);

  const openNativeDatePicker = (input: HTMLInputElement | null) => {
    if (!input) return;
    input.focus();
    try {
      const pickerFn = (input as HTMLInputElement & { showPicker?: () => void }).showPicker;
      if (typeof pickerFn === "function") pickerFn.call(input);
    } catch {
      // Browser does not support programmatic showPicker or requires direct input interaction
    }
  };

  const pickupParsed = parse24Hour(pickupHour);
  const returnParsed = parse24Hour(returnHour);
  const numericMonths = Math.max(1, Math.min(60, Math.floor(Number(monthlyMonths) || 1)));

  useEffect(() => {
    setMinimumDate(formatLocalDate());
  }, []);

  useEffect(() => {
    if (!activePopover) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (searchCardRef.current && !searchCardRef.current.contains(ev.target as Node)) {
        setActivePopover(null);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setActivePopover(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [activePopover]);

  useEffect(() => {
    if (activeGroup) {
      setPickupLoc((prev) =>
        activeGroup.pickup.some((p) => p.value === prev) ? prev : activeGroup.pickup[0]?.value || ""
      );
      setDropoffLoc((prev) =>
        activeGroup.drop.some((p) => p.value === prev) ? prev : activeGroup.drop[0]?.value || ""
      );
    }
  }, [activeGroup]);

  const handleCityChange = (nextSlug: string) => {
    setCitySlug(nextSlug);
    const nextGroup = cityGroups.find((g) => g.slug === nextSlug);
    if (nextGroup) {
      setPickupLoc(nextGroup.pickup[0]?.value || "");
      setDropoffLoc(nextGroup.drop[0]?.value || "");
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!pickupDate) {
      setFormError("Please choose your start date and time.");
      return;
    }

    const pickupDateTime = `${pickupDate}T${pickupHour}`;
    const returnDateTime = returnDate ? `${returnDate}T${returnHour}` : "";

    if (rentalMode === "daily") {
      if (!returnDate || new Date(returnDateTime) <= new Date(pickupDateTime)) {
        setFormError("Return date and hour should be after pick-up.");
        return;
      }
    }

    const query = new URLSearchParams();
    query.set("location", citySlug || "delhi-ncr");
    query.set("plan", rentalMode);
    if (pickupLoc) query.set("pickup", pickupLoc);
    if (dropoffLoc) query.set("dropoff", dropoffLoc);
    query.set("startDate", pickupDateTime);
    if (rentalMode === "daily" && returnDateTime) {
      query.set("endDate", returnDateTime);
    } else if (rentalMode === "monthly") {
      const mCount = Math.max(1, Number(monthlyMonths) || 1);
      query.set("months", String(mCount));
      query.set("endDate", `${addDaysToDateStr(pickupDate, mCount * 30)}T${pickupHour}`);
    }
    router.push(`/cars?${query.toString()}`);
  };

  const mediaMode = heroData?.mediaMode || "video";
  const videoSrc = heroData?.videoUrl || "/assets/video/vroomo-car-rental-video.mp4";
  const posterSrc = heroData?.posterImage || heroData?.bgImage || "/assets/img/hero-video-poster.jpg";
  const showMonthlyMode = heroData?.enableMonthlyMode !== false;
  const searchCtaText = heroData?.searchCtaText || "Explore cars";

  return (
    <header className="turbo-hero-wrapper position-relative">
      <div className="turbo-hero-scene" aria-hidden="true">
        {mediaMode === "image" ? (
          <img
            src={heroData?.bgImage || posterSrc}
            alt=""
            className="turbo-hero-scene-video"
            style={{ objectFit: "cover" }}
          />
        ) : (
          <video
            key={videoSrc}
            className="turbo-hero-scene-video"
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            poster={posterSrc}
            tabIndex={-1}
            aria-hidden="true"
          >
            <source src={videoSrc} type={videoSrc.endsWith(".webm") ? "video/webm" : "video/mp4"} />
          </video>
        )}
        <div className="turbo-hero-scene-overlay" />
      </div>

      <div className="container position-relative turbo-hero-container">
        <div className="row align-items-center g-0 turbo-hero-main-row">
          <div className="col-lg-10 col-md-11">
            <div className="turbo-hero-content">
              <div className="turbo-hero-badge d-inline-flex align-items-center gap-2 mb-3">
                <span className="turbo-badge-dot" />
                <span className="fw-bold">{heroData?.badgeText || "DELHI NCR & LUCKNOW · PREMIUM SELF-DRIVE"}</span>
              </div>
              <h1 className="turbo-hero-title mb-3">
                {heroData?.titleLine1 || "The open road"}{" "}
                {heroData?.titleLine2 !== undefined
                  ? heroData.titleLine2
                    ? <span>{heroData.titleLine2}</span>
                    : null
                  : <span>is yours.</span>}
              </h1>
              <p className="turbo-hero-subtext mb-3">
                {heroData?.subtext || "Premium cars for city days, weekend escapes and the long way around."}
              </p>
            </div>
          </div>
        </div>

        <div className="turbo-search-card" ref={searchCardRef}>
          {showMonthlyMode && (
            <div className="turbo-search-heading">
              <div className="turbo-mode-block">
                <div className="turbo-rental-mode" role="group" aria-label="Choose rental type">
                  <button
                    type="button"
                    className={rentalMode === "daily" ? "active" : ""}
                    aria-pressed={rentalMode === "daily"}
                    onClick={() => { setRentalMode("daily"); setFormError(""); }}
                  >
                    <SiteIcon icon={heroData?.dailyIcon} fallback="Clock" size={13} />{" "}
                    <span>{heroData?.dailyLabel || "Daily"}</span>
                  </button>
                  <button
                    type="button"
                    className={rentalMode === "monthly" ? "active" : ""}
                    aria-pressed={rentalMode === "monthly"}
                    onClick={() => { setRentalMode("monthly"); setFormError(""); }}
                  >
                    <SiteIcon icon={heroData?.monthlyIcon} fallback="Calendar" size={13} />{" "}
                    <span>{heroData?.monthlyLabel || "Monthly"}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleSearch}>
            <div className={`turbo-booking-fields ${rentalMode === "monthly" ? "turbo-monthly-fields" : "turbo-daily-fields"}`}>
              <div className="turbo-field-city">
                <div className="turbo-input-group">
                  <label className="turbo-input-label" htmlFor="hero-city">
                    <SiteIcon icon={heroData?.cityIcon} fallback="MapPin" size={13} className="text-gold" />
                    <span>{heroData?.cityLabel || "City"}</span>
                  </label>
                  <select id="hero-city" className="turbo-select" value={citySlug} onChange={(e) => handleCityChange(e.target.value)}>
                    {cityGroups.map((g) => (
                      <option key={g.slug} value={g.slug}>{g.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="turbo-field-pickup">
                <div className="turbo-input-group">
                  <label className="turbo-input-label" htmlFor="hero-pickup">
                    <SiteIcon icon={heroData?.pickupIcon} fallback="MapPin" size={13} className="text-gold" />
                    <span>{heroData?.pickupLabel || "Pick-up"}</span>
                  </label>
                  <select id="hero-pickup" className="turbo-select" value={pickupLoc} onChange={(e) => setPickupLoc(e.target.value)}>
                    {(activeGroup?.pickup || []).map((place) => (
                      <option key={place.value} value={place.value}>{place.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="turbo-field-dropoff">
                <div className="turbo-input-group">
                  <label className="turbo-input-label" htmlFor="hero-dropoff">
                    <SiteIcon icon={heroData?.dropoffIcon} fallback="Navigation" size={13} className="text-gold" />
                    <span>{heroData?.dropoffLabel || "Drop-off"}</span>
                  </label>
                  <select id="hero-dropoff" className="turbo-select" value={dropoffLoc} onChange={(e) => setDropoffLoc(e.target.value)}>
                    {(activeGroup?.drop || []).map((place) => (
                      <option key={place.value} value={place.value}>{place.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="turbo-field-start">
                <div className="turbo-input-group">
                  <label className="turbo-input-label" htmlFor="hero-pickup-datetime-btn">
                    <SiteIcon icon={heroData?.startDateIcon} fallback="Calendar" size={13} className="text-gold" />
                    <span>
                      {rentalMode === "monthly"
                        ? (heroData?.monthlyStartDateLabel || "Start date & time")
                        : (heroData?.startDateLabel || "Pick-up date & time")}
                    </span>
                  </label>
                  <button
                    id="hero-pickup-datetime-btn"
                    type="button"
                    aria-expanded={activePopover === "pickup"}
                    onClick={() => setActivePopover((p) => (p === "pickup" ? null : "pickup"))}
                    className="turbo-picker-trigger"
                  >
                    <span className={pickupDate ? "turbo-picker-value" : "turbo-picker-placeholder"}>
                      {pickupDate ? formatDateHourLabel(pickupDate, pickupHour) : "Select date & hour"}
                    </span>
                    <i className="fa-regular fa-calendar text-muted" style={{ fontSize: "13px", flexShrink: 0 }} />
                  </button>

                  {activePopover === "pickup" && (
                    <div className="turbo-picker-popover" role="dialog" aria-label="Choose pick-up date and hour">
                      <div className="mb-2.5">
                        <label htmlFor="hero-pickup-date" className="d-block text-uppercase fw-bold mb-1" style={{ fontSize: "10px", color: "#64748b", letterSpacing: "0.06em" }}>
                          Pick-up Date
                        </label>
                        <div
                          className="turbo-date-click-wrap"
                          onClick={() => openNativeDatePicker(pickupDateInputRef.current)}
                        >
                          <input
                            ref={pickupDateInputRef}
                            id="hero-pickup-date"
                            type="date"
                            className="turbo-input turbo-date-fullclick"
                            value={pickupDate}
                            min={minimumDate}
                            onClick={(e) => {
                              e.stopPropagation();
                              openNativeDatePicker(e.currentTarget);
                            }}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPickupDate(val);
                              setFormError("");
                              if (returnDate && val && returnDate < val) setReturnDate("");
                            }}
                          />
                        </div>
                      </div>
                      <div className="mb-2">
                        <div className="d-flex align-items-center justify-content-between mb-1.5 gap-2">
                          <span className="text-uppercase fw-bold" style={{ fontSize: "10px", color: "#64748b", letterSpacing: "0.06em" }}>
                            Pick-up Hour (12–11)
                          </span>
                          <div className="turbo-ampm-toggle" role="group" aria-label="Select AM or PM">
                            {(["AM", "PM"] as const).map((periodOpt) => (
                              <button
                                key={periodOpt}
                                type="button"
                                onClick={() => {
                                  setPickupHour(to24Hour(pickupParsed.hour12, periodOpt));
                                  setFormError("");
                                }}
                                className={`turbo-ampm-btn ${pickupParsed.period === periodOpt ? "active" : ""}`}
                              >
                                {periodOpt}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="turbo-picker-hours-12grid">
                          {HOUR_12_VALUES.map((h12) => (
                            <button
                              key={h12}
                              type="button"
                              onClick={() => {
                                setPickupHour(to24Hour(h12, pickupParsed.period));
                                setFormError("");
                              }}
                              className={`turbo-picker-hour-btn ${pickupParsed.hour12 === h12 ? "active" : ""}`}
                            >
                              {h12}:00
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="d-flex justify-content-between align-items-center pt-1.5 border-top">
                        <span style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>
                          {pickupParsed.hour12}:00 {pickupParsed.period}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActivePopover(null)}
                          className="btn btn-sm fw-bold px-3 rounded-pill"
                          style={{ background: "#090e1a", color: "#f7d58b", fontSize: "11px" }}
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {rentalMode === "daily" ? (
                <div className="turbo-field-return">
                  <div className="turbo-input-group">
                    <label className="turbo-input-label" htmlFor="hero-return-datetime-btn">
                      <SiteIcon icon={heroData?.returnDateIcon} fallback="Calendar" size={13} className="text-gold" />
                      <span>{heroData?.returnDateLabel || "Return date & time"}</span>
                    </label>
                    <button
                      id="hero-return-datetime-btn"
                      type="button"
                      aria-expanded={activePopover === "return"}
                      onClick={() => setActivePopover((p) => (p === "return" ? null : "return"))}
                      className="turbo-picker-trigger"
                    >
                      <span className={returnDate ? "turbo-picker-value" : "turbo-picker-placeholder"}>
                        {returnDate ? formatDateHourLabel(returnDate, returnHour) : "Select date & hour"}
                      </span>
                      <i className="fa-regular fa-calendar text-muted" style={{ fontSize: "13px", flexShrink: 0 }} />
                    </button>

                    {activePopover === "return" && (
                      <div className="turbo-picker-popover" role="dialog" aria-label="Choose return date and hour">
                        <div className="mb-2.5">
                          <label htmlFor="hero-return-date" className="d-block text-uppercase fw-bold mb-1" style={{ fontSize: "10px", color: "#64748b", letterSpacing: "0.06em" }}>
                            Return Date
                          </label>
                          <div
                            className="turbo-date-click-wrap"
                            onClick={() => openNativeDatePicker(returnDateInputRef.current)}
                          >
                            <input
                              ref={returnDateInputRef}
                              id="hero-return-date"
                              type="date"
                              className="turbo-input turbo-date-fullclick"
                              value={returnDate}
                              min={pickupDate || minimumDate}
                              onClick={(e) => {
                                e.stopPropagation();
                                openNativeDatePicker(e.currentTarget);
                              }}
                              onChange={(e) => {
                                setReturnDate(e.target.value);
                                setFormError("");
                              }}
                            />
                          </div>
                        </div>
                        <div className="mb-2">
                          <div className="d-flex align-items-center justify-content-between mb-1.5 gap-2">
                            <span className="text-uppercase fw-bold" style={{ fontSize: "10px", color: "#64748b", letterSpacing: "0.06em" }}>
                              Return Hour (12–11)
                            </span>
                            <div className="turbo-ampm-toggle" role="group" aria-label="Select AM or PM">
                              {(["AM", "PM"] as const).map((periodOpt) => (
                                <button
                                  key={periodOpt}
                                  type="button"
                                  onClick={() => {
                                    setReturnHour(to24Hour(returnParsed.hour12, periodOpt));
                                    setFormError("");
                                  }}
                                  className={`turbo-ampm-btn ${returnParsed.period === periodOpt ? "active" : ""}`}
                                >
                                  {periodOpt}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="turbo-picker-hours-12grid">
                            {HOUR_12_VALUES.map((h12) => (
                              <button
                                key={h12}
                                type="button"
                                onClick={() => {
                                  setReturnHour(to24Hour(h12, returnParsed.period));
                                  setFormError("");
                                }}
                                className={`turbo-picker-hour-btn ${returnParsed.hour12 === h12 ? "active" : ""}`}
                              >
                                {h12}:00
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="d-flex justify-content-between align-items-center pt-1.5 border-top">
                          <span style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>
                            {returnParsed.hour12}:00 {returnParsed.period}
                          </span>
                          <button
                            type="button"
                            onClick={() => setActivePopover(null)}
                            className="btn btn-sm fw-bold px-3 rounded-pill"
                            style={{ background: "#090e1a", color: "#f7d58b", fontSize: "11px" }}
                          >
                            Done
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="turbo-field-return">
                  <div className="turbo-input-group">
                    <label className="turbo-input-label" htmlFor="hero-monthly-duration">
                      <SiteIcon icon={heroData?.monthlyPlanIcon} fallback="CalendarCheck" size={13} className="text-gold" />
                      <span>{heroData?.planDurationLabel || "Plan duration (months)"}</span>
                    </label>
                    <div className="turbo-month-stepper">
                      <button
                        type="button"
                        aria-label="Decrease months"
                        disabled={numericMonths <= 1}
                        onClick={() => {
                          const next = Math.max(1, numericMonths - 1);
                          setMonthlyMonths(String(next));
                          setFormError("");
                        }}
                        className="turbo-month-step-btn"
                      >
                        −
                      </button>
                      <div className="turbo-month-input-wrap">
                        <input
                          id="hero-monthly-duration"
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={60}
                          value={monthlyMonths}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === "") {
                              setMonthlyMonths("");
                              return;
                            }
                            const digitsOnly = raw.replace(/\D+/g, "");
                            const parsed = Number(digitsOnly);
                            if (Number.isFinite(parsed)) {
                              setMonthlyMonths(String(Math.min(60, parsed)));
                            }
                            setFormError("");
                          }}
                          onBlur={() => {
                            const safe = Math.max(1, Math.min(60, Math.floor(Number(monthlyMonths) || 1)));
                            setMonthlyMonths(String(safe));
                          }}
                          className="turbo-month-input"
                          aria-label="Number of months"
                        />
                        <span className="turbo-month-unit">
                          {monthlyDurationOptions
                            .find((d) => Number(d.months) === numericMonths)
                            ?.label?.replace(/^\d+\s*/, "") ||
                            (numericMonths === 1
                              ? heroData?.monthlyPlanValueText?.replace(/^\d+\s*/, "") || "Month"
                              : "Months")}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label="Increase months"
                        disabled={numericMonths >= 60}
                        onClick={() => {
                          const next = Math.min(60, numericMonths + 1);
                          setMonthlyMonths(String(next));
                          setFormError("");
                        }}
                        className="turbo-month-step-btn"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="turbo-field-search">
                <button type="submit" className="turbo-search-btn w-100">
                  <span>{searchCtaText}</span><i className="fa-solid fa-arrow-right" />
                </button>
              </div>
            </div>
            {formError && <p className="turbo-form-error" role="alert">{formError}</p>}
          </form>
        </div>

        {/* 3 USP Points Below Search Form */}
        <div className="turbo-features-pills d-flex flex-wrap align-items-center justify-content-center gap-2">
          <div className="turbo-pill-item"><SiteIcon icon={heroData?.usp1Icon} fallback="ShieldCheck" size={14} /><span>{heroData?.usp1 || "Clear, simple rentals"}</span></div>
          <div className="turbo-pill-item"><SiteIcon icon={heroData?.usp2Icon} fallback="PlaneLanding" size={14} /><span>{heroData?.usp2 || "Airport handover"}</span></div>
          <div className="turbo-pill-item"><SiteIcon icon={heroData?.usp3Icon} fallback="Infinity" size={14} /><span>{heroData?.usp3 || "Monthly plans"}</span></div>
        </div>
      </div>
    </header>
  );
}
