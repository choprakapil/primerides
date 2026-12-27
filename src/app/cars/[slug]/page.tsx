import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getCarBySlug, getFleetCars } from "@/server/fleet";
import { getCurrentCustomer } from "@/server/auth/customer";
import { getSiteSettings, getSiteSettingsAsync, getContactConfigAsync } from "@/server/settings";
import { prisma } from "@/server/db/client";
import CarBookingCard from "@/components/CarBookingCard";
import CarGallery from "@/components/fleet/CarGallery";
import CarCard from "@/components/fleet/CarCard";
import PageHeader from "@/components/PageHeader";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import { buildPageMetadata, getPageMeta } from "@/server/seo";
import { formatCarDisplayName } from "@/components/fleet/types";
import { serializeForClient } from "@/server/utils/serialize-for-client";
import { normalizeRentalMode, resolveEffectiveChauffeurRate } from "@/lib/pricing";
import {
  ChevronLeft,
  Fuel,
  Gauge,
  Zap,
  Check,
  ShieldCheck,
  Award,
  Sparkles,
  Users,
  MapPin,
  Shield,
  Clock,
  Car as CarIcon,
  CreditCard,
  PhoneCall,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const car = await getCarBySlug(slug);
  if (!car || car.deleted_at || !car.is_available) {
    return buildPageMetadata(`/cars/${slug}`, {
      title: "Vehicle Not Found - PrimeRides",
      description: "The requested self-drive vehicle is currently unavailable. Browse verified SUVs and luxury cars on PrimeRides.",
    });
  }

  return buildPageMetadata(`/cars/${slug}`, {
    title: `${car.name} Rental in ${car.location?.city || "Delhi NCR"} - PrimeRides Luxury Self Drive`,
    description: `Book the ${car.name} (${car.brand}) with KM packages in ${car.location?.city || "Delhi NCR"}. Starting at ₹${Number(car.price_per_day).toLocaleString("en-IN")}.`,
  });
}

export default async function CarDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [car, customer, siteSettings, contactCfg, activeLocations, seoMeta] = await Promise.all([
    getCarBySlug(slug),
    getCurrentCustomer(),
    // Same source the authoritative server booking calculation reads (R-01).
    getSiteSettingsAsync().catch(() => getSiteSettings()),
    getContactConfigAsync().catch(() => null),
    prisma.location
      .findMany({
        where: { deleted_at: null, is_active: true },
        orderBy: { sort_order: "asc" },
        select: { id: true, name: true, city: true, address: true },
      })
      .catch(() => []),
    getPageMeta(`/cars/${slug}`),
  ]);

  if (!car || car.deleted_at || !car.is_available) {
    notFound();
  }

  const carCityKey = (car.location?.city || "").trim().toLowerCase();
  const cityMatchingLocations = carCityKey
    ? activeLocations.filter((l) => {
        const lCity = (l.city || "").trim().toLowerCase();
        const lName = (l.name || "").trim().toLowerCase();
        return lCity.includes(carCityKey) || carCityKey.includes(lCity) || lName.includes(carCityKey);
      })
    : activeLocations;
  const cityMatchingOffices = (contactCfg?.offices || []).filter((o) => {
    if (!carCityKey) return true;
    const text = `${o.title || ""} ${o.address || ""}`.toLowerCase();
    return text.includes(carCityKey) || (carCityKey.includes("delhi") && (text.includes("ncr") || text.includes("gurugram") || text.includes("noida")));
  });

  const dynamicPickupHubs = Array.from(
    new Set(
      [
        ...(car?.location
          ? [
              car.location.address
                ? `${car.location.name} (${car.location.address})`
                : car.location.name,
            ]
          : []),
        ...cityMatchingLocations.map((l) =>
          l.address ? `${l.name} (${l.address})` : l.name
        ),
        ...cityMatchingOffices.map((o) =>
          o.address ? `${o.title}: ${o.address.split("\n")[0].trim()}` : o.title
        ),
      ].filter(Boolean)
    )
  );
  const configuredGstRate =
    typeof siteSettings.gstRatePercentage === "number" && Number.isFinite(siteSettings.gstRatePercentage)
      ? siteSettings.gstRatePercentage
      : undefined;

  const carRentalMode = normalizeRentalMode((car as any).rental_mode);
  const resolvedChauffeurRate = resolveEffectiveChauffeurRate(
    (car as any).chauffeur_rate_per_day != null ? Number((car as any).chauffeur_rate_per_day) : null,
    siteSettings.defaultChauffeurRatePerDay
  );
  const rentalModeLabel =
    carRentalMode === "self_drive"
      ? "Self-Drive Luxury Car Rental"
      : carRentalMode === "chauffeur"
      ? "Chauffeur-Driven Luxury Car Rental"
      : "Self-Drive or Chauffeur-Driven Luxury Car Rental";

  // Fetch similar cars in same location for recommendations
  const relatedCars = await getFleetCars({
    locationId: car.location_id || undefined,
  });
  const otherCars = serializeForClient(
    relatedCars
      .filter((c) => c.id !== car.id)
      .slice(0, 3)
  );

  const pricePerDayNum = Number(car.price_per_day);
  const planDepositRaw = car.rental_plans?.[0]?.security_deposit;
  const securityDepositNum =
    planDepositRaw !== null && planDepositRaw !== undefined && Number(planDepositRaw) > 0
      ? Number(planDepositRaw)
      : car.security_deposit !== null && car.security_deposit !== undefined && Number(car.security_deposit) > 0
      ? Number(car.security_deposit)
      : Number(siteSettings.securityDepositDefault || 5000);
  const defaultExtraKmRate = car.rental_plans?.[0]?.extra_km_rate
    ? Number(car.rental_plans[0].extra_km_rate)
    : 7;

  const featuresList = (Array.isArray(car.features) && car.features.length > 0
    ? car.features
    : [
        "Flexible 300 km / 450 km / 600 km Package Options",
        "Comprehensive Commercial Insurance Included",
        "24/7 Roadside Emergency & Concierge Assistance",
        "Sanitized & Detailed Cabin Before Every Handover",
        "Active National FASTag Enabled",
        `Transparent ₹${defaultExtraKmRate}/km Extra KM Tariff with Zero Hidden Fees`,
        "Curbside Doorstep Delivery & Airport Pickup Available",
        "100% Refundable Security Deposit Policy",
      ]) as string[];

  return (
    <div
      className="min-h-screen bg-[#f8fafc] text-slate-900 pt-20 md:pt-28 pb-16 font-sans"
    >
      {/* Background Decorative Warm Gradient */}
      <div
        className="fixed inset-0 pointer-events-none z-0"
        style={{
          background:
            "radial-gradient(ellipse at 50% 10%, rgba(197, 155, 39, 0.08) 0%, transparent 60%)",
        }}
      />

      <div className="container relative z-10 space-y-4 md:space-y-6">
        {/* BREADCRUMB HEADER */}
        <PageHeader
          title={car.name}
          breadcrumb={car.name}
          parentHref="/cars"
          parentLabel="Fleet Inventory"
          containerClassName="p-0 bg-transparent"
          flush
        />

        {/* MAIN TITLE HEADER */}
        <div className="space-y-1">
          <h1 className="!text-2xl sm:!text-3xl lg:!text-[36px] font-extrabold text-[#0b0f19] tracking-tight font-heading leading-tight m-0">
            {car.name}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1 mb-0">
            {rentalModeLabel} in {car.location?.name || "Delhi NCR"}
          </p>
        </div>

        {/* HERO TWO-COLUMN WORKSPACE: MOBILE = MEDIA+SPECS -> BOOKING CARD -> OVERVIEW; DESKTOP = 7/5 SPLIT */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5 lg:gap-7 items-start">
          {/* ========================================================================= */}
          {/* 1. Vehicle Interactive Gallery & Compact Specs Grid */}
          {/* ========================================================================= */}
          <div className="order-1 lg:col-span-7 lg:col-start-1 lg:row-start-1 space-y-2.5 sm:space-y-3.5">
            {/* Vehicle Interactive Image Gallery */}
            <CarGallery
              primaryImage={car.primary_image}
              galleryImages={car.gallery_images as string[]}
              carName={car.name}
              brand={car.brand}
            />

            {/* Compact Quick Specs Grid (Thin Luxury Cards) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
              <div className="px-2.5 py-2 sm:px-3 sm:py-2.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs hover:border-[#c59b27]/60 transition-all">
                <div className="flex items-center gap-1.5 text-[#936e16] text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wide whitespace-nowrap">
                  <Users className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                  <span>Seating</span>
                </div>
                <p className="text-[13px] sm:text-sm font-extrabold text-[#0b0f19] mt-0.5 mb-0 leading-snug">{car.seats} Adults</p>
              </div>

              <div className="px-2.5 py-2 sm:px-3 sm:py-2.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs hover:border-[#c59b27]/60 transition-all">
                <div className="flex items-center gap-1.5 text-[#936e16] text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wide whitespace-nowrap">
                  <Gauge className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                  <span>Transmission</span>
                </div>
                <p className="text-[13px] sm:text-sm font-extrabold text-[#0b0f19] mt-0.5 mb-0 leading-snug">{car.transmission}</p>
              </div>

              <div className="px-2.5 py-2 sm:px-3 sm:py-2.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs hover:border-[#c59b27]/60 transition-all">
                <div className="flex items-center gap-1.5 text-[#936e16] text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wide whitespace-nowrap">
                  <Fuel className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                  <span>Fuel Type</span>
                </div>
                <p className="text-[13px] sm:text-sm font-extrabold text-[#0b0f19] mt-0.5 mb-0 leading-snug">{car.fuel_type}</p>
              </div>

              <div className="px-2.5 py-2 sm:px-3 sm:py-2.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs hover:border-[#c59b27]/60 transition-all">
                <div className="flex items-center gap-1.5 text-[#936e16] text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wide whitespace-nowrap">
                  {car.model_year ? (
                    <CarIcon className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                  ) : (
                    <Zap className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                  )}
                  <span>{car.model_year ? "Engine / Model" : "Engine Capacity"}</span>
                </div>
                <p className="text-[13px] sm:text-sm font-extrabold text-[#0b0f19] mt-0.5 mb-0 leading-snug">
                  {car.engine_hp || 1498} CC{car.model_year ? ` • ${car.model_year}` : ""}
                </p>
              </div>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* 2. Booking & Pricing Engine Card (2nd on mobile, sticky right col on desktop) */}
          {/* ========================================================================= */}
          <div className="order-2 lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-28 sm:lg:top-32">
            <Suspense fallback={<div className="rounded-3xl bg-white p-6 border border-slate-200 animate-pulse h-96" />}>
              <CarBookingCard
              car={{
                id: car.id,
                name: car.name,
                slug: car.slug,
                brand: car.brand,
                pricePerDay: pricePerDayNum,
                securityDeposit: securityDepositNum,
                primaryImage: car.primary_image || undefined,
                rentalMode: carRentalMode,
                chauffeurRatePerDay: resolvedChauffeurRate,
                location: car.location
                  ? {
                      id: car.location.id,
                      name: car.location.name,
                      city: car.location.city,
                      address: car.location.address,
                    }
                  : null,
                rentalPlans: car.rental_plans.map((p) => ({
                  id: p.id,
                  name: p.name,
                  plan_type: p.plan_type,
                  free_km: p.free_km,
                  price: Number(p.price),
                  security_deposit: Number(p.security_deposit),
                  extra_km_rate: Number(p.extra_km_rate),
                  duration_days: p.duration_days,
                })),
              }}
              customer={
                customer
                  ? {
                      id: customer.id,
                      fullName: customer.fullName,
                      phone: customer.phone,
                      email: customer.email,
                    }
                  : null
              }
              slug={slug}
              gstRatePercentage={configuredGstRate}
              pickupHubs={dynamicPickupHubs}
            />
            </Suspense>
          </div>

          {/* ========================================================================= */}
          {/* 3. Vehicle Overview Dossier (After pricing on mobile; below specs on desktop) */}
          {/* ========================================================================= */}
          <div className="order-3 lg:col-span-7 lg:col-start-1 lg:row-start-2">
            <div className="p-4 sm:p-5 lg:p-6 rounded-2xl sm:rounded-3xl bg-white border border-slate-200/90 shadow-[0_4px_24px_rgba(0,0,0,0.04)] flex flex-col gap-4 sm:gap-5">
              <div className="flex flex-col gap-2.5">
                <h2 className="!text-lg sm:!text-xl font-bold text-[#0b0f19] font-heading m-0 flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-amber-50 text-[#c59b27] flex items-center justify-center shrink-0">
                    <CarIcon className="w-4 h-4" />
                  </span>
                  <span>Vehicle Overview &amp; Driving Experience</span>
                </h2>
                <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed font-normal m-0">
                  {car.description ||
                    `The ${car.brand} ${car.name} is built for seamless highway journeys, weekend escapes, and city business itineraries. Stationed at ${car.location?.name || "our fleet hub"}, every booking comes with pre-trip inspection, sanitized interiors, fast-tag toll auto-debit, and 24/7 concierge assistance.`}
                </p>
              </div>

              {/* Inclusions Checkmarks */}
              <div className="flex flex-col gap-3">
                <h3 className="!text-xs sm:!text-sm font-bold uppercase tracking-wider text-slate-700 m-0 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </span>
                  <span>Guaranteed Inclusions with Every Booking</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {featuresList.map((feat, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#f8fafc] border border-slate-100 text-xs sm:text-[13px] text-slate-700 font-medium leading-snug"
                    >
                      <div className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 mt-0.5">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Fair Rental Policy & Security Deposit Guarantee */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-[#fffdf7] border border-[#e5b94f]/40 flex flex-col gap-2.5">
                <div className="flex items-center gap-2 font-bold text-xs sm:text-[13px] text-[#936e16] uppercase tracking-wider">
                  <CreditCard className="w-4 h-4 text-[#c59b27]" />
                  <span>Transparent Rental Policy &amp; Security Deposit</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs sm:text-[13px]">
                  <div>
                    <span className="text-[#0b0f19] font-bold block">100% Refundable Deposit</span>
                    <p className="text-xs text-slate-600 mt-1 mb-0 leading-relaxed">
                      ₹{securityDepositNum.toLocaleString("en-IN")} released within 24-48 hrs post-trip.
                    </p>
                  </div>
                  <div>
                    <span className="text-[#0b0f19] font-bold block">Fair Extra KM Tariff</span>
                    <p className="text-xs text-slate-600 mt-1 mb-0 leading-relaxed">
                      Flat ₹{defaultExtraKmRate}/km if your journey exceeds chosen package.
                    </p>
                  </div>
                  <div>
                    <span className="text-[#0b0f19] font-bold block">Fuel Policy</span>
                    <p className="text-xs text-slate-600 mt-1 mb-0 leading-relaxed">
                      Same-to-same return level. No inflated refueling markups.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* SIMILAR FLEET VEHICLES IN SAME HUB */}
        {/* ========================================================================= */}
        {otherCars.length > 0 && (
          <div className="pt-7 sm:pt-9 border-t border-slate-200">
            <div className="flex flex-wrap sm:flex-nowrap items-end justify-between gap-3 mb-5">
              <div className="min-w-0">
                <span className="text-[11px] font-bold text-[#936e16] uppercase tracking-widest block">
                  More Options
                </span>
                <h3 className="!text-lg sm:!text-2xl font-bold text-[#0b0f19] font-heading mt-0.5 mb-0 leading-snug">
                  Other Cars Available in {car.location?.city || "Delhi NCR"}
                </h3>
              </div>
              <Link
                href="/cars"
                className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#c59b27]/45 bg-[#fffdf7] text-xs font-bold text-[#936e16] hover:bg-[#090e1a] hover:text-[#f7d58b] hover:border-[#090e1a] transition-colors text-decoration-none"
              >
                <span>View All Fleet</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {otherCars.map((other) => (
                <CarCard key={other.id} car={other} variant="similar" />
              ))}
            </div>
          </div>
        )}
      </div>
      <CustomHeadTags html={seoMeta?.custom_head_html} />
      <BottomSeoSection html={seoMeta?.bottom_seo_html} />
    </div>
  );
}
