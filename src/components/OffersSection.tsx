"use client";

import React, { useState } from "react";
import SiteIcon from "@/components/SiteIcon";

interface OfferCardOverride {
  code: string;
  tag?: string;
  title?: string;
  subtext?: string;
  imageUrl?: string;
}

interface OffersSectionProps {
  initialOffers?: any[];
  sectionConfig?: {
    eyebrowIcon?: string;
    eyebrow?: string;
    title?: string;
    titleHighlight?: string;
    subtitle?: string;
    codeLabel?: string;
    percentageTag?: string;
    fixedTag?: string;
    defaultSubtext?: string;
    cardImages?: string[];
    cardOverrides?: OfferCardOverride[];
  };
}

const THEME_IDS = ["weekend", "first-ride", "monthly"];

export default function OffersSection({ initialOffers, sectionConfig }: OffersSectionProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const offers = React.useMemo(() => {
    if (!Array.isArray(initialOffers) || initialOffers.length === 0) {
      return [];
    }
    const fallbackImages =
      Array.isArray(sectionConfig?.cardImages) && sectionConfig.cardImages.length > 0
        ? sectionConfig.cardImages
        : [
            "/assets/img/cars/11.jpg",
            "/assets/img/cars/7.jpg",
            "/assets/img/cars/3.jpg",
          ];
    const overrideMap = new Map<string, OfferCardOverride>();
    if (Array.isArray(sectionConfig?.cardOverrides)) {
      for (const item of sectionConfig.cardOverrides) {
        if (item?.code) overrideMap.set(item.code.trim().toUpperCase(), item);
      }
    }

    return initialOffers.slice(0, 3).map((c, idx) => {
      const codeUpper = String(c.code || "").trim().toUpperCase();
      const ov = overrideMap.get(codeUpper);
      const isPct = c.discount_type === "percentage";
      const discountLabel = isPct
        ? `${c.discount_value}% OFF`
        : `₹${Number(c.discount_value).toLocaleString("en-IN")} FLAT OFF`;
      const themeId = THEME_IDS[idx % THEME_IDS.length];

      return {
        id: themeId,
        tag:
          ov?.tag?.trim() ||
          (isPct
            ? sectionConfig?.percentageTag || "Special Percentage Savings"
            : sectionConfig?.fixedTag || "Welcome Deal"),
        title: ov?.title?.trim() || c.description || `Exclusive Savings with Code ${c.code}`,
        discount: discountLabel,
        code: c.code,
        subtext:
          ov?.subtext?.trim() ||
          sectionConfig?.defaultSubtext ||
          "Valid on luxury self-drive fleet in Delhi NCR & Lucknow.",
        carImg: ov?.imageUrl?.trim() || fallbackImages[idx % fallbackImages.length],
      };
    });
  }, [initialOffers, sectionConfig]);

  if (offers.length === 0) return null;

  const handleCopyCode = (code: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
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
              <SiteIcon icon={sectionConfig?.eyebrowIcon} fallback="Sparkles" size={13} className="text-gold" />
              <span className="fw-bold">{sectionConfig?.eyebrow || "PROMO DEALS & COUPONS"}</span>
            </div>
            <h2 className="offers-section-title mb-1">
              {sectionConfig?.title || "Exclusive"}{" "}
              <span>{sectionConfig?.titleHighlight || "Offers"}</span>
            </h2>
            <p className="offers-section-subtext mb-0">
              {sectionConfig?.subtitle || "Grab the best deals and make your journey more exciting."}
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
                      <span className="promo-code-label">{sectionConfig?.codeLabel || "Code"}</span>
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
