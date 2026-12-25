"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import SiteIcon from "@/components/SiteIcon";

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
  };
}

type PlaceOption = { value: string; label: string };
type CityGroup = {
  slug: string;
  label: string;
  pickup: PlaceOption[];
  drop: PlaceOption[];
};

const KNOWN_CITY_STOPS: Record<string, { pickup: PlaceOption[]; drop: PlaceOption[] }> = {
  "delhi-ncr": {
    pickup: [
      { value: "Delhi - IGI Airport Terminal 3 (Arrivals Gate)", label: "IGI Airport · Terminal 3" },
      { value: "Delhi - IGI Airport Terminal 1 & 2", label: "IGI Airport · Terminal 1 & 2" },
      { value: "Delhi - Aerocity Hub", label: "Delhi Aerocity" },
      { value: "Gurugram - Cyber City & Golf Course Rd", label: "Gurugram Cyber City" },
      { value: "Noida - Sector 18 & Metro Hub", label: "Noida Sector 18" },
      { value: "Doorstep Handover (Home / Hotel)", label: "Doorstep delivery" },
    ],
    drop: [
      { value: "Delhi - IGI Airport Terminal 3", label: "IGI Airport · Terminal 3" },
      { value: "Delhi - IGI Airport T1 & 2", label: "IGI Airport · Terminal 1 & 2" },
      { value: "Delhi - Aerocity Hub", label: "Delhi Aerocity" },
      { value: "Gurugram - Cyber City", label: "Gurugram Cyber City" },
      { value: "Noida - Sector 18", label: "Noida Sector 18" },
      { value: "Outstation Trip (Himachal / Uttarakhand)", label: "Outstation / Hills" },
      { value: "Same as Pickup Location", label: "Same as pickup" },
    ],
  },
  lucknow: {
    pickup: [
      { value: "Lucknow - CCS Airport", label: "CCS Airport" },
      { value: "Lucknow - Gomti Nagar Hub", label: "Gomti Nagar" },
      { value: "Lucknow - Hazratganj", label: "Hazratganj" },
      { value: "Lucknow - Doorstep Handover", label: "Doorstep delivery" },
    ],
    drop: [
      { value: "Lucknow - CCS Airport", label: "CCS Airport" },
      { value: "Lucknow - Gomti Nagar Hub", label: "Gomti Nagar" },
      { value: "Lucknow - Hazratganj", label: "Hazratganj" },
      { value: "Lucknow - Outstation Trip", label: "Outstation" },
      { value: "Same as Pickup Location", label: "Same as pickup" },
    ],
  },
};

function buildCityGroups(locations?: LocationRow[]): CityGroup[] {
  if (!Array.isArray(locations) || locations.length === 0) {
    return [
      { slug: "delhi-ncr", label: "Delhi NCR", ...KNOWN_CITY_STOPS["delhi-ncr"] },
      { slug: "lucknow", label: "Lucknow", ...KNOWN_CITY_STOPS.lucknow },
    ];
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
    const label = isDelhiGroup ? "Delhi NCR" : cityTitle;

    if (!byKey.has(slug)) {
      const preset = KNOWN_CITY_STOPS[slug];
      if (preset) {
        byKey.set(slug, {
          slug,
          label,
          pickup: [...preset.pickup],
          drop: [...preset.drop],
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
    } else if (!KNOWN_CITY_STOPS[slug]) {
      const existing = byKey.get(slug)!;
      if (loc.name && !existing.pickup.some((p) => p.label === loc.name)) {
        existing.pickup.unshift({ value: `${loc.name}${loc.address ? ` (${loc.address})` : ""}`, label: loc.name });
        existing.drop.unshift({ value: loc.name, label: loc.name });
      }
    }
  }

  return Array.from(byKey.values());
}

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => {
  const hh = String(h).padStart(2, "0");
  const period = h >= 12 ? "PM" : "AM";
  const displayHour = h % 12 === 0 ? 12 : h % 12;
  return { value: `${hh}:00`, label: `${displayHour}:00 ${period}` };
});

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
  const hourOpt = HOUR_OPTIONS.find((h) => h.value === hourVal);
  const hourText = hourOpt ? hourOpt.label : hourVal;
  return `${d} ${months[m - 1] || ""} · ${hourText}`;
}

export default function HeroSection({ heroData, initialLocations }: HeroSectionProps) {
  const router = useRouter();
  const cityGroups = useMemo(() => buildCityGroups(initialLocations), [initialLocations]);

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
  const [monthlyMonths, setMonthlyMonths] = useState("1");
  const [minimumDate, setMinimumDate] = useState("");
  const [formError, setFormError] = useState("");
  const [activePopover, setActivePopover] = useState<"pickup" | "return" | null>(null);
  const searchCardRef = useRef<HTMLDivElement | null>(null);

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
                        <input
                          id="hero-pickup-date"
                          type="date"
                          className="turbo-input"
                          value={pickupDate}
                          min={minimumDate}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPickupDate(val);
                            setFormError("");
                            if (returnDate && val && returnDate < val) setReturnDate("");
                          }}
                        />
                      </div>
                      <div className="mb-2">
                        <span className="d-block text-uppercase fw-bold mb-1.5" style={{ fontSize: "10px", color: "#64748b", letterSpacing: "0.06em" }}>
                          Pick-up Hour (Hourly Only)
                        </span>
                        <div className="turbo-picker-hours-grid">
                          {HOUR_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => {
                                setPickupHour(opt.value);
                                setFormError("");
                                if (pickupDate) setActivePopover(null);
                              }}
                              className={`turbo-picker-hour-btn ${pickupHour === opt.value ? "active" : ""}`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="d-flex justify-content-end pt-1">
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
                          <input
                            id="hero-return-date"
                            type="date"
                            className="turbo-input"
                            value={returnDate}
                            min={pickupDate || minimumDate}
                            onChange={(e) => {
                              setReturnDate(e.target.value);
                              setFormError("");
                            }}
                          />
                        </div>
                        <div className="mb-2">
                          <span className="d-block text-uppercase fw-bold mb-1.5" style={{ fontSize: "10px", color: "#64748b", letterSpacing: "0.06em" }}>
                            Return Hour (Hourly Only)
                          </span>
                          <div className="turbo-picker-hours-grid">
                            {HOUR_OPTIONS.map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => {
                                  setReturnHour(opt.value);
                                  setFormError("");
                                  if (returnDate) setActivePopover(null);
                                }}
                                className={`turbo-picker-hour-btn ${returnHour === opt.value ? "active" : ""}`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="d-flex justify-content-end pt-1">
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
                      <span>{heroData?.planDurationLabel || "Plan duration"}</span>
                    </label>
                    <select
                      id="hero-monthly-duration"
                      className="turbo-select"
                      value={monthlyMonths}
                      onChange={(e) => { setMonthlyMonths(e.target.value); setFormError(""); }}
                    >
                      <option value="1">1 Month</option>
                      <option value="2">2 Months</option>
                      <option value="3">3 Months</option>
                      <option value="6">6 Months</option>
                      <option value="12">12 Months</option>
                    </select>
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
