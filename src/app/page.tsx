import React from "react";
import HeroSection from "@/components/HeroSection";
import TrustBar from "@/components/TrustBar";
import ChooseLocation from "@/components/ChooseLocation";
import CarsCategory from "@/components/CarsCategory";
import OffersSection from "@/components/OffersSection";
import AboutSection from "@/components/AboutSection";
import Testimonials from "@/components/Testimonials";
import BlogSection from "@/components/BlogSection";
import FaqSection from "@/components/FaqSection";
import SeoContentSection, { LiveTariffRow } from "@/components/SeoContentSection";
import { getAboutConfigAsync, getHomepageConfigAsync } from "@/server/settings";
import { getFleetCars } from "@/server/fleet";
import { prisma } from "@/server/db/client";
import { getBlogs, getFaqs, getTestimonials } from "@/server/cms";
import { serializeForClient } from "@/server/utils/serialize-for-client";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [config, aboutConfig, liveFleet, activeCoupons, liveLocations, liveBlogs, liveFaqs, liveTestimonials] = await Promise.all([
    getHomepageConfigAsync(),
    getAboutConfigAsync(),
    getFleetCars().catch(() => []),
    prisma.coupon
      .findMany({
        where: {
          is_active: true,
          deleted_at: null,
          OR: [
            { valid_until: null },
            { valid_until: { gte: new Date() } },
          ],
        },
        take: 6,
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
  ]);

  // Compute real stationed vehicle counts per location from liveFleet
  const unitsByLocation = new Map<number, number>();
  for (const car of liveFleet) {
    if (car.location_id) {
      unitsByLocation.set(
        car.location_id,
        (unitsByLocation.get(car.location_id) || 0) + Number(car.fleet_count || 1)
      );
    }
  }
  const locationsWithCounts = liveLocations.map((loc) => ({
    ...loc,
    unitsCount: unitsByLocation.get(loc.id) || 0,
  }));

  // Build real live category tariff rows from active fleet in DB
  const tariffMap = new Map<
    string,
    { models: Set<string>; seats: Set<number>; minPrice: number }
  >();
  for (const car of liveFleet) {
    const categoryName = car.category?.name || "Luxury Fleet";
    const basePlanPrice =
      car.rental_plans && car.rental_plans.length > 0
        ? Math.min(...car.rental_plans.map((p: any) => Number(p.price || 0)))
        : Number(car.price_per_day || 0);
    const existing = tariffMap.get(categoryName);
    if (!existing) {
      tariffMap.set(categoryName, {
        models: new Set([car.name]),
        seats: new Set([car.seats]),
        minPrice: basePlanPrice,
      });
    } else {
      existing.models.add(car.name);
      existing.seats.add(car.seats);
      if (basePlanPrice > 0 && (existing.minPrice <= 0 || basePlanPrice < existing.minPrice)) {
        existing.minPrice = basePlanPrice;
      }
    }
  }
  const liveTariffRows: LiveTariffRow[] = Array.from(tariffMap.entries()).map(
    ([category, info]) => {
      const seatsArr = Array.from(info.seats).sort((a, b) => a - b);
      const seatLabel =
        seatsArr.length > 1
          ? `${seatsArr[0]}-${seatsArr[seatsArr.length - 1]} Seater`
          : `${seatsArr[0] || 5} Seater`;
      return {
        category,
        popularModels: Array.from(info.models).slice(0, 3).join(", "),
        seating: seatLabel,
        startingTariff:
          info.minPrice > 0
            ? `₹${Math.round(info.minPrice).toLocaleString("en-IN")} / day`
            : "Custom Quote",
        bestSuitedFor: "Self-Drive & Chauffeur Journeys",
      };
    }
  );

  const clientFleet = serializeForClient(liveFleet);
  const clientCoupons = serializeForClient(activeCoupons);
  const clientLocations = serializeForClient(locationsWithCounts);
  const clientBlogs = serializeForClient(liveBlogs);
  const clientFaqs = serializeForClient(liveFaqs);
  const clientTestimonials = serializeForClient(liveTestimonials);

  return (
    <>
      <HeroSection heroData={config.heroData} locations={clientLocations} />
      <TrustBar items={config.trustHighlights} />
      <ChooseLocation initialLocations={clientLocations} homepageHubs={config.hubs} />
      <CarsCategory initialCars={clientFleet} />
      <OffersSection initialOffers={clientCoupons} cmsOffers={config.offers} />
      <AboutSection aboutConfig={aboutConfig} />
      <Testimonials initialTestimonials={clientTestimonials} fallbackTestimonials={config.reviews} />
      <BlogSection initialBlogs={clientBlogs} />
      <FaqSection items={clientFaqs} />
      <SeoContentSection tariffRows={liveTariffRows} seoGuide={config.seoGuide} />
    </>
  );
}
