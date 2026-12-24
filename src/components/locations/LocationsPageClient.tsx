"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { SITE_CONFIG } from "@/data/siteConfig";
import PageHeader from "@/components/PageHeader";
import SiteIcon from "@/components/SiteIcon";
import {
  DEFAULT_LOCATIONS_PAGE_CMS_CONFIG,
  LocationsPageCmsConfig,
} from "@/types/siteSettings";

export interface DbLocationItem {
  id: number;
  name: string;
  city: string;
  address?: string | null;
  slug: string;
}

interface LocationsPageClientProps {
  dbLocations?: DbLocationItem[];
  cmsConfig?: LocationsPageCmsConfig;
  pageConfig?: {
    title?: string;
    breadcrumb?: string;
  };
}

export default function LocationsPageClient({
  dbLocations,
  cmsConfig,
  pageConfig,
}: LocationsPageClientProps) {
  const [settings, setSettings] = useState({
    phone: SITE_CONFIG.phone,
    whatsappRaw: SITE_CONFIG.whatsappRaw,
    addresses: SITE_CONFIG.addresses,
  });

  const resolvedCms = cmsConfig || DEFAULT_LOCATIONS_PAGE_CMS_CONFIG;

  useEffect(() => {
    fetch("/api/v1/cms/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.success && json.data?.site) {
          setSettings((prev) => ({
            ...prev,
            ...json.data.site,
          }));
        }
      })
      .catch((err) => console.error("Error loading settings in locations:", err));
  }, []);

  const stripWaDigits = (
    resolvedCms.whatsappNumber ||
    settings.whatsappRaw ||
    "919045301702"
  ).replace(/[^0-9]/g, "");

  const locationsList = React.useMemo(() => {
    const list = Array.isArray(dbLocations) ? dbLocations : [];
    const metaMap = resolvedCms.hubMetaBySlug || {};
    return list.map((dbLoc) => {
      const lowerSlug = (dbLoc.slug || "").toLowerCase();
      const lowerCity = (dbLoc.city || dbLoc.name || "").toLowerCase();
      const matchedKey =
        Object.keys(metaMap).find(
          (k) =>
            k.toLowerCase() === lowerSlug ||
            (k.includes("luck") && lowerCity.includes("luck")) ||
            (k.includes("delhi") && (lowerCity.includes("delhi") || lowerCity.includes("ncr")))
        ) || "";
      const meta = metaMap[lowerSlug] || metaMap[matchedKey] || {};
      const isLucknow = lowerCity.includes("luck") || lowerSlug.includes("luck");

      return {
        id: dbLoc.id,
        slug: dbLoc.slug || `hub-${dbLoc.id}`,
        name: dbLoc.city || dbLoc.name,
        hubTitle: dbLoc.name,
        image:
          meta.image ||
          (isLucknow ? "/assets/img/locations/lucknow.jpg" : "/assets/img/locations/delhi.jpg"),
        tagLabel: meta.tagLabel || (isLucknow ? "Express Delivery" : "Airport Terminal 3 Hub"),
        tagIcon: meta.tagIcon || (isLucknow ? "MapPin" : "PlaneLanding"),
        fleetBadgeText: meta.fleetBadgeText || "Verified Fleet",
        subtext:
          meta.subtext ||
          dbLoc.address ||
          `Express doorstep delivery and airport curbside pickup across ${dbLoc.city || dbLoc.name}.`,
        hubPoints:
          Array.isArray(meta.hubPoints) && meta.hubPoints.length > 0
            ? meta.hubPoints
            : [dbLoc.name, `${dbLoc.city} Airport Desk`].filter(Boolean),
        exploreBtnText: meta.exploreBtnText || "Explore Cars",
        whatsappBtnText: meta.whatsappBtnText || "Concierge",
        whatsappNumber: meta.whatsappNumber || stripWaDigits,
      };
    });
  }, [dbLocations, resolvedCms.hubMetaBySlug, stripWaDigits]);

  const assist = resolvedCms.assistanceSection || DEFAULT_LOCATIONS_PAGE_CMS_CONFIG.assistanceSection;

  return (
    <>
      <PageHeader
        title={pageConfig?.title || "Delhi NCR & Lucknow Mobility Networks"}
        breadcrumb={pageConfig?.breadcrumb || "Airport Hubs & Locations"}
      />

      {/* Quick Action Sub-Strip */}
      <section className="py-4 md:py-5" style={{ background: "#0b1120", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
        <div className="container">
          <div className="d-flex flex-column flex-lg-row align-items-start align-items-lg-center justify-content-between gap-3">
            <div className="d-flex align-items-start align-items-sm-center gap-2 text-white-50 fs-14">
              <i className="fa-solid fa-clock text-warning mt-1 mt-sm-0 flex-shrink-0"></i>
              <span>{resolvedCms.stripText}</span>
            </div>
            <div className="d-flex flex-wrap align-items-center gap-2 flex-shrink-0">
              <Link
                href={resolvedCms.primaryButtonHref || "/cars"}
                className="btn-prime d-inline-flex align-items-center gap-2 rounded-3 text-decoration-none text-nowrap"
                style={{ padding: "9px 16px", fontSize: "12.5px", lineHeight: 1.2, whiteSpace: "nowrap" }}
              >
                <span>{resolvedCms.primaryButtonText || "Browse Live Fleet"}</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
              <a
                href={`https://api.whatsapp.com/send?phone=${stripWaDigits}&text=Hi%20PrimeRides,%20I%20need%20a%20car%20rental%20delivery%20inquiry`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-outline-light d-inline-flex align-items-center gap-2 rounded-3 text-decoration-none text-nowrap"
                style={{ padding: "9px 16px", fontSize: "12.5px", lineHeight: 1.2, whiteSpace: "nowrap" }}
              >
                <i className="fa-brands fa-whatsapp text-success flex-shrink-0"></i>
                <span>{resolvedCms.secondaryButtonText || "WhatsApp Concierge"}</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Locations Grid — Live Design */}
      <section className="py-10 sm:py-12 lg:py-16" style={{ background: "#f8fafc" }}>
        <div className="container">
          {locationsList.length === 0 ? (
            <div className="text-center py-5 px-4 bg-white rounded-4 border text-muted">
              {resolvedCms.emptyStateText || "No active operating locations are currently published."}
            </div>
          ) : (
            <div className="row g-4">
              {locationsList.map((loc) => {
                const cardWaDigits = (loc.whatsappNumber || stripWaDigits).replace(/[^0-9]/g, "");
                return (
                  <div key={loc.id} className="col-lg-6 col-md-12">
                    <div className="location-city-card d-flex flex-column flex-sm-row align-items-center h-100">
                      <div className="location-card-img-wrap position-relative flex-shrink-0">
                        <img
                          src={loc.image}
                          alt={`${loc.name} PrimeRides Luxury Car Rental Hub`}
                          className="location-card-img"
                        />
                        <div className="location-card-tag position-absolute top-0 start-0 m-2 d-inline-flex align-items-center gap-1.5">
                          <SiteIcon icon={loc.tagIcon} fallback="MapPin" size={12} />
                          <span>{loc.tagLabel}</span>
                        </div>
                      </div>

                      <div className="location-card-body d-flex flex-column justify-content-between flex-grow-1 w-100 p-4">
                        <div>
                          <div className="d-flex justify-content-between align-items-start mb-1">
                            <h3 className="location-city-name mb-0">{loc.name}</h3>
                            <span className="location-fleet-count">
                              <i className="fa-solid fa-car me-1 text-gold"></i> {loc.fleetBadgeText}
                            </span>
                          </div>
                          <p className="location-city-desc mb-2">{loc.subtext}</p>

                          {loc.hubPoints.length > 0 && (
                            <div className="d-flex flex-wrap gap-1.5 mb-3">
                              {loc.hubPoints.slice(0, 4).map((hub: string, zIdx: number) => (
                                <span
                                  key={zIdx}
                                  className="badge bg-light text-secondary border rounded-pill px-2.5 py-1"
                                  style={{ fontSize: "11px", fontWeight: 500 }}
                                >
                                  <i className="fa-solid fa-location-dot text-warning me-1"></i>
                                  {hub}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="d-flex flex-wrap align-items-center gap-2 mt-auto pt-2">
                          <Link
                            href={`/cars?location=${encodeURIComponent(loc.name)}`}
                            className="btn-prime d-inline-flex align-items-center justify-content-center gap-2 text-decoration-none text-nowrap"
                            style={{
                              height: "40px",
                              minHeight: "40px",
                              padding: "0 20px",
                              fontSize: "12.5px",
                              lineHeight: 1,
                              borderRadius: "30px",
                              border: "1px solid transparent",
                              whiteSpace: "nowrap",
                            }}
                          >
                            <span>{loc.exploreBtnText}</span>
                            <i className="fa-solid fa-arrow-right ms-1"></i>
                          </Link>
                          <a
                            href={`https://api.whatsapp.com/send?phone=${cardWaDigits}&text=Hi%20PrimeRides,%20I%20need%20a%20car%20in%20${encodeURIComponent(loc.name)}`}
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
                              whiteSpace: "nowrap",
                            }}
                          >
                            <i className="fa-brands fa-whatsapp text-success"></i>
                            <span>{loc.whatsappBtnText}</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Operational Assistance Section (100% Dynamic) */}
          <div
            className="mt-10 sm:mt-12 lg:mt-14 p-4 sm:p-8 lg:p-10 bg-white border border-slate-200"
            style={{
              borderRadius: "20px",
              boxShadow: "0 10px 25px -5px rgba(0,0,0,0.05)",
            }}
          >
            <div className="row g-4 g-lg-5 align-items-start align-items-lg-center">
              <div className="col-lg-5">
                {assist.badge && (
                  <span className="badge bg-primary-subtle text-primary text-uppercase px-3 py-2 fw-bold mb-3 d-inline-block">
                    {assist.badge}
                  </span>
                )}
                <h3 className="mb-3" style={{ fontSize: "clamp(22px, 3vw, 28px)", fontWeight: 800, color: "#0f172a", lineHeight: 1.3 }}>
                  {assist.title}
                </h3>
                <p className="mb-4" style={{ color: "#64748b", fontSize: "14.5px", lineHeight: 1.7 }}>
                  {assist.description}
                </p>
                <div className="d-flex flex-column gap-3">
                  {(assist.bullets || []).map((bullet, bIdx) => (
                    <div key={bIdx} className="d-flex align-items-start gap-3">
                      <div className="flex-shrink-0" style={{ width: "34px", height: "34px", borderRadius: "50%", background: "#ecfdf5", color: "#059669", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "bold", marginTop: "2px" }}>
                        ✓
                      </div>
                      <span style={{ fontSize: "14px", fontWeight: 600, color: "#334155", lineHeight: 1.5 }}>
                        {bullet}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="col-lg-7">
                <div className="row g-3">
                  {(assist.faqCards || []).map((card, cIdx) => (
                    <div key={cIdx} className="col-sm-6">
                      <div className="h-100 p-4" style={{ background: "#f8fafc", borderRadius: "14px", border: "1px solid #e2e8f0" }}>
                        <h5 className="mb-2" style={{ fontSize: "15.5px", fontWeight: 700, color: "#0f172a" }}>
                          {card.question}
                        </h5>
                        <p className="m-0" style={{ fontSize: "13px", color: "#64748b", lineHeight: 1.6 }}>
                          {card.answer}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
