"use client";

import React, { useState } from "react";
import Link from "next/link";
import { POPULAR_SEARCHES, ROAD_TRIP_ROUTES, TARIFF_TABLE_DATA } from "@/data";
import { DEFAULT_HOMEPAGE_CONFIG, type HomepageConfig } from "@/types/siteSettings";

export interface LiveTariffRow {
  category: string;
  popularModels: string;
  seating: string;
  startingTariff: string;
  bestSuitedFor: string;
}

interface SeoContentSectionProps {
  tariffRows?: LiveTariffRow[];
  seoGuide?: HomepageConfig["seoGuide"];
}

export default function SeoContentSection({ tariffRows, seoGuide }: SeoContentSectionProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const fallbackGuide = DEFAULT_HOMEPAGE_CONFIG.seoGuide!;
  const heading = seoGuide?.heading || fallbackGuide.heading;
  const subtitle = seoGuide?.subtitle || fallbackGuide.subtitle;
  const introHeading = seoGuide?.introHeading || fallbackGuide.introHeading;
  const introBody = seoGuide?.introBody || fallbackGuide.introBody;
  const airportHeading = seoGuide?.airportHeading || fallbackGuide.airportHeading;
  const airportBody = seoGuide?.airportBody || fallbackGuide.airportBody;
  const benefitsHeading = seoGuide?.benefitsHeading || fallbackGuide.benefitsHeading;
  const benefits =
    seoGuide?.benefits && seoGuide.benefits.length > 0
      ? seoGuide.benefits
      : fallbackGuide.benefits;
  const routesHeading = seoGuide?.routesHeading || fallbackGuide.routesHeading;
  const routesSubtext = seoGuide?.routesSubtext || fallbackGuide.routesSubtext;
  const roadTripRoutes =
    seoGuide?.roadTripRoutes && seoGuide.roadTripRoutes.length > 0
      ? seoGuide.roadTripRoutes
      : ROAD_TRIP_ROUTES;
  const popularSearches =
    seoGuide?.popularSearches && seoGuide.popularSearches.length > 0
      ? seoGuide.popularSearches
      : POPULAR_SEARCHES;

  const displayTariffs =
    Array.isArray(tariffRows) && tariffRows.length > 0 ? tariffRows : TARIFF_TABLE_DATA;

  return (
    <section className="seo-content-section position-relative overflow-hidden" id="seoContentSection">
      <div className="container position-relative" style={{ zIndex: 5 }}>
        <div className="seo-card-wrapper position-relative">
          {/* Header */}
          <div className="d-flex align-items-center justify-content-between mb-4 pb-3 border-bottom">
            <div className="d-flex align-items-center gap-2">
              <div className="seo-icon-pill">
                <i className="fa-solid fa-earth-americas text-gold"></i>
              </div>
              <div>
                <h2 className="seo-main-heading mb-0">{heading}</h2>
                <small className="text-muted">{subtitle}</small>
              </div>
            </div>
          </div>

          {/* CMS-Editable Rich SEO Content Container */}
          <div
            className={`seo-prose-container position-relative ${
              isExpanded ? "expanded" : "collapsed"
            }`}
          >
            {/* SEO Content Section 1: Overview */}
            <div className="seo-content-block mb-4">
              <h3 className="seo-subheading">{introHeading}</h3>
              <p>{introBody}</p>
            </div>

            {/* SEO Content Section 2: Airport Delivery */}
            <div className="seo-content-block mb-4">
              <h3 className="seo-subheading">{airportHeading}</h3>
              <p>{airportBody}</p>
            </div>

            {/* SEO Content Section 3: Key Benefits & Features */}
            <div className="seo-content-block mb-4">
              <h3 className="seo-subheading">{benefitsHeading}</h3>
              <ul className="seo-feature-list">
                {benefits.map((b, idx) => (
                  <li key={idx}>
                    <strong>{b.title}:</strong> {b.desc}
                  </li>
                ))}
              </ul>
            </div>

            {/* SEO Content Section 4: Outstation Routes */}
            <div className="seo-content-block mb-4">
              <h3 className="seo-subheading">{routesHeading}</h3>
              <p>{routesSubtext}</p>
              <div className="row g-3">
                {roadTripRoutes.map((item) => (
                  <div key={item.id} className="col-md-6 col-12">
                    <div className="p-3 bg-light rounded-3 border h-100">
                      <h5 className="fw-bold mb-1" style={{ fontSize: "14.5px", color: "#111827" }}>
                        {item.title}
                      </h5>
                      <p className="text-muted mb-0" style={{ fontSize: "13px" }}>
                        {item.route} Recommended: <em>{item.recommendedCars}</em>.
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* SEO Content Section 5: Live DB Fleet Tariffs Summary */}
            <div className="seo-content-block mb-4">
              <h3 className="seo-subheading">Live Fleet Starting Tariffs</h3>
              <div className="table-responsive">
                <table className="table table-bordered table-sm seo-tariff-table">
                  <thead className="table-dark">
                    <tr>
                      <th>Car Category</th>
                      <th>Available Vehicle Models</th>
                      <th>Seating</th>
                      <th>Starting Package / Day</th>
                      <th>Best Suited For</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayTariffs.map((t, idx) => (
                      <tr key={idx}>
                        <td><strong>{t.category}</strong></td>
                        <td>{t.popularModels}</td>
                        <td>{t.seating}</td>
                        <td>{t.startingTariff}</td>
                        <td>{t.bestSuitedFor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Gradient Fade Overlay when collapsed */}
            {!isExpanded && <div className="seo-fade-overlay position-absolute bottom-0 start-0 w-100"></div>}
          </div>

          {/* Expand / Collapse Button */}
          <div className="text-center mt-3">
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              className="seo-readmore-btn d-inline-flex align-items-center gap-2"
            >
              <span>{isExpanded ? "Show Less Content" : "Read Full SEO Guide"}</span>
              <i className={`fa-solid ${isExpanded ? "fa-chevron-up" : "fa-chevron-down"}`}></i>
            </button>
          </div>

          {/* Popular Search Keyword Cloud */}
          <div className="mt-4 pt-4 border-top">
            <div className="d-flex align-items-center gap-2 mb-2">
              <i className="fa-solid fa-tags text-gold" style={{ fontSize: "13px" }}></i>
              <strong style={{ fontSize: "13px", color: "#111827", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                Popular Searches &amp; Keywords:
              </strong>
            </div>
            <div className="d-flex flex-wrap gap-2">
              {popularSearches.map((keyword, idx) => (
                <Link
                  key={idx}
                  href="/cars"
                  className="seo-tag-pill"
                >
                  {keyword}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
