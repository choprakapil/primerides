"use client";

import React from "react";
import { Target, Compass } from "lucide-react";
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
      {/* Section 1: Left Heading & Paragraph + Right Image (Homepage Showcase Design) */}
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
              {/* Left Column: Heading & Paragraph */}
              <div className="col-lg-6 p-4 p-md-5 d-flex flex-column justify-content-center">
                <h2
                  className="fw-bold mb-3"
                  style={{
                    fontSize: "clamp(1.65rem, 2.9vw, 2.45rem)",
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
                    className="mb-0"
                    style={{
                      fontSize: "15px",
                      color: "rgba(226, 232, 240, 0.88)",
                      lineHeight: 1.72,
                      maxWidth: "560px",
                    }}
                  >
                    {about.subtitle}
                  </p>
                )}
              </div>

              {/* Right Column: Luxury Story Image */}
              <div className="col-lg-6 position-relative" style={{ minHeight: "290px" }}>
                <img
                  src={storyImg}
                  alt={about.pageTitle || "PrimeRides Luxury Fleet"}
                  className="w-100 h-100 object-fit-cover d-block"
                  style={{ minHeight: "290px", maxHeight: "420px" }}
                />
                <div
                  className="position-absolute top-0 start-0 w-100 h-100 pointer-events-none"
                  style={{
                    background:
                      "linear-gradient(90deg, rgba(9, 14, 26, 0.45) 0%, rgba(9, 14, 26, 0.08) 45%, rgba(9, 14, 26, 0.15) 100%)",
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Our Mission & Our Vision (2 Clean Cards) */}
      {(about.mission || about.vision) && (
        <section className="pb-4 pb-md-5 bg-white" id="aboutMissionVisionSection">
          <div className="container">
            <div className="row g-3 g-md-4">
              {about.mission && (
                <div className="col-12 col-lg-6">
                  <div
                    className="h-100 p-4 p-md-5 rounded-4 position-relative overflow-hidden"
                    style={{
                      background: "linear-gradient(135deg, #fffdf7 0%, #fbf7e9 100%)",
                      border: "1px solid #e6d7ad",
                      boxShadow: "0 12px 32px rgba(9, 14, 26, 0.05)",
                    }}
                  >
                    <div className="d-flex align-items-center gap-3 mb-3">
                      <span
                        className="d-inline-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
                        style={{
                          width: "46px",
                          height: "46px",
                          background: "#090e1a",
                          border: "1px solid rgba(197, 155, 39, 0.4)",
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
                    <p
                      className="mb-0"
                      style={{ color: "#334155", fontSize: "14.5px", lineHeight: 1.7 }}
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
                      background: "linear-gradient(130deg, #090e1a 0%, #111b31 100%)",
                      border: "1px solid rgba(197, 155, 39, 0.38)",
                      boxShadow: "0 14px 36px rgba(9, 14, 26, 0.14)",
                    }}
                  >
                    <div className="d-flex align-items-center gap-3 mb-3">
                      <span
                        className="d-inline-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
                        style={{
                          width: "46px",
                          height: "46px",
                          background: "rgba(197, 155, 39, 0.16)",
                          border: "1px solid rgba(247, 213, 139, 0.38)",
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
                    <p
                      className="mb-0"
                      style={{ color: "rgba(226, 232, 240, 0.88)", fontSize: "14.5px", lineHeight: 1.7 }}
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
