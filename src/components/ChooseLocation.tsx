"use client";

import React from "react";
import Link from "next/link";
import SiteIcon from "@/components/SiteIcon";
import type { HomepageHubItem } from "@/types/siteSettings";

interface ChooseLocationProps {
  initialLocations?: any[];
  sectionConfig?: {
    eyebrowIcon?: string;
    eyebrow?: string;
    title?: string;
    titleHighlight?: string;
    subtitle?: string;
    ctaText?: string;
    hubs?: HomepageHubItem[];
  };
}

function buildHomepageHubCards(
  hubs?: HomepageHubItem[],
  initialLocations?: any[]
) {
  const configuredList = Array.isArray(hubs)
    ? hubs.map((hub) => {
        const city = hub.city || "";
        const isLucknow = city.toLowerCase().includes("luck");
        return {
          id: hub.id || city.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          city,
          highlight: hub.tag || "Operating Hub",
          badgeIcon: hub.badgeIcon || (isLucknow ? "MapPin" : "PlaneLanding"),
          fleetCount: hub.fleetCount || "Verified Fleet",
          desc: hub.desc || "",
          img: hub.img || `/assets/img/locations/${isLucknow ? "lucknow" : "delhi"}.jpg`,
          href: hub.href || `/cars?location=${encodeURIComponent(city)}`,
          whatsappEnabled: hub.whatsappEnabled === true && Boolean(hub.whatsappNumber?.trim()),
          whatsappLabel: hub.whatsappLabel || "WhatsApp",
          whatsappNumber: hub.whatsappNumber?.trim() || "",
          whatsappMessage:
            hub.whatsappMessage ||
            `Hi PrimeRides ${city} Hub, I would like to book a self-drive car.`,
        };
      })
    : [];

  if (!Array.isArray(initialLocations) || initialLocations.length === 0) {
    return configuredList;
  }

  const seenKeys = new Set(
    configuredList.map((item) => item.city.trim().toLowerCase())
  );
  const extraDbHubs = initialLocations
    .filter((loc) => {
      const city = String(loc.city || loc.name || "").trim().toLowerCase();
      if (!city) return false;
      for (const existing of seenKeys) {
        if (existing.includes(city) || city.includes(existing)) return false;
      }
      return true;
    })
    .map((loc) => {
      const city = String(loc.city || loc.name || "").trim();
      const isLucknow = city.toLowerCase().includes("luck");
      return {
        id: loc.slug || city.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        city,
        desc:
          loc.address ||
          `Express curbside airport delivery and 24/7 doorstep vehicle handover across ${city}.`,
        img: `/assets/img/locations/${isLucknow ? "lucknow" : "delhi"}.jpg`,
        fleetCount: "Verified Fleet",
        highlight: isLucknow ? "Express Delivery" : "Operating Hub",
        badgeIcon: isLucknow ? "MapPin" : "PlaneLanding",
        href: `/cars?location=${encodeURIComponent(loc.slug || city)}`,
        whatsappEnabled: false,
        whatsappLabel: "WhatsApp",
        whatsappNumber: "",
        whatsappMessage: `Hi PrimeRides ${city} Hub, I would like to book a self-drive car.`,
      };
    });

  return [...configuredList, ...extraDbHubs];
}

export default function ChooseLocation({ initialLocations, sectionConfig }: ChooseLocationProps) {
  const locationsList = buildHomepageHubCards(sectionConfig?.hubs, initialLocations);

  if (locationsList.length === 0) return null;

  return (
    <section className="choose-location-section position-relative overflow-hidden">
      {/* Decorative Dashed Road Journey SVG with Moving Car */}
      <div className="location-decor-path d-none position-absolute end-0 top-50 translate-middle-y">
        <svg width="220" height="260" viewBox="0 0 220 260" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M20 20C120 40 200 120 180 240"
            stroke="#c59b27"
            strokeWidth="2.5"
            strokeDasharray="6 6"
            strokeOpacity="0.45"
          />
        </svg>
        <div className="decor-mini-car">
          <div className="mini-car-icon">
            <i className="fa-solid fa-car-side" style={{ color: "#c59b27", fontSize: "20px" }}></i>
          </div>
        </div>
      </div>

      <div className="container position-relative" style={{ zIndex: 5 }}>
        {/* Section Heading */}
        <div className="text-center mb-5">
          <div className="location-pill-badge d-inline-flex align-items-center gap-2 mb-2">
            <SiteIcon icon={sectionConfig?.eyebrowIcon} fallback="MapPin" size={13} className="text-gold" />
            <span className="fw-bold">{sectionConfig?.eyebrow || "EXPLORE BY DESTINATION"}</span>
          </div>
          <h2 className="choose-location-title mb-2">
            {sectionConfig?.title || "Choose Your"}{" "}
            <span>{sectionConfig?.titleHighlight || "Location"}</span>
          </h2>
          <p className="choose-location-subtext mb-0">
            {sectionConfig?.subtitle || "Pick a city and start your self-drive journey with PrimeRides."}
          </p>
        </div>

        {/* Dynamic Location Cards */}
        <div className="row g-4 justify-content-center">
          {locationsList.map((loc) => (
            <div key={loc.id} className="col-lg-6 col-md-12">
              <div className="location-city-card d-flex flex-column flex-sm-row align-items-center">
                {/* Landmark Image */}
                <div className="location-card-img-wrap position-relative flex-shrink-0">
                  <img
                    src={loc.img}
                    alt={`${loc.city} PrimeRides Luxury Car Rental Hub`}
                    className="location-card-img"
                  />
                  <div className="location-card-tag position-absolute top-0 start-0 m-2 d-inline-flex align-items-center gap-1">
                    <SiteIcon icon={loc.badgeIcon} fallback="MapPin" size={12} />
                    <span>{loc.highlight}</span>
                  </div>
                </div>

                {/* City Details */}
                <div className="location-card-body d-flex flex-column justify-content-between flex-grow-1 w-100">
                  <div>
                    <div className="mb-2">
                      <span className="location-fleet-count d-inline-flex align-items-center gap-1">
                        <i className="fa-solid fa-car text-gold"></i> {loc.fleetCount}
                      </span>
                    </div>
                    <h3 className="location-city-name mb-1">{loc.city}</h3>
                    <p className="location-city-desc mb-3">{loc.desc}</p>
                  </div>

                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <Link
                      href={loc.href}
                      className="btn-prime d-inline-flex align-items-center justify-content-center gap-2 text-decoration-none text-nowrap"
                      style={{
                        height: "40px",
                        minHeight: "40px",
                        padding: "0 20px",
                        fontSize: "12.5px",
                        lineHeight: 1,
                        borderRadius: "30px",
                        border: "1px solid transparent",
                      }}
                    >
                      <span>{sectionConfig?.ctaText || "Explore Cars"}</span>
                      <i className="fa-solid fa-arrow-right ms-1"></i>
                    </Link>

                    {loc.whatsappEnabled && loc.whatsappNumber && (
                      <a
                        href={`https://api.whatsapp.com/send?phone=${loc.whatsappNumber.replace(/[^0-9]/g, "")}&text=${encodeURIComponent(
                          loc.whatsappMessage
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="d-inline-flex align-items-center justify-content-center gap-1.5 text-decoration-none fw-bold text-nowrap"
                        style={{
                          height: "40px",
                          minHeight: "40px",
                          padding: "0 18px",
                          fontSize: "12.5px",
                          lineHeight: 1,
                          borderRadius: "30px",
                          background: "#ecfdf5",
                          color: "#15803d",
                          border: "1px solid #bbf7d0",
                        }}
                      >
                        <i className="fa-brands fa-whatsapp" aria-hidden="true"></i>
                        <span>{loc.whatsappLabel}</span>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
