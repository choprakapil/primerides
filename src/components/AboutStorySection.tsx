"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Target, Compass, MapPin, Clock, Calendar, ArrowRight } from "lucide-react";
import type { AboutConfig } from "@/types/siteSettings";

interface LocationOption {
  id: number;
  slug: string;
  city: string;
  name: string;
}

interface AboutStorySectionProps {
  about: AboutConfig;
  locations?: LocationOption[];
}

function splitHeadlineHighlight(title: string): { lead: string; accent: string } {
  const clean = (title || "Redefining Luxury & Self-Drive Mobility").trim();
  const words = clean.split(/\s+/);
  if (words.length <= 2) {
    return { lead: words.slice(0, -1).join(" "), accent: words[words.length - 1] || "" };
  }
  const splitAt = Math.max(1, words.length - 2);
  return {
    lead: words.slice(0, splitAt).join(" "),
    accent: words.slice(splitAt).join(" "),
  };
}

export default function AboutStorySection({ about, locations = [] }: AboutStorySectionProps) {
  const [selectedPlan, setSelectedPlan] = useState<"daily" | "monthly">("daily");
  const [selectedCitySlug, setSelectedCitySlug] = useState<string>("all");
  const [activeCard, setActiveCard] = useState<"mission" | "vision" | null>(null);

  const cityTabs = useMemo(() => {
    const items = [{ slug: "all", label: "All Hubs" }];
    const seen = new Set<string>(["all"]);
    for (const loc of locations) {
      const cityLabel = (loc.city || loc.name || "").trim();
      const slug = (loc.slug || cityLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-")).trim();
      if (cityLabel && slug && !seen.has(slug)) {
        seen.add(slug);
        items.push({ slug, label: cityLabel });
      }
    }
    return items;
  }, [locations]);

  const activeCity = cityTabs.find((c) => c.slug === selectedCitySlug) || cityTabs[0];

  const fleetHref = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedCitySlug !== "all") params.set("location", selectedCitySlug);
    params.set("plan", selectedPlan);
    return `/cars?${params.toString()}`;
  }, [selectedCitySlug, selectedPlan]);

  const ctaLabel = useMemo(() => {
    const cityPart = selectedCitySlug === "all" ? "" : `${activeCity.label} `;
    const planPart = selectedPlan === "monthly" ? "Monthly " : "";
    return `Explore ${cityPart}${planPart}Fleet`;
  }, [selectedCitySlug, selectedPlan, activeCity.label]);

  const headline = splitHeadlineHighlight(
    about.pageTitle || "Redefining Luxury & Self-Drive Mobility"
  );
  const storyImg = about.storyImage?.trim() || "/assets/img/cars/11.jpg";

  return (
    <>
      {/* Section 1: Centered Theme Heading + Separated Interactive Left Panel & Right Framed Image */}
      <section className="section-padding section-white py-5" id="aboutStorySection">
        <div className="container">
          {/* Standard Centered Website Section Heading */}
          <div className="section-header-block text-center mb-4 mb-md-5">
            <h2 className="section-title-large">
              {headline.lead ? `${headline.lead} ` : ""}
              <span>{headline.accent}</span>
            </h2>
          </div>

          <div className="row g-4 g-lg-5 align-items-center">
            {/* Left Column: Standalone Interactive Theme Card */}
            <div className="col-12 col-lg-6">
              <div
                className="modern-car-card p-4 p-sm-5 d-flex flex-column justify-content-between gap-4"
                style={{
                  borderRadius: "22px",
                  background: "linear-gradient(160deg, #ffffff 0%, #fcfaf3 100%)",
                  border: "1px solid #e6d7ad",
                  boxShadow: "0 18px 44px rgba(9, 14, 26, 0.06)",
                }}
              >
                {/* Interactive Plan Toggle Row (Homepage Hero Pill Style) */}
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-3 border-bottom border-slate-200/80">
                  <div
                    className="d-inline-flex align-items-center p-1 rounded-pill"
                    role="group"
                    aria-label="Choose rental mode"
                    style={{ background: "#090e1a", border: "1px solid rgba(197, 155, 39, 0.35)" }}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedPlan("daily")}
                      className="d-inline-flex align-items-center gap-1.5 rounded-pill px-3 py-1.5 fw-bold border-0 transition-all"
                      style={{
                        fontSize: "12px",
                        cursor: "pointer",
                        background: selectedPlan === "daily" ? "#ffffff" : "transparent",
                        color: selectedPlan === "daily" ? "#090e1a" : "#cbd5e1",
                      }}
                    >
                      <Clock className="w-3.5 h-3.5 text-[#c59b27]" />
                      <span>Daily KM</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPlan("monthly")}
                      className="d-inline-flex align-items-center gap-1.5 rounded-pill px-3 py-1.5 fw-bold border-0 transition-all"
                      style={{
                        fontSize: "12px",
                        cursor: "pointer",
                        background: selectedPlan === "monthly" ? "#ffffff" : "transparent",
                        color: selectedPlan === "monthly" ? "#090e1a" : "#cbd5e1",
                      }}
                    >
                      <Calendar className="w-3.5 h-3.5 text-[#c59b27]" />
                      <span>Monthly</span>
                    </button>
                  </div>

                  {/* Interactive City Hub Pills */}
                  {cityTabs.length > 1 && (
                    <div className="d-flex flex-wrap align-items-center gap-1.5" role="group" aria-label="Select city hub">
                      {cityTabs.map((city) => {
                        const isActive = selectedCitySlug === city.slug;
                        return (
                          <button
                            key={city.slug}
                            type="button"
                            onClick={() => setSelectedCitySlug(city.slug)}
                            className="d-inline-flex align-items-center gap-1 rounded-pill px-2.5 py-1 fw-semibold transition-all"
                            style={{
                              fontSize: "11.5px",
                              cursor: "pointer",
                              background: isActive ? "rgba(197, 155, 39, 0.16)" : "#ffffff",
                              border: isActive ? "1px solid #c59b27" : "1px solid #e2e8f0",
                              color: isActive ? "#855f13" : "#475569",
                            }}
                          >
                            <MapPin className="w-3 h-3 text-[#c59b27]" />
                            <span>{city.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Narrative Paragraph with Luxury Gold Accent Rule */}
                {about.subtitle && (
                  <div
                    className="ps-3 ps-sm-4 py-1"
                    style={{ borderLeft: "3px solid #c59b27" }}
                  >
                    <p
                      className="mb-0"
                      style={{
                        fontSize: "15.5px",
                        color: "#1e293b",
                        lineHeight: 1.8,
                        fontWeight: 450,
                      }}
                    >
                      {about.subtitle}
                    </p>
                  </div>
                )}

                {/* Dynamic Interactive Action Footer */}
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 pt-2">
                  <Link
                    href={fleetHref}
                    className="modern-card-btn d-inline-flex align-items-center gap-2 text-decoration-none px-4"
                    style={{ width: "auto" }}
                  >
                    <span>{ctaLabel}</span>
                    <ArrowRight className="w-4 h-4 arrow-icon" />
                  </Link>

                  <Link
                    href="/contact"
                    className="btn btn-outline-secondary rounded-pill px-4 py-2 fw-semibold text-decoration-none"
                    style={{
                      fontSize: "13px",
                      borderColor: "#cbd5e1",
                      color: "#090e1a",
                      background: "#ffffff",
                    }}
                  >
                    Contact Concierge
                  </Link>
                </div>
              </div>
            </div>

            {/* Right Column: Standalone Luxury Gold-Framed Photo (Not Merged) */}
            <div className="col-12 col-lg-6">
              <div
                className="modern-car-card p-2 p-sm-2.5 rounded-4"
                style={{
                  background: "linear-gradient(135deg, rgba(197, 155, 39, 0.28) 0%, rgba(9, 14, 26, 0.1) 100%)",
                  border: "1px solid rgba(197, 155, 39, 0.42)",
                  boxShadow: "0 22px 52px rgba(9, 14, 26, 0.14)",
                }}
              >
                <div
                  className="modern-car-img-box rounded-4 overflow-hidden bg-[#090e1a]"
                  style={{ height: "clamp(280px, 36vw, 400px)" }}
                >
                  <img
                    src={storyImg}
                    alt={about.pageTitle || "PrimeRides Luxury Fleet"}
                    className="modern-car-img w-100 h-100 d-block object-fit-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Our Mission & Our Vision (2 Interactive Elevated Cards Only) */}
      {(about.mission || about.vision) && (
        <section
          className="py-5"
          id="aboutMissionVisionSection"
          style={{
            background: "linear-gradient(180deg, #faf8f2 0%, #ffffff 100%)",
            borderTop: "1px solid #eef2f6",
            borderBottom: "1px solid #eef2f6",
          }}
        >
          <div className="container">
            <div className="row g-4">
              {about.mission && (
                <div className="col-12 col-lg-6">
                  <div
                    onMouseEnter={() => setActiveCard("mission")}
                    onMouseLeave={() => setActiveCard(null)}
                    className="h-100 p-4 p-md-5 rounded-4 position-relative overflow-hidden bg-white"
                    style={{
                      border: activeCard === "mission" ? "1px solid #c59b27" : "1px solid #e6d7ad",
                      boxShadow:
                        activeCard === "mission"
                          ? "0 20px 44px rgba(197, 155, 39, 0.14)"
                          : "0 12px 32px rgba(9, 14, 26, 0.05)",
                      transform: activeCard === "mission" ? "translateY(-4px)" : "translateY(0)",
                      transition: "all 0.25s ease",
                    }}
                  >
                    <div
                      style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        right: 0,
                        height: "4px",
                        background: "linear-gradient(90deg, #c59b27 0%, #f7d58b 100%)",
                      }}
                    />
                    <div className="d-flex align-items-center justify-content-between gap-3 mb-3">
                      <div className="d-flex align-items-center gap-3">
                        <span
                          className="d-inline-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
                          style={{
                            width: "48px",
                            height: "48px",
                            background: "#090e1a",
                            border: "1px solid rgba(197, 155, 39, 0.45)",
                            color: "#f7d58b",
                          }}
                        >
                          <Target className="w-5 h-5" />
                        </span>
                        <h3
                          className="fw-bold mb-0"
                          style={{ fontSize: "1.35rem", color: "#090e1a", letterSpacing: "-0.01em" }}
                        >
                          Our Mission
                        </h3>
                      </div>
                      <span
                        className="fw-bold"
                        style={{
                          fontSize: "28px",
                          lineHeight: 1,
                          color: "rgba(197, 155, 39, 0.25)",
                          fontFamily: "'Outfit', sans-serif",
                        }}
                      >
                        01
                      </span>
                    </div>
                    <p
                      className="mb-0"
                      style={{ color: "#475569", fontSize: "14.5px", lineHeight: 1.75 }}
                    >
                      {about.mission}
                    </p>
                  </div>
                </div>
              )}

              {about.vision && (
                <div className="col-12 col-lg-6">
                  <div
                    onMouseEnter={() => setActiveCard("vision")}
                    onMouseLeave={() => setActiveCard(null)}
                    className="h-100 p-4 p-md-5 rounded-4 position-relative overflow-hidden"
                    style={{
                      background: "linear-gradient(135deg, #090e1a 0%, #121c33 100%)",
                      border: activeCard === "vision" ? "1px solid #f7d58b" : "1px solid rgba(197, 155, 39, 0.42)",
                      boxShadow:
                        activeCard === "vision"
                          ? "0 22px 48px rgba(9, 14, 26, 0.24)"
                          : "0 16px 40px rgba(9, 14, 26, 0.14)",
                      transform: activeCard === "vision" ? "translateY(-4px)" : "translateY(0)",
                      transition: "all 0.25s ease",
                    }}
                  >
                    <div
                      style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        right: 0,
                        height: "4px",
                        background: "linear-gradient(90deg, #f7d58b 0%, #c59b27 100%)",
                      }}
                    />
                    <div className="d-flex align-items-center justify-content-between gap-3 mb-3">
                      <div className="d-flex align-items-center gap-3">
                        <span
                          className="d-inline-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
                          style={{
                            width: "48px",
                            height: "48px",
                            background: "rgba(197, 155, 39, 0.16)",
                            border: "1px solid rgba(247, 213, 139, 0.4)",
                            color: "#f7d58b",
                          }}
                        >
                          <Compass className="w-5 h-5" />
                        </span>
                        <h3
                          className="fw-bold mb-0 text-white"
                          style={{ fontSize: "1.35rem", letterSpacing: "-0.01em" }}
                        >
                          Our Vision
                        </h3>
                      </div>
                      <span
                        className="fw-bold"
                        style={{
                          fontSize: "28px",
                          lineHeight: 1,
                          color: "rgba(247, 213, 139, 0.22)",
                          fontFamily: "'Outfit', sans-serif",
                        }}
                      >
                        02
                      </span>
                    </div>
                    <p
                      className="mb-0"
                      style={{ color: "rgba(226, 232, 240, 0.9)", fontSize: "14.5px", lineHeight: 1.75 }}
                    >
                      {about.vision}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
