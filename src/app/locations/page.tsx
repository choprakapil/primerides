import React from "react";
import LocationsPageClient from "@/components/locations/LocationsPageClient";
import { getPageMeta } from "@/server/seo";

export async function generateMetadata() {
  const customMeta = await getPageMeta("/locations");
  return {
    title: customMeta?.meta_title || "PrimeRides Mobility Hubs - Delhi NCR & Lucknow Airport Desks",
    description:
      customMeta?.meta_description ||
      "Find PrimeRides vehicle dispatch and pickup hubs across Delhi IGI Airport, Gurugram Cyber Hub, Noida, Aerocity, and CCS International Airport Lucknow.",
    keywords: customMeta?.meta_keywords ? customMeta.meta_keywords.split(",") : undefined,
    openGraph: {
      title: customMeta?.og_title || customMeta?.meta_title || "PrimeRides Mobility Hubs",
      description: customMeta?.og_description || customMeta?.meta_description || "",
      images: customMeta?.og_image ? [customMeta.og_image] : undefined,
    },
  };
}

import { prisma } from "@/server/db/client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function LocationsPage() {
  let dbLocations: Array<{
    id: number;
    name: string;
    city: string;
    address?: string | null;
    slug: string;
    cars?: Array<{ name: string; fleet_count: number }>;
  }> = [];
  try {
    dbLocations = await prisma.location.findMany({
      where: { deleted_at: null, is_active: true },
      orderBy: { sort_order: "asc" },
      select: {
        id: true,
        name: true,
        city: true,
        address: true,
        slug: true,
        cars: {
          where: { deleted_at: null, is_available: true },
          select: { name: true, fleet_count: true },
          orderBy: { sort_order: "asc" },
        },
      },
    });
  } catch (error) {
    console.error("[Locations Page] Failed to query live locations:", error);
  }

  return <LocationsPageClient dbLocations={dbLocations} />;
}
