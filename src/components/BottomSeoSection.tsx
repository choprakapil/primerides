"use client";

import React, { useState } from "react";
import { sanitizeRichHtml } from "@/lib/sanitizeHtml";

interface BottomSeoSectionProps {
  html?: string | null;
}

/**
 * Renders per-page CKEditor-managed bottom SEO content block on non-home pages.
 */
export default function BottomSeoSection({ html }: BottomSeoSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const content = sanitizeRichHtml(html);
  if (!content) return null;

  return (
    <section className="seo-content-section position-relative overflow-hidden py-4 py-md-5 border-top bg-white">
      <div className="container">
        <div className="seo-card-wrapper position-relative">
          <div className={`seo-prose-container position-relative ${expanded ? "expanded" : "collapsed"}`}>
            <div
              className="seo-rich-html-body"
              dangerouslySetInnerHTML={{ __html: content }}
            />
            {!expanded && <div className="seo-fade-overlay position-absolute bottom-0 start-0 w-100"></div>}
          </div>
          <div className="text-center mt-3">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="seo-readmore-btn d-inline-flex align-items-center gap-2"
            >
              <span>{expanded ? "Show Less" : "Read More"}</span>
              <i className={`fa-solid ${expanded ? "fa-chevron-up" : "fa-chevron-down"}`}></i>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
