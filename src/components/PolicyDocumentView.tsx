import React from "react";
import Link from "next/link";
import { sanitizeRichHtml } from "@/lib/sanitizeHtml";
import { getPolicyPageHref, type PolicyPageItem } from "@/types/siteSettings";

interface PolicyDocumentViewProps {
  page: PolicyPageItem;
  allPages: PolicyPageItem[];
}

export default function PolicyDocumentView({ page, allPages }: PolicyDocumentViewProps) {
  const cleanHtml = sanitizeRichHtml(page.htmlContent);
  const siblingPolicies = allPages.filter((p) => p.isActive && p.slug !== page.slug);

  return (
    <section className="py-4 py-md-5 bg-light">
      <div className="container">
        <div
          className="bg-white p-3 p-sm-4 p-lg-5 rounded-4 shadow-sm overflow-hidden"
          style={{ border: "1px solid var(--border-color, #e2e8f0)" }}
        >
          <div className="pb-3 mb-4 border-bottom d-flex flex-wrap align-items-end justify-content-between gap-2">
            <div>
              <h1
                className="fw-bold mb-1"
                style={{
                  color: "#090e1a",
                  fontSize: "clamp(1.5rem, 2.4vw, 2.1rem)",
                  lineHeight: 1.2,
                }}
              >
                {page.title}
              </h1>
              {page.subtitle && (
                <p className="mb-0 mt-1 fs-14" style={{ color: "#475569", maxWidth: "760px" }}>
                  {page.subtitle}
                </p>
              )}
            </div>
            {page.updatedAt && (
              <span
                className="badge rounded-pill px-3 py-1.5"
                style={{
                  background: "rgba(197, 155, 39, 0.12)",
                  color: "#855f13",
                  fontSize: "12px",
                  fontWeight: 600,
                }}
              >
                Updated: {page.updatedAt}
              </span>
            )}
          </div>

          {cleanHtml ? (
            <div
              id="cancellation"
              className="seo-rich-html-body"
              dangerouslySetInnerHTML={{ __html: cleanHtml }}
            />
          ) : (
            <p className="text-muted mb-0 fs-14">Policy details will be published here shortly.</p>
          )}

          <div className="mt-4 pt-4 border-top d-flex flex-wrap align-items-center justify-content-between gap-3">
            {siblingPolicies.length > 0 ? (
              <div className="d-flex flex-wrap align-items-center gap-2">
                <span className="fs-12 fw-bold text-uppercase" style={{ color: "#64748b", letterSpacing: "0.05em" }}>
                  Other Policies:
                </span>
                {siblingPolicies.map((other) => (
                  <Link
                    key={other.id}
                    href={getPolicyPageHref(other.slug)}
                    className="btn btn-sm btn-outline-secondary rounded-pill px-3"
                    style={{ fontSize: "12px", fontWeight: 600 }}
                  >
                    {other.title}
                  </Link>
                ))}
              </div>
            ) : (
              <span />
            )}

            <Link
              href="/contact"
              className="modern-card-btn text-decoration-none"
            >
              Contact Concierge &rarr;
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
