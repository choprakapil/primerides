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
  const headline = splitHeadlineHighlight(
    about.pageTitle || "Redefining Luxury & Self-Drive Mobility"
  );

  return (
    <section className="py-5 bg-white" id="aboutStorySection">
      <div className="container">
        {/* Story Heading — Matches Website Section Header Block */}
        <div className="section-header-block text-center mb-4 mb-md-5">
          <span className="section-subtitle-tag d-inline-flex align-items-center gap-2">
            <SiteIcon icon={about.eyebrowIcon} fallback="Sparkles" size={13} className="text-gold" />
            <span>{about.eyebrow || "ABOUT PRIMERIDES"}</span>
          </span>
          <h2 className="section-title-large">
            {headline.lead ? `${headline.lead} ` : ""}
            <span>{headline.accent}</span>
          </h2>
          {about.subtitle && <p>{about.subtitle}</p>}
        </div>

        {/* PrimeRides Track Record Strip — Unified Luxury Bar Matching .home-facts-stats */}
        <div className="home-facts-stats mb-4 mb-md-5" aria-label="PrimeRides Track Record">
          {stats.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div className="home-fact" key={`${item.label}-${idx}`}>
                <span className="home-fact-icon" aria-hidden="true">
                  <Icon className="w-4.5 h-4.5" />
                </span>
                <div className="home-fact-copy">
                  <div
                    className="home-fact-value"
                    style={{ fontSize: "clamp(26px, 2.8vw, 38px)", lineHeight: 1.05 }}
                  >
                    {item.value}
                  </div>
                  <p className="home-fact-label">{item.label}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Mission & Vision Cards — Matching .home-process-card Theme Aesthetic */}
        {(about.mission || about.vision) && (
          <div className="row g-3 g-md-4 mb-4 mb-md-5">
            <div className="col-12 col-lg-6">
              <article
                className="home-process-card h-100"
                style={{ minHeight: "215px", padding: "28px 26px" }}
              >
                <span className="home-process-icon" aria-hidden="true">
                  <Target className="w-5 h-5" />
                </span>
                <span
                  className="text-uppercase fw-bold mb-1"
                  style={{ color: "#f7d58b", fontSize: "11px", letterSpacing: "0.1em" }}
                >
                  Our Mission
                </span>
                <h3 style={{ maxWidth: "100%", fontSize: "21px", marginBottom: "10px" }}>
                  Effortless, Transparent Self-Drive Mobility
                </h3>
                <p style={{ maxWidth: "100%", color: "#cbd5e1", fontSize: "14px" }}>
                  {about.mission}
                </p>
                <span className="home-process-number" aria-hidden="true">
                  01
                </span>
              </article>
            </div>

            <div className="col-12 col-lg-6">
              <article
                className="home-process-card h-100"
                style={{
                  minHeight: "215px",
                  padding: "28px 26px",
                  background: "linear-gradient(135deg, #fffdf7 0%, #fbf7e9 100%)",
                  border: "1px solid #e6d7ad",
                }}
              >
                <span
                  className="home-process-icon"
                  style={{
                    background: "#090e1a",
                    color: "#f7d58b",
                    borderColor: "rgba(197, 155, 39, 0.35)",
                  }}
                  aria-hidden="true"
                >
                  <Compass className="w-5 h-5" />
                </span>
                <span
                  className="text-uppercase fw-bold mb-1"
                  style={{ color: "#a87e14", fontSize: "11px", letterSpacing: "0.1em" }}
                >
                  Our Vision
                </span>
                <h3
                  style={{
                    maxWidth: "100%",
                    fontSize: "21px",
                    marginBottom: "10px",
                    color: "#090e1a",
                  }}
                >
                  North India&apos;s Most Trusted Rental Benchmark
                </h3>
                <p style={{ maxWidth: "100%", color: "#475569", fontSize: "14px" }}>
                  {about.vision}
                </p>
                <span
                  className="home-process-number"
                  style={{ WebkitTextStroke: "1px rgba(197, 155, 39, 0.35)" }}
                  aria-hidden="true"
                >
                  02
                </span>
              </article>
            </div>
          </div>
        )}

        {/* Core Brand Values — Unified Grid Matching .easy-benefits-grid */}
        {values.length > 0 && (
          <div
            className="easy-benefits-grid"
            style={{
              background: "#ffffff",
              boxShadow: "0 10px 26px rgba(9, 14, 26, 0.06)",
            }}
          >
            {values.map((val, idx) => (
              <div
                className="easy-benefit-item flex-column align-items-start justify-content-start gap-2.5"
                key={`${val.title}-${idx}`}
                style={{ padding: "22px 20px", background: "#ffffff" }}
              >
                <div className="easy-benefit-icon">
                  <SiteIcon icon={val.icon} fallback="ShieldCheck" size={19} className="text-gold" />
                </div>
                <div className="easy-benefit-copy">
                  <h4 className="easy-benefit-title" style={{ fontSize: "14.5px", color: "#090e1a" }}>
                    {val.title}
                  </h4>
                  <p className="easy-benefit-desc" style={{ color: "#475569", fontSize: "12.5px" }}>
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
