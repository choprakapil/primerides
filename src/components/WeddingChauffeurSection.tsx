"use client";

import React from "react";
import Link from "next/link";
import SiteIcon from "@/components/SiteIcon";
import { SITE_CONFIG } from "@/data/siteConfig";
import type { WeddingChauffeurConfig } from "@/types/siteSettings";

interface WeddingChauffeurSectionProps {
  sectionConfig?: WeddingChauffeurConfig;
  fallbackWhatsapp?: string;
}

export default function WeddingChauffeurSection({
  sectionConfig,
  fallbackWhatsapp,
}: WeddingChauffeurSectionProps) {
  if (sectionConfig && sectionConfig.enabled === false) {
    return null;
  }

  const eyebrow = sectionConfig?.eyebrow || "WEDDING & VIP CHAUFFEUR";
  const title = sectionConfig?.title || "Wedding & Luxury Cars";
  const titleHighlight = sectionConfig?.titleHighlight || "With Chauffeur";
  const subtitle =
    sectionConfig?.subtitle ||
    "Arrive in unmistakable grandeur. Book flagship SUVs, executive sedans, and decorated wedding convoys with trained, uniformed chauffeurs across Delhi NCR & Lucknow.";
  const bgImage = sectionConfig?.bgImage || "/assets/img/cars/11.jpg";
  const imageBadge = sectionConfig?.imageBadge || "VIP Event Concierge • Bridal Decor Ready";
  const highlights = Array.isArray(sectionConfig?.highlights) ? sectionConfig.highlights : [];
  const primaryText = sectionConfig?.primaryCtaText || "Explore Luxury Fleet";
  const primaryHref = sectionConfig?.primaryCtaHref || "/cars?category=luxury";
  const secondaryText = sectionConfig?.secondaryCtaText || "Book on WhatsApp";
  const waDigits = (
    sectionConfig?.whatsappNumber ||
    fallbackWhatsapp ||
    SITE_CONFIG.whatsappRaw
  ).replace(/[^0-9]/g, "");
  const waMsg =
    sectionConfig?.whatsappMessage ||
    "Hi PrimeRides, I want to inquire about Wedding / Luxury Cars with Chauffeur.";

  return (
    <section className="py-4 py-md-5 bg-white" id="weddingChauffeurSection">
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
              width: "420px",
              height: "320px",
              background: "radial-gradient(circle, rgba(197, 155, 39, 0.16) 0%, transparent 70%)",
            }}
          />

          <div className="row g-0 align-items-stretch position-relative">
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
                  <SiteIcon icon={sectionConfig?.eyebrowIcon} fallback="Crown" size={14} className="text-gold" />
                  <span>{eyebrow}</span>
                </span>
              </div>

              <h2
                className="fw-bold mb-2"
                style={{
                  fontSize: "clamp(1.55rem, 2.7vw, 2.25rem)",
                  color: "#ffffff",
                  lineHeight: 1.18,
                  letterSpacing: "-0.02em",
                }}
              >
                {title}{" "}
                <span
                  style={{
                    background: "linear-gradient(120deg, #f7d58b 0%, #c59b27 100%)",
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                  }}
                >
                  {titleHighlight}
                </span>
              </h2>

              <p
                className="mb-4"
                style={{
                  fontSize: "14.5px",
                  color: "rgba(226, 232, 240, 0.85)",
                  lineHeight: 1.65,
                  maxWidth: "560px",
                }}
              >
                {subtitle}
              </p>

              {highlights.length > 0 && (
                <div className="row g-2.5 mb-4">
                  {highlights.map((item, idx) => (
                    <div key={idx} className="col-sm-4">
                      <div
                        className="p-3 rounded-3 h-100 d-flex align-items-start gap-2.5"
                        style={{
                          background: "rgba(255, 255, 255, 0.05)",
                          border: "1px solid rgba(255, 255, 255, 0.12)",
                          backdropFilter: "blur(8px)",
                        }}
                      >
                        <div
                          className="rounded-2 d-flex align-items-center justify-content-center shrink-0 mt-0.5"
                          style={{
                            width: "32px",
                            height: "32px",
                            background: "rgba(197, 155, 39, 0.18)",
                            border: "1px solid rgba(197, 155, 39, 0.35)",
                            color: "#f7d58b",
                          }}
                        >
                          <SiteIcon icon={item.icon} fallback="Sparkles" size={15} />
                        </div>
                        <div className="min-w-0">
                          <div
                            className="fw-bold"
                            style={{ fontSize: "12.5px", color: "#ffffff", lineHeight: 1.3 }}
                          >
                            {item.title}
                          </div>
                          <div
                            style={{ fontSize: "11.5px", color: "rgba(148, 163, 184, 0.95)", lineHeight: 1.35 }}
                            className="mt-1"
                          >
                            {item.desc}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="d-flex flex-wrap align-items-center gap-3">
                <Link
                  href={primaryHref}
                  className="btn-prime d-inline-flex align-items-center gap-2 text-decoration-none"
                  style={{ padding: "11px 24px", fontSize: "13px", borderRadius: "999px" }}
                >
                  <span>{primaryText}</span>
                  <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                </Link>
                {waDigits && (
                  <a
                    href={`https://wa.me/${waDigits}?text=${encodeURIComponent(waMsg)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn d-inline-flex align-items-center gap-2 text-decoration-none fw-bold"
                    style={{
                      padding: "11px 22px",
                      fontSize: "13px",
                      borderRadius: "999px",
                      background: "rgba(34, 197, 94, 0.14)",
                      color: "#86efac",
                      border: "1px solid rgba(34, 197, 94, 0.4)",
                    }}
                  >
                    <i className="fa-brands fa-whatsapp fs-6" aria-hidden="true" />
                    <span>{secondaryText}</span>
                  </a>
                )}
              </div>
            </div>

            <div
              className="col-lg-5 position-relative d-flex"
              style={{ minHeight: "300px" }}
            >
              <img
                src={bgImage}
                alt={`${title} ${titleHighlight}`}
                className="w-100 h-100 object-fit-cover"
                style={{ objectFit: "cover", minHeight: "300px" }}
              />
              <div
                className="position-absolute top-0 start-0 w-100 h-100 d-none d-lg-block"
                style={{
                  background: "linear-gradient(90deg, #121c33 0%, rgba(16,25,45,0.28) 28%, rgba(9,14,26,0.12) 100%)",
                  pointerEvents: "none",
                }}
              />
              <div
                className="position-absolute top-0 start-0 w-100 h-100 d-lg-none"
                style={{
                  background: "linear-gradient(180deg, #121c33 0%, transparent 25%)",
                  pointerEvents: "none",
                }}
              />
              {imageBadge && (
                <div
                  className="position-absolute bottom-0 end-0 m-3 px-3 py-2 rounded-pill d-inline-flex align-items-center gap-2"
                  style={{
                    background: "rgba(9, 14, 26, 0.82)",
                    border: "1px solid rgba(197, 155, 39, 0.45)",
                    backdropFilter: "blur(8px)",
                    color: "#f7d58b",
                    fontSize: "11.5px",
                    fontWeight: 700,
                  }}
                >
                  <i className="fa-solid fa-crown" aria-hidden="true" />
                  <span>{imageBadge}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
