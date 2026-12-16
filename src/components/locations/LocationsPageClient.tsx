"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { LOCATIONS_DATA } from "@/data/locations";
import { SITE_CONFIG } from "@/data/siteConfig";
import PageHeader from "@/components/PageHeader";

export interface DbLocationItem {
  id: number;
  name: string;
  city: string;
  address?: string | null;
  slug: string;
  cars?: Array<{ name: string; fleet_count: number }>;
}

interface LocationsPageClientProps {
  dbLocations?: DbLocationItem[];
}

export default function LocationsPageClient({ dbLocations }: LocationsPageClientProps) {
  const [settings, setSettings] = useState({
    phone: SITE_CONFIG.phone,
    whatsappRaw: SITE_CONFIG.whatsappRaw,
    addresses: SITE_CONFIG.addresses,
  });

  // Dynamically resolve locations from MySQL database with rich presentation fallbacks
  const locationsList = React.useMemo(() => {
    if (Array.isArray(dbLocations) && dbLocations.length > 0) {
      return dbLocations.map((dbLoc) => {
        const staticMatch = LOCATIONS_DATA.find(
          (loc) =>
            loc.id.toLowerCase() === dbLoc.slug.toLowerCase() ||
            loc.name.toLowerCase().includes(dbLoc.city.toLowerCase()) ||
            dbLoc.name.toLowerCase().includes(loc.name.toLowerCase())
        );

        const stationedModels =
          Array.isArray(dbLoc.cars) && dbLoc.cars.length > 0
            ? dbLoc.cars.map((c) => c.name).slice(0, 4)
            : null;
        const unitCount = Array.isArray(dbLoc.cars)
          ? dbLoc.cars.reduce((sum, c) => sum + Number(c.fleet_count || 1), 0)
          : null;

        if (staticMatch) {
          return {
            ...staticMatch,
            id: dbLoc.slug || staticMatch.id,
            name: dbLoc.city || dbLoc.name || staticMatch.name,
            landmark: dbLoc.address || staticMatch.landmark,
            ...(unitCount !== null
              ? { badge: `${unitCount} ${unitCount === 1 ? "Vehicle" : "Vehicles"} Stationed` }
              : {}),
            ...(stationedModels ? { popularCars: stationedModels } : {}),
          };
        }

        return {
          id: dbLoc.slug || `hub-${dbLoc.id}`,
          name: dbLoc.city || dbLoc.name,
          tag: `${dbLoc.city} Mobility Hub`,
          badge:
            unitCount !== null
              ? `${unitCount} ${unitCount === 1 ? "Vehicle" : "Vehicles"} Stationed`
              : "Active Station",
          popular: true,
          image: "/assets/img/locations/delhi.jpg",
          landmark: dbLoc.address || `${dbLoc.name}, ${dbLoc.city}`,
          heading: `Self-Drive & Chauffeur Car Rental in ${dbLoc.city}`,
          subtext: `Express doorstep delivery and airport curbside pickup across ${dbLoc.city} and surrounding hubs.`,
          deliveryTime: "Scheduled Airport & Doorstep Handover",
          hubs: [dbLoc.name, `${dbLoc.city} Airport Desk`],
          popularCars: stationedModels || ["View Fleet Inventory"],
        };
      });
    }
    return LOCATIONS_DATA;
  }, [dbLocations]);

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

  return (
    <>
      {/* Standardized Luxury PageHeader */}
      <PageHeader
        title="Delhi NCR & Lucknow Mobility Networks"
        breadcrumb="Airport Hubs & Locations"
      />

      {/* Quick Action Sub-Strip */}
      <section className="py-4 md:py-5" style={{ background: "#0b1120", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
        <div className="container">
          <div className="d-flex flex-column flex-lg-row align-items-start align-items-lg-center justify-content-between gap-3">
            <div className="d-flex align-items-start align-items-sm-center gap-2 text-white-50 fs-14">
              <i className="fa-solid fa-clock text-warning mt-1 mt-sm-0 flex-shrink-0"></i>
              <span>24/7 Doorstep Delivery &amp; Curbside Airport Handover across Delhi NCR &amp; Lucknow</span>
            </div>
            <div className="d-flex flex-wrap align-items-center gap-2 flex-shrink-0">
              <Link
                href="/cars"
                className="btn-prime d-inline-flex align-items-center gap-2 rounded-3 text-decoration-none text-nowrap"
                style={{ padding: "9px 16px", fontSize: "12.5px", lineHeight: 1.2, whiteSpace: "nowrap" }}
              >
                <span>Browse Live Fleet</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
              <a
                href={`https://api.whatsapp.com/send?phone=${settings.whatsappRaw || "919045301702"}&text=Hi%20PrimeRides,%20I%20need%20a%20car%20rental%20delivery%20inquiry`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-outline-light d-inline-flex align-items-center gap-2 rounded-3 text-decoration-none text-nowrap"
                style={{ padding: "9px 16px", fontSize: "12.5px", lineHeight: 1.2, whiteSpace: "nowrap" }}
              >
                <i className="fa-brands fa-whatsapp text-success flex-shrink-0"></i>
                <span>WhatsApp Concierge</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Locations Grid - Standardized to Homepage ChooseLocation location-city-card Design */}
      <section className="py-10 sm:py-12 lg:py-16" style={{ background: "#f8fafc" }}>
        <div className="container">
          <div className="row g-4">
            {locationsList.map((loc) => {
              const isLucknow = loc.name.toLowerCase().includes("luck") || loc.id.toLowerCase().includes("luck");
              const img = loc.image || (isLucknow ? "/assets/img/locations/lucknow.jpg" : "/assets/img/locations/delhi.jpg");
              const highlight = isLucknow ? "Express Delivery" : "Airport Terminal 3 Hub";
              const badgeIcon = isLucknow ? "fa-map-pin" : "fa-plane-arrival";

              return (
                <div key={loc.id} className="col-lg-6 col-md-12">
                  <div className="location-city-card d-flex flex-column flex-sm-row align-items-center h-100">
                    {/* Landmark Image */}
                    <div className="location-card-img-wrap position-relative flex-shrink-0">
                      <img
                        src={img}
                        alt={`${loc.name} PrimeRides Luxury Car Rental Hub`}
                        className="location-card-img"
                      />
                      <div className="location-card-tag position-absolute top-0 start-0 m-2">
                        <i className={`fa-solid ${badgeIcon} me-1`}></i>
                        <span>{highlight}</span>
                      </div>
                    </div>

                    {/* City Details */}
                    <div className="location-card-body d-flex flex-column justify-content-between flex-grow-1 w-100 p-4">
                      <div>
                        <div className="d-flex justify-content-between align-items-start mb-1">
                          <h3 className="location-city-name mb-0">{loc.name}</h3>
                          <span className="location-fleet-count">
                            <i className="fa-solid fa-car me-1 text-gold"></i> Verified Fleet
                          </span>
                        </div>
                        <p className="location-city-desc mb-2">
                          {loc.subtext || loc.landmark || "Express curbside airport delivery and 24/7 doorstep vehicle handover."}
                        </p>

                        {/* Hub points tags */}
                        {loc.hubs && loc.hubs.length > 0 && (
                          <div className="d-flex flex-wrap gap-1.5 mb-3">
                            {loc.hubs.slice(0, 3).map((hub: string, zIdx: number) => (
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

                      {/* Explore Cars Button */}
                      <div className="d-flex flex-wrap align-items-center gap-2 mt-auto pt-2">
                        <Link
                          href={`/cars?location=${encodeURIComponent(loc.name)}`}
                          className="btn-prime d-inline-flex align-items-center gap-2 text-decoration-none text-nowrap"
                          style={{ padding: "9px 20px", fontSize: "12.5px", lineHeight: 1.2, borderRadius: "30px", border: "none", whiteSpace: "nowrap" }}
                        >
                          <span>Explore Cars</span>
                          <i className="fa-solid fa-arrow-right ms-1"></i>
                        </Link>
                        <a
                          href={`https://api.whatsapp.com/send?phone=${settings.whatsappRaw || "919045301702"}&text=Hi%20PrimeRides,%20I%20need%20a%20car%20in%20${encodeURIComponent(loc.name)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline-secondary d-inline-flex align-items-center gap-2 text-decoration-none text-nowrap"
                          style={{ padding: "8px 16px", fontSize: "12.5px", lineHeight: 1.2, borderRadius: "30px", whiteSpace: "nowrap" }}
                        >
                          <i className="fa-brands fa-whatsapp text-success"></i>
                          <span>Concierge</span>
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Operational FAQ Strip */}
          <div
            className="mt-10 sm:mt-12 lg:mt-14 p-4 sm:p-8 lg:p-10 bg-white border border-slate-200"
            style={{
              borderRadius: "20px",
              boxShadow: "0 10px 25px -5px rgba(0,0,0,0.05)",
            }}
          >
            <div className="row g-4 g-lg-5 align-items-start align-items-lg-center">
              <div className="col-lg-5">
                <span className="badge bg-primary-subtle text-primary text-uppercase px-3 py-2 fw-bold mb-3 d-inline-block">
                  Airport &amp; Intercity Assistance
                </span>
                <h3 className="mb-3" style={{ fontSize: "clamp(22px, 3vw, 28px)", fontWeight: 800, color: "#0f172a", lineHeight: 1.3 }}>
                  Curbside Handover at IGI T1/T2/T3 &amp; CCS Lucknow
                </h3>
                <p className="mb-4" style={{ color: "#64748b", fontSize: "14.5px", lineHeight: 1.7 }}>
                  Fly in and drive out within 15 minutes. Our executive meets you right outside the arrivals gate with sanitized keys, pre-inspected condition video, and digital handover signature.
                </p>
                <div className="d-flex flex-column gap-3">
                  <div className="d-flex align-items-start gap-3">
                    <div className="flex-shrink-0" style={{ width: "34px", height: "34px", borderRadius: "50%", background: "#ecfdf5", color: "#059669", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "bold", marginTop: "2px" }}>
                      ✓
                    </div>
                    <span style={{ fontSize: "14px", fontWeight: 600, color: "#334155", lineHeight: 1.5 }}>
                      Zero Airport Surcharge or Hidden Terminal Parking Fees
                    </span>
                  </div>
                  <div className="d-flex align-items-start gap-3">
                    <div className="flex-shrink-0" style={{ width: "34px", height: "34px", borderRadius: "50%", background: "#ecfdf5", color: "#059669", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "bold", marginTop: "2px" }}>
                      ✓
                    </div>
                    <span style={{ fontSize: "14px", fontWeight: 600, color: "#334155", lineHeight: 1.5 }}>
                      Valid All-India Permits &amp; FASTag Auto-Toll Enabled
                    </span>
                  </div>
                  <div className="d-flex align-items-start gap-3">
                    <div className="flex-shrink-0" style={{ width: "34px", height: "34px", borderRadius: "50%", background: "#ecfdf5", color: "#059669", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "bold", marginTop: "2px" }}>
                      ✓
                    </div>
                    <span style={{ fontSize: "14px", fontWeight: 600, color: "#334155", lineHeight: 1.5 }}>
                      24x7 Roadside Assistance &amp; Instant Replacement Guarantee
                    </span>
                  </div>
                </div>
              </div>
              <div className="col-lg-7">
                <div className="row g-3">
                  <div className="col-sm-6">
                    <div className="h-100 p-4" style={{ background: "#f8fafc", borderRadius: "14px", border: "1px solid #e2e8f0" }}>
                      <h5 className="mb-2" style={{ fontSize: "15.5px", fontWeight: 700, color: "#0f172a" }}>Can I drive between Delhi &amp; Lucknow?</h5>
                      <p className="m-0" style={{ fontSize: "13px", color: "#64748b", lineHeight: 1.6 }}>
                        Yes! All PrimeRides vehicles are authorized commercial white-plate/yellow-number self-drive rentals with state toll taxes paid and full expressway clearance.
                      </p>
                    </div>
                  </div>
                  <div className="col-sm-6">
                    <div className="h-100 p-4" style={{ background: "#f8fafc", borderRadius: "14px", border: "1px solid #e2e8f0" }}>
                      <h5 className="mb-2" style={{ fontSize: "15.5px", fontWeight: 700, color: "#0f172a" }}>How is security deposit refunded?</h5>
                      <p className="m-0" style={{ fontSize: "13px", color: "#64748b", lineHeight: 1.6 }}>
                        Zero-hassle instant automated refunds! Your ₹3,000 security deposit is credited back to your original payment method upon vehicle return inspection.
                      </p>
                    </div>
                  </div>
                  <div className="col-sm-6">
                    <div className="h-100 p-4" style={{ background: "#f8fafc", borderRadius: "14px", border: "1px solid #e2e8f0" }}>
                      <h5 className="mb-2" style={{ fontSize: "15.5px", fontWeight: 700, color: "#0f172a" }}>What documents are required?</h5>
                      <p className="m-0" style={{ fontSize: "13px", color: "#64748b", lineHeight: 1.6 }}>
                        Original Driving License (valid for Light Motor Vehicle) and government identity proof (Aadhaar or Passport). Verification is instant via our portal.
                      </p>
                    </div>
                  </div>
                  <div className="col-sm-6">
                    <div className="h-100 p-4" style={{ background: "#f8fafc", borderRadius: "14px", border: "1px solid #e2e8f0" }}>
                      <h5 className="mb-2" style={{ fontSize: "15.5px", fontWeight: 700, color: "#0f172a" }}>Is fuel included in rental?</h5>
                      <p className="m-0" style={{ fontSize: "13px", color: "#64748b", lineHeight: 1.6 }}>
                        Rentals are provided on a like-to-like fuel policy. Return the vehicle with the same fuel level as dispatched to avoid refuel service charges.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
