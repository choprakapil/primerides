"use client";

import React from "react";
import { MotionIcon } from "motion-icons-react";
import type { AboutConfig } from "@/types/siteSettings";

interface AboutSectionProps {
  aboutConfig?: AboutConfig;
}

const DEFAULT_BENEFITS = [
    {
      icon: "ShieldCheck",
      title: "100% Refundable Deposit",
      desc: "Clear security deposit terms released after trip & toll reconciliation.",
    },
    {
      icon: "Plane",
      title: "Airport & Hub Delivery",
      desc: "Direct handover at IGI T1, T2 & T3 arrivals or doorstep pickup.",
    },
    {
      icon: "Gauge",
      title: "Flexible KM Packages",
      desc: "Choose 300 km, 450 km, 600 km, or 5,000 km monthly plans.",
    },
    {
      icon: "Wrench",
      title: "Pre-Trip Inspected Fleet",
      desc: "Mechanical, safety, and hygiene inspection before every booking.",
    },
    {
      icon: "MapPin",
      title: "Convenient Pickup",
      desc: "Choose a pickup point that works for your journey.",
    },
    {
      icon: "Calendar",
      title: "Flexible Trip Dates",
      desc: "Plan your rental around your travel schedule.",
    },
    {
      icon: "CreditCard",
      title: "Clear Rental Details",
      desc: "Review your booking and rental terms upfront.",
    },
    {
      icon: "Headphones",
      title: "Booking Assistance",
      desc: "Get help with questions about your reservation.",
    },
];

export default function AboutSection({ aboutConfig }: AboutSectionProps = {}) {
  const benefits = aboutConfig?.values?.length
    ? aboutConfig.values.map((value) => ({
        icon: value.icon || "Sparkles",
        title: value.title,
        desc: value.description,
      }))
    : DEFAULT_BENEFITS;

  return (
    <section className="easy-about-section position-relative overflow-hidden" id="aboutSection">
      <div className="container position-relative">
        <div className="easy-about-heading d-flex flex-column flex-lg-row align-items-lg-end justify-content-between">
          <div className="easy-about-intro">
              <span className="section-subtitle-tag mb-2">
               <MotionIcon name="Sparkles" size={13} color="#c59b27" />
              {aboutConfig?.eyebrow || "The PrimeRides Advantage"}
              </span>
            <h2 className="easy-about-title mb-2">
              {aboutConfig?.pageTitle || "Why Drivers Prefer PrimeRides"}
            </h2>
            <p className="easy-about-desc mb-0">
              {aboutConfig?.subtitle || "Straightforward rentals, dependable cars, and support for every trip."}
            </p>
          </div>

          {aboutConfig?.statRating || aboutConfig?.statHappy ? (
            <div className="easy-about-actions">
              <div className="easy-about-rating">
                <img src="/assets/img/cars/1.jpg" alt="PrimeRides Luxury Fleet Vehicles" />
                <div>
                  <strong><span className="star-gold">★</span> {aboutConfig?.statRating || "Verified"}</strong>
                  <span>{aboutConfig?.statHappy || "Customer Reviews"}</span>
                </div>
              </div>
            </div>
          ) : null}
          </div>

          <div className="easy-benefits-grid">
          {benefits.map((item) => (
            <div key={item.title} className="easy-benefit-item">
              <div className="easy-benefit-icon">
                <MotionIcon name={item.icon as any} size={18} color="#c59b27" />
              </div>
              <div className="easy-benefit-copy">
                <h3 className="easy-benefit-title">{item.title}</h3>
                <p className="easy-benefit-desc">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {aboutConfig && (
          <div className="about-cms-details mt-4">
            <div className="row g-3">
              {[["Mission", aboutConfig.mission], ["Vision", aboutConfig.vision]].map(([title, text]) => (
                <div className="col-12 col-lg-6" key={title}>
                  <article className="about-cms-panel h-100">
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </article>
                </div>
              ))}
            </div>
            <div className="about-cms-stats mt-3" aria-label="PrimeRides at a glance">
              {[
                ["Happy explorers", aboutConfig.statHappy],
                ["Fleet vehicles", aboutConfig.statFleet],
                ["Average rating", aboutConfig.statRating],
                ["Reviews", aboutConfig.statReviews],
              ].map(([label, value]) => (
                <div className="about-cms-stat" key={label}>
                  <strong>{value}</strong>
                  <span>{label}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
