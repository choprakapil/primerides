"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Phone, Target, Compass, Check } from "lucide-react";
import { DEFAULT_ABOUT_CONFIG, type AboutConfig } from "@/types/siteSettings";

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

export default function AboutStorySection({ about }: AboutStorySectionProps) {
  const headline = splitHeadlineHighlight(
    about.pageTitle || "Redefining Luxury & Self-Drive Mobility"
  );
  const storyImg = about.storyImage?.trim() || "/assets/img/cars/11.jpg";
  const highlights =
    Array.isArray(about.storyHighlights) && about.storyHighlights.length > 0
      ? about.storyHighlights.filter((h) => typeof h === "string" && h.trim())
      : DEFAULT_ABOUT_CONFIG.storyHighlights || [];

  return (
    <>
      {/* Section 1: Clean Left Narrative (No Box, No Yellow Lines, Check Bullets + CTAs) & Equal-Height Right Full Image */}
      <section className="section-padding section-white py-4 py-md-5" id="aboutStorySection">
        <div className="container">
          <div className="row g-4 g-lg-5 align-items-stretch">
            {/* Left Column: Clean Canvas Text + Checkmark Highlights + Bottom CTAs (Equal Height to Right Image) */}
            <div className="col-12 col-lg-6 d-flex">
              <div className="w-100 d-flex flex-column justify-content-between py-1 pe-lg-3">
                <div>
                  <h2
                    className="section-title-large text-start mb-3"
                    style={{ fontSize: "clamp(1.75rem, 2.9vw, 2.45rem)", lineHeight: 1.18 }}
                  >
                    {headline.lead ? `${headline.lead} ` : ""}
                    <span>{headline.accent}</span>
                  </h2>

                  {about.subtitle && (
                    <p
                      className="mb-4"
                      style={{
                        fontSize: "15px",
                        color: "#475569",
                        lineHeight: 1.75,
                      }}
                    >
                      {about.subtitle}
                    </p>
                  )}

                  {highlights.length > 0 && (
                    <ul className="list-unstyled d-flex flex-column gap-2.5 mb-4">
                      {highlights.map((point, idx) => (
                        <li
                          key={idx}
                          className="d-flex align-items-start gap-2.5"
                          style={{ fontSize: "14px", color: "#1e293b", lineHeight: 1.55, fontWeight: 500 }}
                        >
                          <span
                            className="d-inline-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
                            style={{
                              width: "22px",
                              height: "22px",
                              marginTop: "1px",
                              background: "rgba(197, 155, 39, 0.14)",
                              border: "1px solid rgba(197, 155, 39, 0.45)",
                              color: "#9a7514",
                            }}
                            aria-hidden="true"
                          >
                            <Check className="w-3.5 h-3.5" strokeWidth={2.75} />
                          </span>
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Bottom Action Buttons (Exact Same Height & Width) */}
                <div className="d-flex flex-wrap align-items-center gap-3 pt-2">
                  <Link
                    href="/cars"
                    className="modern-card-btn d-inline-flex align-items-center justify-content-center gap-2 text-decoration-none"
                    style={{
                      minWidth: "172px",
                      height: "44px",
                      padding: "0 22px",
                      fontSize: "13.5px",
                      fontWeight: 700,
                      borderRadius: "999px",
                      lineHeight: 1,
                      boxSizing: "border-box",
                    }}
                  >
                    <span>Explore Fleet</span>
                    <ArrowRight className="w-4 h-4 arrow-icon" />
                  </Link>

                  <Link
                    href="/contact"
                    className="d-inline-flex align-items-center justify-content-center gap-2 text-decoration-none transition-all"
                    style={{
                      minWidth: "172px",
                      height: "44px",
                      padding: "0 22px",
                      fontSize: "13.5px",
                      fontWeight: 700,
                      borderRadius: "999px",
                      lineHeight: 1,
                      boxSizing: "border-box",
                      background: "#090e1a",
                      color: "#f7d58b",
                      border: "1px solid rgba(197, 155, 39, 0.45)",
                      boxShadow: "0 4px 14px rgba(9, 14, 26, 0.18)",
                    }}
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Contact Us</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* Right Column: Full-Bleed Equal-Height Luxury Image */}
            <div className="col-12 col-lg-6 d-flex">
              <div
                className="w-100 h-100 rounded-4 overflow-hidden position-relative group"
                style={{
                  minHeight: "340px",
                  border: "1px solid rgba(197, 155, 39, 0.35)",
                  boxShadow: "0 20px 48px rgba(9, 14, 26, 0.12)",
                  background: "#090e1a",
                }}
              >
                <img
                  src={storyImg}
                  alt={about.pageTitle || "PrimeRides Luxury Fleet"}
                  className="w-100 h-100 d-block object-fit-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  style={{ minHeight: "340px" }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Our Mission & Our Vision (Unchanged) */}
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
                    className="h-100 p-4 p-md-5 rounded-4 position-relative overflow-hidden bg-white"
                    style={{
                      border: "1px solid #e6d7ad",
                      boxShadow: "0 12px 32px rgba(9, 14, 26, 0.05)",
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
                    className="h-100 p-4 p-md-5 rounded-4 position-relative overflow-hidden"
                    style={{
                      background: "linear-gradient(135deg, #090e1a 0%, #121c33 100%)",
                      border: "1px solid rgba(197, 155, 39, 0.42)",
                      boxShadow: "0 16px 40px rgba(9, 14, 26, 0.14)",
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
