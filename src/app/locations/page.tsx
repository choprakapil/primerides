import React from "react";
import LocationsPageClient from "@/components/locations/LocationsPageClient";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import { buildPageMetadata, getPageMeta } from "@/server/seo";
import { prisma } from "@/server/db/client";
import { getHomepageConfigAsync, getLocationsPageCmsConfigAsync } from "@/server/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return buildPageMetadata("/locations", {
    title: "PrimeRides Mobility Hubs - Delhi NCR & Lucknow Airport Desks",
    description:
      "Find PrimeRides vehicle dispatch and pickup hubs across Delhi IGI Airport, Gurugram Cyber Hub, Noida, Aerocity, and CCS International Airport Lucknow.",
  });
}

export default async function LocationsPage() {
  const [locsResult, homepage, locationsCms, seoMeta] = await Promise.all([
    prisma.location
      .findMany({
        where: { deleted_at: null, is_active: true },
        orderBy: { sort_order: "asc" },
        select: { id: true, name: true, city: true, address: true, slug: true },
      })
      .catch((error) => {
        console.error("[Locations Page] Failed to query live locations:", error);
        return [];
      }),
    getHomepageConfigAsync(),
    getLocationsPageCmsConfigAsync(),
    getPageMeta("/locations"),
  ]);

  const legacyStrip = homepage.pages?.locationsPage;

  return (
    <>
      <CustomHeadTags html={seoMeta?.custom_head_html} />
      <LocationsPageClient
        dbLocations={locsResult}
        cmsConfig={{
          ...locationsCms,
          stripText: locationsCms.stripText || legacyStrip?.stripText || "",
          primaryButtonText: locationsCms.primaryButtonText || legacyStrip?.primaryButtonText || "Browse Live Fleet",
          primaryButtonHref: locationsCms.primaryButtonHref || legacyStrip?.primaryButtonHref || "/cars",
          secondaryButtonText: locationsCms.secondaryButtonText || legacyStrip?.secondaryButtonText || "WhatsApp Concierge",
        }}
        pageConfig={{
          title: seoMeta?.page_title?.trim() || "Delhi NCR & Lucknow Mobility Networks",
          breadcrumb: seoMeta?.breadcrumb_label?.trim() || "Airport Hubs & Locations",
        }}
      />
      <BottomSeoSection html={seoMeta?.bottom_seo_html} />
    </>
  );
}
