"use client";

import React, { useState } from "react";
import Link from "next/link";
import { TARIFF_TABLE_DATA } from "@/data";
import { sanitizeRichHtml } from "@/lib/sanitizeHtml";

interface SeoGuideProps {
  seoGuide?: {
    richHtml?: string;
    heading?: string;
    subtitle?: string;
    introHeading?: string;
    introBody?: string;
    airportHeading?: string;
    airportBody?: string;
    benefitsHeading?: string;
    benefits?: { title: string; desc: string }[];
    routesHeading?: string;
    routesSubtext?: string;
    roadTripRoutes?: { id: string; title: string; route: string; recommendedCars: string }[];
    popularSearches?: Array<{ label: string; url: string } | string>;
  };
  sectionConfig?: {
    expandButtonText?: string;
    collapseButtonText?: string;
    keywordsLabel?: string;
  };
}

export default function SeoContentSection({ seoGuide, sectionConfig }: SeoGuideProps = {}) {
  const [isExpanded, setIsExpanded] = useState(false);

  const hasRichHtml = Boolean(seoGuide?.richHtml && seoGuide.richHtml.trim().length > 0);
  const routes = Array.isArray(seoGuide?.roadTripRoutes) ? seoGuide.roadTripRoutes : [];
  const rawSearches = Array.isArray(seoGuide?.popularSearches) ? seoGuide.popularSearches : [];
  const searches = rawSearches
    .map((item: any) =>
      typeof item === "string"
        ? { label: item.trim(), url: "/cars" }
        : {
            label: String(item?.label || "").trim(),
            url: String(item?.url || "/cars").trim() || "/cars",
          }
    )
    .filter((item) => Boolean(item.label));
  const benefits = Array.isArray(seoGuide?.benefits) ? seoGuide.benefits : [];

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
                <h2 className="seo-main-heading mb-0">
                  {seoGuide?.heading ? (
                    seoGuide.heading
                  ) : (
                    <>
                      Self-Drive Car Rental in Delhi NCR &amp; Lucknow — <span>PrimeRides Guide</span>
                    </>
                  )}
                </h2>
                <small className="text-muted">
                  {seoGuide?.subtitle || "Comprehensive Fleet Guide, Tariffs & Booking Information"}
                </small>
              </div>
            </div>

            
          </div>

          {/* CKEditor-Rendered Rich SEO Content Container */}
          <div
            className={`seo-prose-container position-relative ${
              isExpanded ? "expanded" : "collapsed"
            }`}
          >
            {hasRichHtml ? (
              <div
                className="seo-rich-html-body"
                dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(seoGuide?.richHtml) }}
              />
            ) : (
              <>
                {/* SEO Content Section 1: Overview */}
                <div className="seo-content-block mb-4">
                  <h3 className="seo-subheading">
                    {seoGuide?.introHeading ||
                      "Premium Self-Drive Car Rentals in Delhi NCR, Gurugram, Noida & Lucknow"}
                  </h3>
                  <p>{seoGuide?.introBody}</p>
                </div>

                {/* SEO Content Section 2: Airport Delivery */}
                <div className="seo-content-block mb-4">
                  <h3 className="seo-subheading">
                    {seoGuide?.airportHeading ||
                      "Instant Airport Delivery at Delhi IGI Airport (T1, T2 & T3) and Lucknow Airport"}
                  </h3>
                  <p>{seoGuide?.airportBody}</p>
                </div>

                {/* SEO Content Section 3: Key Benefits & Features */}
                {benefits.length > 0 && (
                  <div className="seo-content-block mb-4">
                    <h3 className="seo-subheading">
                      {seoGuide?.benefitsHeading || "Why Rent Self-Drive Cars with PrimeRides?"}
                    </h3>
                    <ul className="seo-feature-list">
                      {benefits.map((b, i) => (
                        <li key={i}>
                          <strong>{b.title}:</strong> {b.desc}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* SEO Content Section 4: Outstation Routes */}
                {routes.length > 0 && (
                  <div className="seo-content-block mb-4">
                    <h3 className="seo-subheading">
                      {seoGuide?.routesHeading || "Popular Self-Drive Road Trip Routes from Delhi NCR"}
                    </h3>
                    <p>{seoGuide?.routesSubtext}</p>
                    <div className="row g-3">
                      {routes.map((item) => (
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
                )}

                {/* SEO Content Section 5: Tariffs & Pricing Table Summary */}
                <div className="seo-content-block mb-4">
                  <h3 className="seo-subheading">Transparent Self-Drive Car Rental Tariffs (Starting Rates)</h3>
                  <div className="table-responsive">
                    <table className="table table-bordered table-sm seo-tariff-table">
                      <thead className="table-dark">
                        <tr>
                          <th>Car Category</th>
                          <th>Popular Vehicle Models</th>
                          <th>Seating</th>
                          <th>Starting Tariff / Day</th>
                          <th>Best Suited For</th>
                        </tr>
                      </thead>
                      <tbody>
                        {TARIFF_TABLE_DATA.map((t, idx) => (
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
              </>
            )}

            {/* Gradient Fade Overlay when collapsed */}
            {!isExpanded && <div className="seo-fade-overlay position-absolute bottom-0 start-0 w-100"></div>}
          </div>

          {/* Expand / Collapse Button for Mobile / Center */}
          <div className="text-center mt-3">
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              className="seo-readmore-btn d-inline-flex align-items-center gap-2"
            >
              <span>
                {isExpanded
                  ? sectionConfig?.collapseButtonText || "Show Less Content"
                  : sectionConfig?.expandButtonText || "Read Full SEO Guide"}
              </span>
              <i className={`fa-solid ${isExpanded ? "fa-chevron-up" : "fa-chevron-down"}`}></i>
            </button>
          </div>

          {/* Popular Search Keyword Cloud — hidden completely when empty */}
          {searches.length > 0 && (
            <div className="mt-4 pt-4 border-top">
              <div className="d-flex align-items-center gap-2 mb-2">
                <i className="fa-solid fa-tags text-gold" style={{ fontSize: "13px" }}></i>
                <strong style={{ fontSize: "13px", color: "#111827", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  {sectionConfig?.keywordsLabel || "Popular Searches & Keywords:"}
                </strong>
              </div>
              <div className="d-flex flex-wrap gap-2">
                {searches.map((keyword, idx) => {
                  const isExternal = /^https?:\/\//i.test(keyword.url);
                  if (isExternal) {
                    return (
                      <a
                        key={idx}
                        href={keyword.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="seo-tag-pill"
                      >
                        {keyword.label}
                      </a>
                    );
                  }
                  return (
                    <Link
                      key={idx}
                      href={keyword.url.startsWith("/") ? keyword.url : `/${keyword.url}`}
                      className="seo-tag-pill"
                    >
                      {keyword.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
