"use client";

import React, { useState } from "react";
import { MotionIcon } from "motion-icons-react";
import { OFFERS_DATA } from "@/data";

interface OffersSectionProps {
  initialOffers?: any[];
  cmsOffers?: any[];
}

const THEME_IDS = ["weekend", "first-ride", "monthly"];

export default function OffersSection({ initialOffers, cmsOffers }: OffersSectionProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const offers = React.useMemo(() => {
    const sourceOffers =
      Array.isArray(initialOffers) && initialOffers.length > 0
        ? initialOffers
        : Array.isArray(cmsOffers) && cmsOffers.length > 0
        ? cmsOffers
        : null;
    if (sourceOffers) {
      const fallbackImages = [
        "/assets/img/cars/11.jpg",
        "/assets/img/cars/7.jpg",
        "/assets/img/cars/3.jpg",
      ];
      return sourceOffers.slice(0, 3).map((c, idx) => {
        if (!c.discount_type) return c;
        const isPct = c.discount_type === "percentage";
        const discountLabel = isPct ? `${c.discount_value}% OFF` : `₹${Number(c.discount_value).toLocaleString("en-IN")} FLAT OFF`;
        const themeId = THEME_IDS[idx % THEME_IDS.length];

        return {
          id: themeId,
          tag: isPct ? "Special Percentage Savings" : "Welcome Deal",
          title: c.description || `Exclusive Savings with Code ${c.code}`,
          discount: discountLabel,
          code: c.code,
          subtext: "Valid on luxury self-drive fleet in Delhi NCR & Lucknow.",
          carImg: fallbackImages[idx % fallbackImages.length],
        };
      });
    }
    return OFFERS_DATA;
  }, [cmsOffers, initialOffers]);

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => {
      setCopiedCode(null);
    }, 2500);
  };

  return (
    <section className="offers-section position-relative overflow-hidden">
      <div className="container position-relative" style={{ zIndex: 5 }}>
        {/* Section Header */}
        <div className="d-flex flex-column flex-md-row align-items-md-end justify-content-between mb-3">
          <div>
            <div className="offers-pill-badge d-inline-flex align-items-center gap-2 mb-2">
              <MotionIcon name="Sparkles" size={13} color="#c59b27" />
              <span className="fw-bold">PROMO DEALS &amp; COUPONS</span>
            </div>
            <h2 className="offers-section-title mb-1">
              Exclusive <span>Offers</span>
            </h2>
            <p className="offers-section-subtext mb-0">
              Grab the best deals and make your journey more exciting.
            </p>
          </div>
        </div>

        {/* 3 Offers Banner Cards */}
        <div className="row g-3">
          {offers.map((offer, idx) => {
            const themeClass = `offer-banner-card--${offer.id || THEME_IDS[idx % THEME_IDS.length]}`;
            return (
              <div key={offer.code || idx} className="col-lg-4 col-md-6 col-12">
                <div
                  className={`offer-banner-card ${themeClass} position-relative overflow-hidden h-100 d-flex flex-column`}
                >
                  <div className="offer-car-backdrop">
                    <img
                      src={offer.carImg}
                      alt={offer.title}
                      className="offer-car-thumb"
                    />
                  </div>

                  <div className="offer-card-copy position-relative">
                    <div className="offer-tag-badge mb-2 d-inline-flex align-items-center">
                      {offer.tag}
                    </div>
                    <h3 className="offer-card-title mb-1">
                      {offer.title}
                    </h3>
                    <div className="offer-card-discount mb-1">
                      {offer.discount}
                    </div>
                    <p className="offer-card-subtext mb-0">
                      {offer.subtext}
                    </p>
                  </div>

                  <div className="offer-card-footer mt-auto">
                    <button
                      type="button"
                      onClick={() => handleCopyCode(offer.code)}
                      className="promo-code-btn d-inline-flex align-items-center gap-2"
                      title="Click to copy coupon code"
                    >
                      <span className="promo-code-label">Code</span>
                      <strong>{offer.code}</strong>
                      <i
                        className={"fa-solid ms-1 " + (copiedCode === offer.code ? "fa-check text-success" : "fa-copy text-muted")}
                        aria-hidden="true"
                      ></i>
                    </button>

                    {copiedCode === offer.code && (
                      <span className="copied-toast ms-2 fw-bold text-success">
                        Copied!
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
