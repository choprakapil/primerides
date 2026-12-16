"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { MotionIcon } from "motion-icons-react";

interface HeroLocationOption {
  id: number;
  slug: string;
  city: string;
  name: string;
}

interface HeroSectionProps {
  heroData?: {
    badgeText?: string;
    titleLine1?: string;
    titleLine2?: string;
    subtext?: string;
    bgImage?: string;
    usp1?: string;
    usp2?: string;
    usp3?: string;
  };
  locations?: HeroLocationOption[];
}

export default function HeroSection({ heroData, locations }: HeroSectionProps) {
  const router = useRouter();
  const hasLiveLocations = Array.isArray(locations) && locations.length > 0;
  const [pickupLoc, setPickupLoc] = useState(
    hasLiveLocations ? locations[0].slug : "delhi-ncr"
  );
  const [dropoffLoc, setDropoffLoc] = useState("same");
  const [pickupDate, setPickupDate] = useState(() => {
    try {
      return new Date().toISOString().split("T")[0];
    } catch {
      return "2026-09-30";
    }
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = hasLiveLocations
      ? locations.find((l) => l.slug === pickupLoc || l.name === pickupLoc)
      : null;
    const citySlug = matched
      ? matched.slug
      : pickupLoc.toLowerCase().includes("lucknow")
      ? "lucknow"
      : pickupLoc && pickupLoc !== "doorstep"
      ? pickupLoc
      : "";
    const query = new URLSearchParams();
    if (citySlug) {
      query.set("location", citySlug);
    }
    if (pickupDate) {
      query.set("startDate", pickupDate);
    }
    router.push(`/cars${query.toString() ? `?${query.toString()}` : ""}`);
  };

  return (
    <header className="turbo-hero-wrapper position-relative overflow-hidden">
      {/* Background Banner Image with Road Highway Sketch */}
      <div
        className="turbo-hero-bg position-absolute top-0 start-0 w-100 h-100 d-none"
        style={{
          backgroundImage: `url('${heroData?.bgImage || '/assets/img/banner_1.png'}')`,
          backgroundSize: "cover",
          backgroundPosition: "center right",
          backgroundRepeat: "no-repeat",
          zIndex: 1,
        }}
      >
        {/* Soft Left Light Tint Gradient for crisp typography readability */}
        <div
          className="position-absolute top-0 start-0 w-100 h-100"
          style={{
            background:
              "linear-gradient(90deg, rgba(246, 248, 250, 0.97) 0%, rgba(246, 248, 250, 0.88) 48%, rgba(246, 248, 250, 0.25) 82%, rgba(246, 248, 250, 0) 100%)",
          }}
        />
      </div>

      <div className="container position-relative" style={{ zIndex: 10 }}>
        {/* Top Hero Row: Headline on Left, Car Image on Right */}
        <div className="row align-items-center justify-content-center g-4 mb-4 mb-lg-5">
          {/* Left Column: Heading, Subtitle & Value Pills */}
          <div className="col-xl-10 col-lg-10 col-md-12">
            <div className="turbo-hero-content pe-xl-3 text-center">
              {/* Pill / Tagline */}
              <div className="turbo-hero-badge d-inline-flex align-items-center gap-2 mb-3">
                <span className="turbo-badge-dot"></span>
                <span className="fw-bold">{heroData?.badgeText || "LUXURY & SELF-DRIVE FLEET DELHI NCR"}</span>
              </div>

              {/* Main Heading */}
              <h1 className="turbo-hero-title mb-3">
                {heroData?.titleLine1 || "Make Your Ride Easy & Fast with PrimeRides"}{" "}
                {heroData?.titleLine2 ? <span>{heroData.titleLine2}</span> : null}
              </h1>

              {/* Subtitle */}
              <p className="turbo-hero-subtext mb-4">
                {heroData?.subtext || "Verified luxury sedans, 4x4 SUVs, and self-drive or chauffeur-driven vehicles stationed across Delhi NCR & Lucknow."}
              </p>

              {/* Quick Value Highlights */}
              <div className="turbo-features-pills d-flex flex-wrap align-items-center gap-3 justify-content-center">
                <div className="turbo-pill-item">
                  <i className="fa-solid fa-shield-halved text-gold me-2"></i>
                  <span>{heroData?.usp1 || "Refundable Security Deposit"}</span>
                </div>
                <div className="turbo-pill-item">
                  <i className="fa-solid fa-plane-arrival text-gold me-2"></i>
                  <span>{heroData?.usp2 || "Airport & Doorstep Handover"}</span>
                </div>
                <div className="turbo-pill-item">
                  <i className="fa-solid fa-infinity text-gold me-2"></i>
                  <span>{heroData?.usp3 || "Flexible KM Packages"}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Prominent Luxury Car Image */}
          <div className="col-xl-5 col-lg-5 col-md-12 text-center text-lg-end d-none">
            <div className="turbo-car-showcase position-relative">
              <div className="turbo-car-img-box" style={{ marginLeft: "0", width: "100%", maxWidth: "600px" }}>
                <img
                  src="/assets/img/car.png"
                  alt="PrimeRides Luxury Car"
                  className="img-fluid turbo-car-img"
                  style={{ transform: "scale(1.05)" }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Hero Search Bar: Centered Across Bottom */}
        <div className="row justify-content-center">
          <div className="col-12 col-xl-11">
            <div className="turbo-search-card">
              <form onSubmit={handleSearch}>
                <div className="row g-3 align-items-end">
                  {/* Where You From (Pickup) */}
                  <div className="col-lg-3 col-md-6 col-12">
                    <div className="turbo-input-group">
                      <label htmlFor="hero-pickup-location" className="turbo-input-label">
                        <MotionIcon name="MapPin" animation="pulse" trigger="always" size={13} color="#c59b27" />
                        <span>Where you from</span>
                      </label>
                      <select
                        id="hero-pickup-location"
                        aria-label="Pick up Location"
                        className="turbo-select"
                        value={pickupLoc}
                        onChange={(e) => setPickupLoc(e.target.value)}
                      >
                        {hasLiveLocations ? (
                          <>
                            {locations.map((loc) => (
                              <option key={loc.id} value={loc.slug}>
                                {loc.city} — {loc.name}
                              </option>
                            ))}
                            <option value="doorstep">Doorstep Delivery (All Active Hubs)</option>
                          </>
                        ) : (
                          <>
                            <option value="delhi-ncr">Delhi - IGI Airport Terminal 3</option>
                            <option value="lucknow">Lucknow - Chaudhary Charan Singh Airport</option>
                            <option value="lucknow">Lucknow - Gomti Nagar Hub</option>
                            <option value="doorstep">Doorstep Delivery</option>
                          </>
                        )}
                      </select>
                    </div>
                  </div>

                  {/* Where You Go (Drop-off) */}
                  <div className="col-lg-3 col-md-6 col-12">
                    <div className="turbo-input-group">
                      <label htmlFor="hero-dropoff-location" className="turbo-input-label">
                        <MotionIcon name="Navigation" animation="nudge" trigger="always" size={13} color="#c59b27" />
                        <span>Where you go</span>
                      </label>
                      <select
                        id="hero-dropoff-location"
                        aria-label="Drop off Location"
                        className="turbo-select"
                        value={dropoffLoc}
                        onChange={(e) => setDropoffLoc(e.target.value)}
                      >
                        <option value="same">Same as Pickup Location</option>
                        {hasLiveLocations ? (
                          locations.map((loc) => (
                            <option key={loc.id} value={loc.slug}>
                              {loc.city} — {loc.name}
                            </option>
                          ))
                        ) : (
                          <>
                            <option value="delhi-ncr">Delhi NCR Hub</option>
                            <option value="lucknow">Lucknow Hub</option>
                          </>
                        )}
                        <option value="outstation">Outstation Trip Return</option>
                      </select>
                    </div>
                  </div>

                  {/* Choose Dates */}
                  <div className="col-lg-4 col-md-6 col-12">
                    <div className="turbo-input-group">
                      <label htmlFor="hero-pickup-date" className="turbo-input-label">
                        <MotionIcon name="Calendar" animation="pulse" trigger="always" size={13} color="#c59b27" />
                        <span>Choose Dates</span>
                      </label>
                      <input
                        id="hero-pickup-date"
                        aria-label="Pickup Date"
                        type="date"
                        className="turbo-input"
                        value={pickupDate}
                        onChange={(e) => setPickupDate(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Search Button */}
                  <div className="col-lg-2 col-md-6 col-12">
                    <button type="submit" className="turbo-search-btn w-100">
                      <span>Search</span>
                      <i className="fa-solid fa-arrow-right ms-1"></i>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
