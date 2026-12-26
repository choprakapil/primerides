"use client";

import React from "react";
import Link from "next/link";
import { Target, Compass, ShieldCheck, Car, MapPin } from "lucide-react";
import type { AboutConfig } from "@/types/siteSettings";

interface AboutStorySectionProps {
  about: AboutConfig;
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

  return (
    <>
      {/* Section 1: Centered Heading (Matches Other Website Sections) + Separate Left Card & Right Photo */}
      <section className="section-padding section-white py-5" id="aboutStorySection">
        <div className="container">
          {/* Standard Centered Section Heading Matching Website Sections */}
          <div className="section-header-block text-center mb-4 mb-md-5">
            <h2 className="section-title-large">
              {headline.lead ? `${headline.lead} ` : ""}
              <span>{headline.accent}</span>
            </h2>
          </div>

          {/* Separated 2-Column Editorial Narrative + Framed Showcase Image */}
          <div className="row g-4 g-lg-5 align-items-center">
            {/* Left Column: Standalone Luxury Narrative Card */}
            <div className="col-12 col-lg-6">
              <div
                className="p-4 p-sm-5 rounded-4 position-relative overflow-hidden"
                style={{
                  background: "linear-gradient(155deg, #ffffff 0%, #fcfaf3 100%)",
                  border: "1px solid #e6d7ad",
                  boxShadow: "0 18px 42px rgba(9, 14, 26, 0.06)",
                }}
              >
                <div
                  style={{
                    width: "52px",
                    height: "4px",
                    borderRadius: "999px",
                    background: "linear-gradient(90deg, #c59b27 0%, #f7d58b 100%)",
                    marginBottom: "18px",
                  }}
                />

                {about.subtitle && (
                  <p
                    className="mb-4"
                    style={{
                      fontSize: "15.5px",
                      color: "#334155",
                      lineHeight: 1.78,
                      fontWeight: 450,
                    }}
                  >
                    {about.subtitle}
                  </p>
                )}

                <div className="d-flex flex-wrap gap-2 mb-4">
                  <span
                    className="d-inline-flex align-items-center gap-1.5 px-3 py-1.5 rounded-pill"
                    style={{
                      background: "rgba(197, 155, 39, 0.1)",
                      border: "1px solid rgba(197, 155, 39, 0.28)",
                      color: "#855f13",
                      fontSize: "12px",
                      fontWeight: 600,
                    }}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> Verified Fleet
                  </span>
                  <span
                    className="d-inline-flex align-items-center gap-1.5 px-3 py-1.5 rounded-pill"
                    style={{
                      background: "rgba(197, 155, 39, 0.1)",
                      border: "1px solid rgba(197, 155, 39, 0.28)",
                      color: "#855f13",
                      fontSize: "12px",
                      fontWeight: 600,
                    }}
                  >
                    <Car className="w-3.5 h-3.5" /> Daily &amp; Monthly Plans
                  </span>
                  <span
                    className="d-inline-flex align-items-center gap-1.5 px-3 py-1.5 rounded-pill"
                    style={{
                      background: "rgba(197, 155, 39, 0.1)",
                      border: "1px solid rgba(197, 155, 39, 0.28)",
                      color: "#855f13",
                      fontSize: "12px",
                      fontWeight: 600,
                    }}
                  >
                    <MapPin className="w-3.5 h-3.5" /> Delhi NCR &amp; Lucknow
                  </span>
                </div>

                <div className="d-flex flex-wrap align-items-center gap-3 pt-1">
                  <Link
                    href="/cars"
                    className="modern-card-btn d-inline-flex align-items-center gap-2 text-decoration-none px-4"
                    style={{ width: "auto" }}
                  >
                    <span>Explore Our Fleet</span>
                    <i className="fa-solid fa-arrow-right arrow-icon" aria-hidden="true"></i>
                  </Link>
                  <Link
                    href="/contact"
                    className="btn btn-outline-secondary rounded-pill px-4 py-2 fw-semibold text-decoration-none"
                    style={{ fontSize: "13px", borderColor: "#cbd5e1", color: "#090e1a" }}
                  >
                    Contact Concierge
                  </Link>
                </div>
              </div>
            </div>

            {/* Right Column: Standalone Luxury Framed Image */}
            <div className="col-12 col-lg-6">
              <div className="position-relative p-2 p-sm-2.5 rounded-4" style={{ background: "linear-gradient(135deg, rgba(197,155,39,0.28) 0%, rgba(9,14,26,0.12) 100%)" }}>
                <div
                  className="rounded-4 overflow-hidden bg-[#090e1a]"
                  style={{
                    boxShadow: "0 22px 50px rgba(9, 14, 26, 0.16)",
                    border: "1px solid rgba(197, 155, 39, 0.45)",
                  }}
                >
                  <img
                    src={storyImg}
                    alt={about.pageTitle || "PrimeRides Luxury Fleet"}
                    className="w-100 d-block object-fit-cover"
                    style={{ height: "clamp(260px, 34vw, 390px)" }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Our Mission & Our Vision (2 Elevated Cards Only) */}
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
                      boxShadow: "0 14px 36px rgba(9, 14, 26, 0.05)",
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
