import React, { Suspense } from "react";
import PageHeader from "@/components/PageHeader";
import FleetSearchResults from "@/components/fleet/FleetSearchResults";
import { getFleetCarsWithAvailability, getPublicCategories } from "@/server/fleet";
import { getFleetConfigAsync } from "@/server/settings";

export const metadata = {
  title: "Verified Fleet Inventory & Live Pricing - PrimeRides Delhi NCR & Lucknow",
  description:
    "Explore PrimeRides verified self-drive fleet with live availability: 7-Seater Innova Crysta, Fortuner 4x4, Thar 4x4, Creta, Baleno and luxury cruisers with zero deposit.",
};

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
  const fleetConfig = await getFleetConfigAsync();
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
      <PageHeader
        title={fleetConfig.title}
        breadcrumb="Fleet Inventory"
        containerClassName="pt-20 md:pt-28 pb-1.5"
      />
      <Suspense fallback={<div className="text-center py-12 text-slate-500 font-medium">Loading Live Fleet Inventory...</div>}>
        <FleetSearchResults initialCars={initialCars} initialCategories={initialCategories} />
      </Suspense>
    </>
  );
}
