"use client";

import React, { useEffect, useMemo, useState } from "react";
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

function localDateTime(value = new Date()) {
  const localValue = new Date(value.getTime() - value.getTimezoneOffset() * 60_000);
  return localValue.toISOString().slice(0, 16);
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
  const [pickupDateTime, setPickupDateTime] = useState("");
  const [returnDateTime, setReturnDateTime] = useState("");
  const [minimumDateTime, setMinimumDateTime] = useState("");
  const [formError, setFormError] = useState("");

  useEffect(() => {
    setMinimumDateTime(localDateTime());
  }, []);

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

    if (!pickupDateTime) {
      setFormError("Please choose your start date and time.");
      return;
    }

    if (rentalMode === "daily") {
      if (!returnDateTime || new Date(returnDateTime) <= new Date(pickupDateTime)) {
        setFormError("Return date and time should be after pick-up.");
        return;
      }
    }

    const query = new URLSearchParams();
    query.set("location", citySlug || "delhi-ncr");
    query.set("plan", rentalMode);
    if (pickupLoc) query.set("pickup", pickupLoc);
    if (dropoffLoc) query.set("dropoff", dropoffLoc);
    if (pickupDateTime) query.set("startDate", pickupDateTime.split("T")[0]);
    if (rentalMode === "daily" && returnDateTime) {
      query.set("endDate", returnDateTime.split("T")[0]);
    } else if (rentalMode === "monthly" && pickupDateTime) {
      const mEnd = new Date(pickupDateTime);
      if (!isNaN(mEnd.getTime())) {
        mEnd.setDate(mEnd.getDate() + 30);
        query.set("endDate", mEnd.toISOString().split("T")[0]);
      }
    }
    router.push(`/cars?${query.toString()}`);
  };

  const mediaMode = heroData?.mediaMode || "video";
  const videoSrc = heroData?.videoUrl || "/assets/video/vroomo-car-rental-video.mp4";
  const posterSrc = heroData?.posterImage || heroData?.bgImage || "/assets/img/hero-video-poster.jpg";
  const showMonthlyMode = heroData?.enableMonthlyMode !== false;
  const searchCtaText = heroData?.searchCtaText || "Explore cars";

  return (
    <header className="turbo-hero-wrapper position-relative overflow-hidden">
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
              <p className="turbo-hero-subtext mb-4">
                {heroData?.subtext || "Premium cars for city days, weekend escapes and the long way around."}
              </p>
              <div className="turbo-features-pills d-flex flex-wrap align-items-center gap-2">
                <div className="turbo-pill-item"><SiteIcon icon={heroData?.usp1Icon} fallback="ShieldCheck" size={14} /><span>{heroData?.usp1 || "Clear, simple rentals"}</span></div>
                <div className="turbo-pill-item"><SiteIcon icon={heroData?.usp2Icon} fallback="PlaneLanding" size={14} /><span>{heroData?.usp2 || "Airport handover"}</span></div>
                <div className="turbo-pill-item"><SiteIcon icon={heroData?.usp3Icon} fallback="Infinity" size={14} /><span>{heroData?.usp3 || "Monthly plans"}</span></div>
              </div>
            </div>
          </div>
        </div>

        <div className="turbo-search-card">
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
                  <label className="turbo-input-label" htmlFor="hero-pickup-datetime">
                    <SiteIcon icon={heroData?.startDateIcon} fallback="Calendar" size={13} className="text-gold" />
                    <span>
                      {rentalMode === "monthly"
                        ? (heroData?.monthlyStartDateLabel || "Start date & time")
                        : (heroData?.startDateLabel || "Pick-up date & time")}
                    </span>
                  </label>
                  <input
                    id="hero-pickup-datetime"
                    type="datetime-local"
                    className="turbo-input"
                    value={pickupDateTime}
                    min={minimumDateTime}
                    onChange={(e) => {
                      setPickupDateTime(e.target.value);
                      setFormError("");
                      if (returnDateTime && e.target.value && returnDateTime <= e.target.value) setReturnDateTime("");
                    }}
                    required
                  />
                </div>
              </div>

              {rentalMode === "daily" ? (
                <div className="turbo-field-return">
                  <div className="turbo-input-group">
                    <label className="turbo-input-label" htmlFor="hero-return-datetime">
                      <SiteIcon icon={heroData?.returnDateIcon} fallback="Calendar" size={13} className="text-gold" />
                      <span>{heroData?.returnDateLabel || "Return date & time"}</span>
                    </label>
                    <input
                      id="hero-return-datetime"
                      type="datetime-local"
                      className="turbo-input"
                      value={returnDateTime}
                      min={pickupDateTime || minimumDateTime}
                      onChange={(e) => { setReturnDateTime(e.target.value); setFormError(""); }}
                      required
                    />
                  </div>
                </div>
              ) : (
                <div className="turbo-field-return">
                  <div className="turbo-monthly-plan-note">
                    <span className="turbo-input-label">
                      <SiteIcon icon={heroData?.monthlyPlanIcon} fallback="CalendarCheck" size={13} className="text-gold" />{" "}
                      {heroData?.planDurationLabel || "Plan duration"}
                    </span>
                    <strong>{heroData?.monthlyPlanValueText || "Monthly rental plan"}</strong>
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
      </div>
    </header>
  );
}
