"use client";

import React from "react";
import { Users, Car, Star, Award, Target, Compass } from "lucide-react";
import SiteIcon from "@/components/SiteIcon";
import type { AboutConfig } from "@/types/siteSettings";

interface AboutStorySectionProps {
  about: AboutConfig;
}

export default function AboutStorySection({ about }: AboutStorySectionProps) {
  const stats = [
    {
      value: about.statHappy || "12,000+",
      label: "Happy Explorers",
      icon: Users,
    },
    {
      value: about.statFleet || "50+",
      label: "Luxury & 4x4 Fleet",
      icon: Car,
    },
    {
      value: about.statRating || "4.9/5",
      label: "Verified Rating",
      icon: Star,
    },
    {
      value: about.statReviews || "2,800+",
      label: "5-Star Reviews",
      icon: Award,
    },
  ];

  const values = Array.isArray(about.values) ? about.values : [];

  return (
    <section className="py-4 py-md-5 bg-white border-bottom" id="aboutStorySection">
      <div className="container">
        {/* Story Heading */}
        <div className="text-center mx-auto mb-4 mb-md-5" style={{ maxWidth: "780px" }}>
          <span className="section-subtitle-tag mb-2 d-inline-flex align-items-center gap-2">
            <SiteIcon icon={about.eyebrowIcon} fallback="Sparkles" size={13} className="text-gold" />
            <span>{about.eyebrow || "ABOUT PRIMERIDES"}</span>
          </span>
          <h2
            className="fw-bold mb-3"
            style={{
              color: "#090e1a",
              fontSize: "clamp(1.65rem, 3vw, 2.5rem)",
              lineHeight: 1.18,
              letterSpacing: "-0.02em",
            }}
          >
            {about.pageTitle || "Redefining Luxury & Self-Drive Mobility"}
          </h2>
          {about.subtitle && (
            <p className="mb-0 mx-auto" style={{ color: "#475569", fontSize: "15px", lineHeight: 1.65 }}>
              {about.subtitle}
            </p>
          )}
        </div>

        {/* PrimeRides Track Record Strip (4 KPI Cards) */}
        <div className="row g-3 g-md-4 mb-4 mb-md-5">
          {stats.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div className="col-6 col-lg-3" key={idx}>
                <div
                  className="h-100 p-3 p-sm-4 rounded-4 bg-white d-flex flex-column justify-content-between"
                  style={{
                    border: "1px solid #e6d7ad",
                    boxShadow: "0 8px 24px rgba(9, 14, 26, 0.04)",
                  }}
                >
                  <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
                    <span
                      className="d-inline-flex align-items-center justify-content-center rounded-3"
                      style={{
                        width: "40px",
                        height: "40px",
                        background: "rgba(197, 155, 39, 0.12)",
                        border: "1px solid rgba(197, 155, 39, 0.35)",
                        color: "#9a7514",
                      }}
                    >
                      <Icon className="w-5 h-5" />
                    </span>
                    <span
                      className="text-uppercase fw-bold"
                      style={{ fontSize: "10px", letterSpacing: "0.08em", color: "#94a3b8" }}
                    >
                      Track Record
                    </span>
                  </div>
                  <div>
                    <div
                      className="fw-black mb-1"
                      style={{
                        fontSize: "clamp(1.4rem, 2.2vw, 1.95rem)",
                        color: "#090e1a",
                        lineHeight: 1.1,
                      }}
                    >
                      {item.value}
                    </div>
                    <div style={{ fontSize: "13px", fontWeight: 600, color: "#64748b" }}>
                      {item.label}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Mission & Vision Split */}
        {(about.mission || about.vision) && (
          <div className="row g-3 g-md-4 mb-4 mb-md-5">
            <div className="col-12 col-lg-6">
              <div
                className="h-100 p-4 p-sm-5 rounded-4 text-white position-relative overflow-hidden"
                style={{
                  background: "linear-gradient(135deg, #090e1a 0%, #151e34 100%)",
                  border: "1px solid rgba(197, 155, 39, 0.35)",
                }}
              >
                <div className="d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill mb-3"
                  style={{
                    background: "rgba(197, 155, 39, 0.16)",
                    border: "1px solid rgba(247, 213, 139, 0.35)",
                    color: "#f7d58b",
                    fontSize: "11px",
                    fontWeight: 700,
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                  }}
                >
                  <Target className="w-3.5 h-3.5" />
                  <span>Our Mission</span>
                </div>
                <h3 className="fw-bold text-white mb-2" style={{ fontSize: "1.25rem" }}>
                  Effortless, Transparent Self-Drive Mobility
                </h3>
                <p className="mb-0" style={{ color: "#cbd5e1", fontSize: "14px", lineHeight: 1.7 }}>
                  {about.mission}
                </p>
              </div>
            </div>

            <div className="col-12 col-lg-6">
              <div
                className="h-100 p-4 p-sm-5 rounded-4 position-relative overflow-hidden"
                style={{
                  background: "linear-gradient(135deg, #fffdf7 0%, #fbf5e6 100%)",
                  border: "1px solid #e6cf8b",
                }}
              >
                <div className="d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill mb-3"
                  style={{
                    background: "#090e1a",
                    color: "#f7d58b",
                    fontSize: "11px",
                    fontWeight: 700,
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                  }}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Our Vision</span>
                </div>
                <h3 className="fw-bold mb-2" style={{ fontSize: "1.25rem", color: "#090e1a" }}>
                  North India&apos;s Most Trusted Rental Benchmark
                </h3>
                <p className="mb-0" style={{ color: "#334155", fontSize: "14px", lineHeight: 1.7 }}>
                  {about.vision}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Core Brand Values Grid */}
        {values.length > 0 && (
          <div className="row g-3 g-md-4">
            {values.map((val, idx) => (
              <div className="col-12 col-md-6 col-xl-3" key={`${val.title}-${idx}`}>
                <div
                  className="h-100 p-4 rounded-4 bg-white"
                  style={{
                    border: "1px solid #e2e8f0",
                    boxShadow: "0 6px 20px rgba(15, 23, 42, 0.03)",
                  }}
                >
                  <div
                    className="d-inline-flex align-items-center justify-content-center rounded-3 mb-3"
                    style={{
                      width: "42px",
                      height: "42px",
                      background: "linear-gradient(135deg, #090e1a 0%, #1c274c 100%)",
                      color: "#f7d58b",
                      border: "1px solid rgba(197, 155, 39, 0.45)",
                    }}
                  >
                    <SiteIcon icon={val.icon} fallback="ShieldCheck" size={19} />
                  </div>
                  <h4 className="fw-bold mb-2" style={{ fontSize: "15.5px", color: "#090e1a", lineHeight: 1.3 }}>
                    {val.title}
                  </h4>
                  <p className="mb-0" style={{ fontSize: "13px", color: "#64748b", lineHeight: 1.6 }}>
                    {val.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
