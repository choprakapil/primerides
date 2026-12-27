import React from "react";
import HeroSection from "@/components/HeroSection";
import TrustBar from "@/components/TrustBar";
import ChooseLocation from "@/components/ChooseLocation";
import CarsCategory from "@/components/CarsCategory";
import OffersSection from "@/components/OffersSection";
import WeddingChauffeurSection from "@/components/WeddingChauffeurSection";
import AboutSection from "@/components/AboutSection";
import Testimonials from "@/components/Testimonials";
import BlogSection from "@/components/BlogSection";
import FaqSection from "@/components/FaqSection";
import SeoContentSection from "@/components/SeoContentSection";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import { getHomepageConfigAsync, getSiteSettingsAsync } from "@/server/settings";
import { getFleetCars } from "@/server/fleet";
import { prisma } from "@/server/db/client";
import { getBlogs, getFaqs, getTestimonials } from "@/server/cms";
import { buildPageMetadata, getPageMeta } from "@/server/seo";
import { serializeForClient } from "@/server/utils/serialize-for-client";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return buildPageMetadata("/", {
    title: "PrimeRides — Luxury Self-Drive Car Rental in Delhi NCR & Lucknow",
    description:
      "Rent luxury self-drive SUVs, 4x4 Thar, Fortuner, Innova Crysta & sedans in Delhi NCR and Lucknow with unlimited KMs & 24/7 airport handover.",
  });
}

export default async function HomePage() {
  const now = new Date();
  const [config, liveFleet, rawCoupons, liveLocations, liveBlogs, liveFaqs, liveTestimonials, siteSettings, seoMeta] =
    await Promise.all([
      getHomepageConfigAsync(),
      getFleetCars().catch(() => []),
      prisma.coupon
        .findMany({
          where: {
            is_active: true,
            deleted_at: null,
            show_in_slider: true,
            AND: [
              { OR: [{ valid_from: null }, { valid_from: { lte: now } }] },
              { OR: [{ valid_until: null }, { valid_until: { gte: now } }] },
            ],
          },
          take: 20,
          orderBy: { created_at: "desc" },
        })
        .catch(() => []),
      prisma.location
        .findMany({
          where: { deleted_at: null, is_active: true },
          orderBy: { name: "asc" },
        })
        .catch(() => []),
      getBlogs(6).catch(() => []),
      getFaqs(5).catch(() => []),
      getTestimonials(10).catch(() => []),
      getSiteSettingsAsync(),
      getPageMeta("/"),
    ]);

  const activeCoupons = rawCoupons
    .filter((c) => {
      if (c.usage_limit !== null && c.usage_limit !== undefined && c.used_count >= c.usage_limit) {
        return false;
      }
      const allowed = (c.applicable_platforms || "web,android,ios")
        .split(",")
        .map((p) => p.trim().toLowerCase());
      return allowed.includes("web");
    })
    .slice(0, 6);

  return (
    <>
      <CustomHeadTags html={seoMeta?.custom_head_html} />
      <HeroSection
        heroData={config.heroData}
        initialLocations={serializeForClient(liveLocations)}
      />
      <TrustBar items={config.trustHighlights} />
      <ChooseLocation
        initialLocations={serializeForClient(liveLocations)}
        sectionConfig={{
          ...config.sections?.locationsSection,
          hubs: config.hubs,
        }}
      />
      <CarsCategory
        initialCars={serializeForClient(liveFleet)}
        sectionConfig={config.sections?.fleetSection}
      />
      <OffersSection
        initialOffers={serializeForClient(activeCoupons)}
        sectionConfig={config.sections?.offersSection}
      />
      <WeddingChauffeurSection
        sectionConfig={config.sections?.weddingSection}
        fallbackWhatsapp={siteSettings.whatsappRaw}
      />
      <AboutSection
        fleetCount={liveFleet.length}
        cityCount={liveLocations.length}
        sectionConfig={config.sections?.aboutSection}
      />
      <Testimonials
        initialTestimonials={liveTestimonials}
        sectionConfig={config.sections?.testimonialsSection}
      />
      <BlogSection
        initialBlogs={liveBlogs}
        sectionConfig={config.sections?.blogSection}
      />
      <FaqSection
        items={liveFaqs}
        sectionConfig={config.sections?.faqSection}
      />
      <SeoContentSection
        seoGuide={config.seoGuide}
        sectionConfig={config.sections?.seoSection}
      />
      <BottomSeoSection html={seoMeta?.bottom_seo_html} />
    </>
  );
}
