"use client";

import React from "react";
import SiteIcon from "@/components/SiteIcon";
import FactsCounterSection from "@/components/FactsCounterSection";
import HowItWorksSection from "@/components/HowItWorksSection";

interface AboutSectionProps {
  fleetCount?: number;
  cityCount?: number;
  sectionConfig?: {
    eyebrowIcon?: string;
    eyebrow?: string;
    title?: string;
    titleHighlight?: string;
    subtitle?: string;
    ratingValue?: string;
    ratingCaption?: string;
    ratingImage?: string;
    benefits?: { icon: string; title: string; desc: string }[];
    facts?: { value: number; decimals: number; suffix: string; label: string }[];
    processEyebrowIcon?: string;
    processEyebrow?: string;
    processTitle?: string;
    processTitleHighlight?: string;
    processSteps?: { number: string; icon: string; title: string; description: string }[];
  };
}

export default function AboutSection({
  fleetCount = 21,
  cityCount = 2,
  sectionConfig,
}: AboutSectionProps) {
  const benefits = Array.isArray(sectionConfig?.benefits) ? sectionConfig.benefits : [];

  return (
    <section className="easy-about-section position-relative overflow-hidden" id="aboutSection">
      <div className="container position-relative">
        <div className="easy-about-heading d-flex flex-column flex-lg-row align-items-lg-end justify-content-between">
          <div className="easy-about-intro">
            <span className="section-subtitle-tag mb-2 d-inline-flex align-items-center gap-2">
              <SiteIcon icon={sectionConfig?.eyebrowIcon} fallback="Sparkles" size={13} className="text-gold" />
              {sectionConfig?.eyebrow || "The PrimeRides Advantage"}
            </span>
            <h2 className="easy-about-title mb-2">
              {sectionConfig?.title || "Why Drivers Prefer"}{" "}
              <span>{sectionConfig?.titleHighlight || "PrimeRides"}</span>
            </h2>
            <p className="easy-about-desc mb-0">
              {sectionConfig?.subtitle || "Straightforward rentals, dependable cars, and support for every trip."}
            </p>
          </div>

          <div className="easy-about-actions">
            <div className="easy-about-rating">
              <img
                src={sectionConfig?.ratingImage || "/assets/img/cars/1.jpg"}
                alt="PrimeRides Luxury Fleet Vehicles"
              />
              <div>
                <strong><span className="star-gold">★</span> {sectionConfig?.ratingValue || "4.9 / 5"}</strong>
                <span>{sectionConfig?.ratingCaption || "10,000+ happy explorers"}</span>
              </div>
            </div>
          </div>
        </div>

        {benefits.length > 0 && (
          <div className="easy-benefits-grid">
            {benefits.map((item, idx) => (
              <div key={`${item.title}-${idx}`} className="easy-benefit-item">
                <div className="easy-benefit-icon" style={{ color: "#c59b27" }}>
                  <SiteIcon icon={item.icon} fallback="ShieldCheck" size={18} className="text-gold" />
                </div>
                <div className="easy-benefit-copy">
                  <h3 className="easy-benefit-title">{item.title}</h3>
                  <p className="easy-benefit-desc">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        )}
        <FactsCounterSection
          fleetCount={fleetCount}
          cityCount={cityCount}
          facts={sectionConfig?.facts}
          embedded
        />

      </div>
      <HowItWorksSection
        eyebrowIcon={sectionConfig?.processEyebrowIcon}
        eyebrow={sectionConfig?.processEyebrow}
        title={sectionConfig?.processTitle}
        titleHighlight={sectionConfig?.processTitleHighlight}
        steps={sectionConfig?.processSteps}
      />
    </section>
  );
}
