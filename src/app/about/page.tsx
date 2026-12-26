import React from "react";
import PageHeader from "@/components/PageHeader";
import AboutStorySection from "@/components/AboutStorySection";
import AboutSection from "@/components/AboutSection";
import VideoBanner from "@/components/VideoBanner";
import Testimonials from "@/components/Testimonials";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import { buildPageMetadata, getPageMeta } from "@/server/seo";
import { getAboutConfigAsync, getHomepageConfigAsync } from "@/server/settings";
import { getTestimonials } from "@/server/cms";
import { prisma } from "@/server/db/client";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return buildPageMetadata("/about", {
    title: "About PrimeRides - Self-Drive Car Rental Company in Delhi NCR & Lucknow",
    description:
      "Learn about PrimeRides, Delhi NCR & Lucknow's trusted self-drive car rental company providing inspected luxury SUVs, 4x4s, and sedans with unlimited KMs.",
  });
}

export default async function AboutPage() {
  const [about, homepage, liveTestimonials, seoMeta, fleetCount, activeLocations] = await Promise.all([
    getAboutConfigAsync(),
    getHomepageConfigAsync(),
    getTestimonials(10).catch(() => []),
    getPageMeta("/about"),
    prisma.car.count({ where: { deleted_at: null, is_available: true } }).catch(() => 21),
    prisma.location
      .findMany({
        where: { deleted_at: null, is_active: true },
        orderBy: { id: "asc" },
        select: { id: true, slug: true, city: true, name: true },
      })
      .catch(() => []),
  ]);

  const cityCount = activeLocations.length || 2;
  const vb = about.videoBanner;

  return (
    <>
      <CustomHeadTags html={seoMeta?.custom_head_html} />
      <PageHeader
        title={seoMeta?.page_title?.trim() || "About PrimeRides"}
        breadcrumb={seoMeta?.breadcrumb_label?.trim() || "About Us"}
        containerClassName="pt-20 md:pt-28 pb-2"
      />

      <AboutStorySection about={about} locations={activeLocations} />

      <AboutSection
        fleetCount={fleetCount}
        cityCount={cityCount}
        sectionConfig={homepage.sections?.aboutSection}
      />

      <VideoBanner
        videoUrl={vb?.youtubeUrl}
        eyebrow={vb?.eyebrow}
        title={vb?.title}
        subtitle={vb?.subtitle}
        buttonText={vb?.buttonText}
        buttonHref={vb?.buttonHref}
        bgImage={vb?.bgImage}
      />

      <Testimonials
        initialTestimonials={liveTestimonials}
        sectionConfig={homepage.sections?.testimonialsSection}
      />

      <BottomSeoSection html={seoMeta?.bottom_seo_html} />
    </>
  );
}
