import React, { Suspense } from "react";
import PageHeader from "@/components/PageHeader";
import FleetSearchResults from "@/components/fleet/FleetSearchResults";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import { getFleetCarsWithAvailability, getPublicCategories } from "@/server/fleet";
import { buildPageMetadata, getPageMeta } from "@/server/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return buildPageMetadata("/cars", {
    title: "Verified Fleet Inventory & Live Pricing - PrimeRides Delhi NCR & Lucknow",
    description:
      "Explore PrimeRides verified self-drive fleet with live availability: 7-Seater Innova Crysta, Fortuner 4x4, Thar 4x4, Creta, Baleno and luxury cruisers with zero deposit.",
  });
}

export default async function CarsPage({
  searchParams,
}: {
  searchParams?: Promise<{ category?: string; filter?: string; location?: string }>;
} = {}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const category = resolvedParams.category || resolvedParams.filter;
  const location = resolvedParams.location;

  let initialCars: any[] = [];
  let initialCategories: Array<{ id: number; name: string; slug: string }> = [];
  const [seoMeta] = await Promise.all([getPageMeta("/cars")]);

  try {
    const [rawCars, rawCategories] = await Promise.all([
      getFleetCarsWithAvailability({
        categorySlug: category && category !== "all" ? category : undefined,
        locationSlug: location && location !== "all" ? location : undefined,
      }),
      getPublicCategories(),
    ]);
    initialCars = JSON.parse(JSON.stringify(rawCars));
    initialCategories = JSON.parse(JSON.stringify(rawCategories));
  } catch (err) {
    console.error("[CarsPage] Failed to load server-side fleet:", err);
  }

  return (
    <>
      <CustomHeadTags html={seoMeta?.custom_head_html} />
      <PageHeader
        title={seoMeta?.page_title?.trim() || "Verified Car Rental Fleet"}
        breadcrumb={seoMeta?.breadcrumb_label?.trim() || "Fleet Inventory"}
        containerClassName="pt-20 md:pt-28 pb-1.5"
      />
      <Suspense fallback={<div className="text-center py-12 text-slate-500 font-medium">Loading Live Fleet Inventory...</div>}>
        <FleetSearchResults initialCars={initialCars} initialCategories={initialCategories} />
      </Suspense>
      <BottomSeoSection html={seoMeta?.bottom_seo_html} />
    </>
  );
}
