"use client";

import React, { useState } from "react";
import Link from "next/link";
import SiteIcon from "@/components/SiteIcon";

interface FaqItem {
  id: number | string;
  question: string;
  answer: string;
  category?: string;
}

interface FaqSectionProps {
  showAll?: boolean;
  items?: FaqItem[];
  sectionConfig?: {
    eyebrowIcon?: string;
    eyebrow?: string;
    title?: string;
    titleHighlight?: string;
    subtitle?: string;
    ctaText?: string;
    ctaHref?: string;
  };
}

export default function FaqSection({ showAll = false, items, sectionConfig }: FaqSectionProps) {
  const [openFaq, setOpenFaq] = useState<string | number | null>(items?.[0]?.id ?? null);

  const toggleFaq = (id: string | number) => {
    setOpenFaq((prev) => (prev === id ? null : id));
  };

  const dataSource = Array.isArray(items) ? items : [];
  const displayedFaqs = showAll ? dataSource : dataSource.slice(0, 5);

  if (displayedFaqs.length === 0 && !showAll) {
    return null;
  }

  return (
    <section className="section-padding section-white" id="faqSection">
      <div className="container">
        <div className="section-header-block">
          <span className="section-subtitle-tag d-inline-flex align-items-center gap-2">
            <SiteIcon icon={sectionConfig?.eyebrowIcon} fallback="HelpCircle" size={14} className="text-gold" />{" "}
            {sectionConfig?.eyebrow || "Help & Clarity"}
          </span>
          <h2 className="section-title-large">
            {sectionConfig?.title || "Frequently Asked"}{" "}
            <span>{sectionConfig?.titleHighlight || "Questions"}</span>
          </h2>
          <p>
            {sectionConfig?.subtitle ||
              "Everything you need to know about deposits, KYC documents, outstation permits, and roadside assistance."}
          </p>
        </div>

        <div className="row justify-content-center">
          <div className="col-lg-10">
            {displayedFaqs.length === 0 ? (
              <div className="text-center py-5 rounded-4 border bg-light text-muted">
                No frequently asked questions are currently published.
              </div>
            ) : (
              <div className="accordion-custom">
                {displayedFaqs.map((faq) => {
                  const isOpen = openFaq === faq.id;
                  return (
                    <div
                      key={faq.id}
                      className="faq-item mb-3 rounded-4 overflow-hidden"
                      style={{
                        border: "1px solid var(--border-color)",
                        background: isOpen ? "#fdfaf2" : "#ffffff",
                        transition: "all 0.3s ease",
                      }}
                    >
                      <button
                        type="button"
                        className="w-100 p-4 text-start d-flex justify-content-between align-items-center bg-transparent border-0"
                        onClick={() => toggleFaq(faq.id)}
                        style={{ cursor: "pointer", fontWeight: 700, fontSize: "16px", color: "var(--text-heading)" }}
                      >
                        <span>{faq.question}</span>
                        <i
                          className={`fa-solid fa-chevron-${isOpen ? "up" : "down"} ms-3`}
                          style={{ color: "var(--primary-color)", fontSize: "14px", transition: "transform 0.3s ease" }}
                        ></i>
                      </button>
                      {isOpen && (
                        <div className="px-4 pb-4" style={{ color: "var(--text-body)", fontSize: "14px", lineHeight: 1.7 }}>
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {!showAll && displayedFaqs.length > 0 && (
              <div className="text-center mt-4">
                <Link href={sectionConfig?.ctaHref || "/faq"} className="btn-prime-outline">
                  {sectionConfig?.ctaText || "View Full FAQ & Policies"} <i className="fa-solid fa-arrow-right"></i>
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
