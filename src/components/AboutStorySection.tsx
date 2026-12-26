"use client";

import React from "react";
import { Users, Car, Star, Award, Target, Compass } from "lucide-react";
import SiteIcon from "@/components/SiteIcon";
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
  const stats = [
    {
      value: about.statHappy || "12,000+",
      label: "Happy Explorers",
      sub: "Verified Trips",
      icon: Users,
    },
    {
      value: about.statFleet || "50+",
      label: "Luxury & 4x4 Fleet",
      sub: "Company Maintained",
      icon: Car,
    },
    {
      value: about.statRating || "4.9/5",
      label: "Verified Rating",
      sub: "Customer Love",
      icon: Star,
    },
    {
      value: about.statReviews || "2,800+",
      label: "5-Star Reviews",
      sub: "Delhi NCR & Lucknow",
      icon: Award,
    },
  ];

  const values = Array.isArray(about.values) ? about.values : [];
  const headline = splitHeadlineHighlight(
    about.pageTitle || "Redefining Luxury & Self-Drive Mobility"
  );

  return (
    <>
      {/* 1. Signature Midnight Obsidian & Gold Showcase Card (Inspired by Homepage Wedding Showcase) */}
      <section className="py-4 py-md-5 bg-white" id="aboutStorySection">
        <div className="container">
          <div
            className="overflow-hidden position-relative"
            style={{
              borderRadius: "24px",
              background: "linear-gradient(130deg, #090e1a 0%, #10192d 55%, #16223b 100%)",
              border: "1px solid rgba(197, 155, 39, 0.42)",
              boxShadow: "0 20px 50px -16px rgba(9, 14, 26, 0.35)",
            }}
          >
            {/* Ambient Luxury Gold Glow */}
            <div
              className="position-absolute top-0 start-0 pointer-events-none"
              style={{
                width: "440px",
                height: "340px",
                background: "radial-gradient(circle, rgba(197, 155, 39, 0.16) 0%, transparent 70%)",
              }}
            />

            <div className="row g-0 align-items-stretch position-relative">
              {/* Left Column: Brand Story + Mission & Vision Frosted Cards */}
              <div className="col-lg-7 p-4 p-md-5 d-flex flex-column justify-content-center">
                <div className="mb-3">
                  <span
                    className="d-inline-flex align-items-center gap-2 text-uppercase fw-bold"
                    style={{
                      fontSize: "11px",
                      letterSpacing: "1.4px",
                      padding: "6px 14px",
                      borderRadius: "999px",
                      color: "#f7d58b",
                      background: "rgba(197, 155, 39, 0.14)",
                      border: "1px solid rgba(197, 155, 39, 0.38)",
                    }}
                  >
                    <SiteIcon icon={about.eyebrowIcon} fallback="Sparkles" size={14} className="text-gold" />
                    <span>{about.eyebrow || "ABOUT PRIMERIDES"}</span>
                  </span>
                </div>

                <h2
                  className="fw-bold mb-2"
                  style={{
                    fontSize: "clamp(1.6rem, 2.8vw, 2.35rem)",
                    color: "#ffffff",
                    lineHeight: 1.18,
                    letterSpacing: "-0.02em",
                  }}
                >
                  {headline.lead ? `${headline.lead} ` : ""}
                  <span
                    style={{
                      background: "linear-gradient(120deg, #f7d58b 0%, #c59b27 100%)",
                      WebkitBackgroundClip: "text",
                      WebkitTextFillColor: "transparent",
                    }}
                  >
                    {headline.accent}
                  </span>
                </h2>

                {about.subtitle && (
                  <p
                    className="mb-4"
                    style={{
                      fontSize: "14.5px",
                      color: "rgba(226, 232, 240, 0.85)",
                      lineHeight: 1.65,
                      maxWidth: "580px",
                    }}
                  >
                    {about.subtitle}
                  </p>
                )}

                {/* Unified Frosted Glass Cards for Mission & Vision */}
                {(about.mission || about.vision) && (
                  <div className="row g-3">
                    {about.mission && (
                      <div className="col-sm-6">
                        <div
                          className="p-3.5 rounded-4 h-100 d-flex flex-column gap-2"
                          style={{
                            background: "rgba(255, 255, 255, 0.05)",
                            border: "1px solid rgba(255, 255, 255, 0.12)",
                            backdropFilter: "blur(8px)",
                          }}
                        >
                          <div className="d-flex align-items-center gap-2">
                            <span
                              className="d-inline-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
                              style={{
                                width: "32px",
                                height: "32px",
                                background: "rgba(197, 155, 39, 0.16)",
                                border: "1px solid rgba(247, 213, 139, 0.35)",
                                color: "#f7d58b",
                              }}
                            >
                              <Target className="w-4 h-4" />
                            </span>
                            <span
                              className="fw-bold text-uppercase"
                              style={{ color: "#f7d58b", fontSize: "11px", letterSpacing: "0.08em" }}
                            >
                              Our Mission
                            </span>
                          </div>
                          <p
                            className="mb-0"
                            style={{ color: "rgba(226, 232, 240, 0.85)", fontSize: "12.8px", lineHeight: 1.58 }}
                          >
                            {about.mission}
                          </p>
                        </div>
                      </div>
                    )}

                    {about.vision && (
                      <div className="col-sm-6">
                        <div
                          className="p-3.5 rounded-4 h-100 d-flex flex-column gap-2"
                          style={{
                            background: "rgba(255, 255, 255, 0.05)",
                            border: "1px solid rgba(255, 255, 255, 0.12)",
                            backdropFilter: "blur(8px)",
                          }}
                        >
                          <div className="d-flex align-items-center gap-2">
                            <span
                              className="d-inline-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
                              style={{
                                width: "32px",
                                height: "32px",
                                background: "rgba(197, 155, 39, 0.16)",
                                border: "1px solid rgba(247, 213, 139, 0.35)",
                                color: "#f7d58b",
                              }}
                            >
                              <Compass className="w-4 h-4" />
                            </span>
                            <span
                              className="fw-bold text-uppercase"
                              style={{ color: "#f7d58b", fontSize: "11px", letterSpacing: "0.08em" }}
                            >
                              Our Vision
                            </span>
                          </div>
                          <p
                            className="mb-0"
                            style={{ color: "rgba(226, 232, 240, 0.85)", fontSize: "12.8px", lineHeight: 1.58 }}
                          >
                            {about.vision}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Column: Track Record 2x2 Gold Bento Grid */}
              <div
                className="col-lg-5 p-4 p-md-5 d-flex flex-column justify-content-center"
                style={{
                  background: "rgba(255, 255, 255, 0.03)",
                  borderLeft: "1px solid rgba(197, 155, 39, 0.22)",
                }}
              >
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <span
                    className="text-uppercase fw-bold"
                    style={{ color: "#f7d58b", fontSize: "11px", letterSpacing: "1.3px" }}
                  >
                    PrimeRides Track Record
                  </span>
                  <span
                    className="px-2.5 py-1 rounded-pill fw-semibold"
                    style={{
                      fontSize: "10.5px",
                      color: "#cbd5e1",
                      background: "rgba(255, 255, 255, 0.07)",
                      border: "1px solid rgba(255, 255, 255, 0.12)",
                    }}
                  >
                    Verified Milestones
                  </span>
                </div>

                <div className="row g-3">
                  {stats.map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <div className="col-6" key={`${item.label}-${idx}`}>
                        <div
                          className="p-3 p-sm-3.5 rounded-4 h-100 d-flex flex-column justify-content-between"
                          style={{
                            background: "linear-gradient(155deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.02) 100%)",
                            border: "1px solid rgba(197, 155, 39, 0.26)",
                          }}
                        >
                          <div className="d-flex align-items-center justify-content-between mb-2">
                            <span
                              className="d-inline-flex align-items-center justify-content-center rounded-3"
                              style={{
                                width: "36px",
                                height: "36px",
                                background: "rgba(197, 155, 39, 0.15)",
                                border: "1px solid rgba(247, 213, 139, 0.32)",
                                color: "#f7d58b",
                              }}
                            >
                              <Icon className="w-4 h-4" />
                            </span>
                          </div>
                          <div>
                            <div
                              className="fw-black mb-0.5"
                              style={{
                                fontSize: "clamp(1.35rem, 2.2vw, 1.85rem)",
                                lineHeight: 1.1,
                                background: "linear-gradient(120deg, #ffffff 0%, #f7d58b 100%)",
                                WebkitBackgroundClip: "text",
                                WebkitTextFillColor: "transparent",
                              }}
                            >
                              {item.value}
                            </div>
                            <div className="fw-bold text-white" style={{ fontSize: "12.5px", lineHeight: 1.3 }}>
                              {item.label}
                            </div>
                            <div style={{ fontSize: "10.5px", color: "rgba(203, 213, 225, 0.72)", marginTop: "2px" }}>
                              {item.sub}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Core Brand Values Strip (Inspired by Homepage TrustBar Section) */}
      {values.length > 0 && (
        <section
          className="trustbar-section section-alt"
          style={{
            paddingTop: "40px",
            paddingBottom: "46px",
            borderTop: "1px solid #e2e8f0",
            borderBottom: "1px solid #e2e8f0",
            backgroundColor: "#f8fafc",
          }}
        >
          <div className="container">
            <div className="row g-3 g-md-4">
              {values.map((val, idx) => (
                <div key={`${val.title}-${idx}`} className="col-lg-3 col-md-6">
                  <div
                    className="trust-item d-flex align-items-start gap-3 p-3.5 rounded-4 h-100"
                    style={{
                      background: "#ffffff",
                      border: "1px solid rgba(226, 232, 240, 0.9)",
                      boxShadow: "0 4px 16px rgba(0, 0, 0, 0.025)",
                    }}
                  >
                    <div
                      style={{
                        width: "46px",
                        height: "46px",
                        borderRadius: "13px",
                        background: "rgba(197, 155, 39, 0.12)",
                        border: "1px solid rgba(197, 155, 39, 0.25)",
                        color: "#c59b27",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <SiteIcon icon={val.icon} fallback="ShieldCheck" size={20} className="text-gold" />
                    </div>
                    <div>
                      <h6 className="mb-1 fw-bold" style={{ color: "var(--text-heading, #090e1a)", fontSize: "14.5px" }}>
                        {val.title}
                      </h6>
                      <p className="mb-0 text-muted" style={{ fontSize: "12.5px", lineHeight: 1.48 }}>
                        {val.description}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
