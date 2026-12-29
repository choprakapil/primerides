"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import FleetSearchFilter, { FilterState } from "./FleetSearchFilter";
import CarSearchCard from "./CarSearchCard";
import {
  Car,
  MapPin,
  Calendar,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
  RotateCcw,
} from "lucide-react";
import { useFocusTrap } from "@/lib/useFocusTrap";
import { isMonthlyRentalPlan } from "@/lib/pricing";

interface FleetCategoryOption {
  id?: number;
  name: string;
  slug: string;
}

interface FleetLocationOption {
  id?: number;
  name: string;
  city: string;
  slug: string;
}

interface FleetSearchResultsProps {
  initialCars?: any[];
  initialCategories?: FleetCategoryOption[];
  initialLocations?: FleetLocationOption[];
}

function normalizeLocationParam(raw?: string | null): string {
  if (!raw) return "all";
  const lower = raw.trim().toLowerCase();
  if (!lower || lower === "all" || lower === "all cities") return "all";
  if (lower.includes("delhi") || lower.includes("ncr") || lower.includes("gurugram") || lower.includes("noida")) {
    return "delhi-ncr";
  }
  if (lower.includes("lucknow")) return "lucknow";
  return raw;
}

function normalizeCategoryParam(raw?: string | null): string {
  if (!raw) return "all";
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === "all") return "all";
  if (trimmed === "sedan") return "luxury";
  if (trimmed === "hatchbacks") return "hatchback";
  return raw;
}

export default function FleetSearchResults({
  initialCars = [],
  initialCategories = [],
  initialLocations = [],
}: FleetSearchResultsProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const searchParamsKey = searchParams?.toString() || "";
  const lastSyncedParamsKeyRef = useRef<string>(searchParamsKey);

  // Initialize filters from URL parameters if available (supporting canonical category as well as legacy filter and type)
  const initialLocation = normalizeLocationParam(searchParams?.get("location") || searchParams?.get("city"));
  const toDateInputValue = (raw?: string | null) => {
    const trimmed = (raw || "").trim();
    if (!trimmed) return "";
    const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : "";
  };
  const toTimeInputValue = (raw?: string | null) => {
    const trimmed = (raw || "").trim();
    if (!trimmed) return "10:00";
    const isoLocal = trimmed.match(/^\d{4}-\d{2}-\d{2}T(\d{2}:\d{2})/);
    if (isoLocal) return isoLocal[1];
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(parsed);
      const hh = parts.find((p) => p.type === "hour")?.value || "10";
      const mm = parts.find((p) => p.type === "minute")?.value || "00";
      return `${hh === "24" ? "00" : hh}:${mm}`;
    }
    return "10:00";
  };
  const initialStartDate = toDateInputValue(searchParams?.get("startDate"));
  const initialEndDate = toDateInputValue(searchParams?.get("endDate"));
  const initialStartTime = toTimeInputValue(searchParams?.get("startDate"));
  const initialEndTime = toTimeInputValue(searchParams?.get("endDate"));
  const initialPlanMode: "daily" | "monthly" =
    searchParams?.get("plan") === "monthly" ? "monthly" : "daily";
  const initialMonthsNum = (() => {
    const m = Number(searchParams?.get("months") || 0);
    return Number.isFinite(m) && m > 0 ? Math.min(60, Math.floor(m)) : 1;
  })();
  const [planMode, setPlanMode] = useState<"daily" | "monthly">(initialPlanMode);
  const [monthsCount, setMonthsCount] = useState<number>(initialMonthsNum);
  const rawInitialCategory = searchParams?.get("category") || searchParams?.get("filter") || searchParams?.get("type");
  const initialCategory = normalizeCategoryParam(rawInitialCategory);

  const [filters, setFilters] = useState<FilterState>({
    location: initialLocation,
    startDate: initialStartDate,
    startTime: initialStartTime,
    endDate: initialEndDate,
    endTime: initialEndTime,
    minPrice: 1500,
    maxPrice: 15000,
    category: initialCategory,
    transmission: "all",
    fuelType: "all",
    seats: "all",
    brand: "all",
  });

  const [sortBy, setSortBy] = useState<string>("popular");
  const [cars, setCars] = useState<any[]>(initialCars);
  const [dynamicCategories, setDynamicCategories] = useState<FleetCategoryOption[]>(initialCategories);
  const [dynamicLocations, setDynamicLocations] = useState<FleetLocationOption[]>(initialLocations);
  const [loading, setLoading] = useState(false);

  const dynamicBrands = useMemo(() => {
    const source = initialCars.length > 0 ? initialCars : cars;
    return Array.from(
      new Set(
        source
          .map((c: any) => String(c?.brand || "").trim())
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b));
  }, [initialCars, cars]);

  const maxFleetBudget = useMemo(() => {
    const source = initialCars.length > 0 ? initialCars : cars;
    const prices = source.map((c: any) => Number(c?.price_per_day || c?.rental_plans?.[0]?.price || 0)).filter(Boolean);
    const highest = prices.length > 0 ? Math.max(...prices) : 15000;
    return Math.max(15000, Math.ceil(highest / 1000) * 1000);
  }, [initialCars, cars]);

  const didMountFetchRef = useRef(false);
  useEffect(() => {
    setFilters((prev) =>
      prev.maxPrice >= 15000 && prev.maxPrice < maxFleetBudget
        ? { ...prev, maxPrice: maxFleetBudget }
        : prev
    );
  }, [maxFleetBudget]);

  useEffect(() => {
    if (initialCategories.length > 0) {
      setDynamicCategories(initialCategories);
      return;
    }
    fetch("/api/v1/categories")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.success && Array.isArray(json.data?.categories)) {
          setDynamicCategories(json.data.categories);
        }
      })
      .catch(() => {});
  }, [initialCategories]);

  useEffect(() => {
    if (initialLocations.length > 0) {
      setDynamicLocations(initialLocations);
      return;
    }
    fetch("/api/v1/locations")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const list = json?.data?.locations || json?.data;
        if (json?.success && Array.isArray(list)) {
          setDynamicLocations(list);
        }
      })
      .catch(() => {});
  }, [initialLocations]);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const filterModalRef = useFocusTrap({
    isOpen: isMobileDrawerOpen,
    onClose: () => setIsMobileDrawerOpen(false),
    initialFocus: "container",
  });

  // Sync state when route searchParams actually change (including clearing stale filters when returning to /cars)
  useEffect(() => {
    if (lastSyncedParamsKeyRef.current === searchParamsKey) return;
    lastSyncedParamsKeyRef.current = searchParamsKey;

    const rawCat = searchParams?.get("category") || searchParams?.get("filter") || searchParams?.get("type");
    const nextCat = normalizeCategoryParam(rawCat);
    const nextLocation = normalizeLocationParam(searchParams?.get("location") || searchParams?.get("city"));
    const nextStartDate = toDateInputValue(searchParams?.get("startDate"));
    const nextEndDate = toDateInputValue(searchParams?.get("endDate"));

    setFilters((prev) => ({
      ...prev,
      category: nextCat,
      location: nextLocation,
      startDate: nextStartDate,
      endDate: nextEndDate,
    }));
    setPlanMode(searchParams?.get("plan") === "monthly" ? "monthly" : "daily");
    const m = Number(searchParams?.get("months") || 0);
    setMonthsCount(Number.isFinite(m) && m > 0 ? Math.min(60, Math.floor(m)) : 1);
  }, [searchParams, searchParamsKey]);

  // Fetch cars when key query parameters change (skip redundant initial SSR fetch when already hydrated)
  useEffect(() => {
    if (!didMountFetchRef.current) {
      didMountFetchRef.current = true;
      const hasClientOnlyFilter =
        Boolean(filters.startDate) ||
        Boolean(filters.endDate) ||
        filters.transmission !== "all" ||
        filters.fuelType !== "all" ||
        filters.seats !== "all" ||
        filters.brand !== "all" ||
        filters.maxPrice < maxFleetBudget;
      if (initialCars.length > 0 && !hasClientOnlyFilter) {
        return;
      }
    }

    let isCancelled = false;

    async function fetchFilteredCars() {
      setLoading(true);
      try {
        const query = new URLSearchParams();
        if (filters.location && filters.location !== "all") {
          query.set("locationSlug", filters.location);
        }
        if (filters.startDate) {
          query.set("startDate", filters.startDate);
        }
        if (filters.endDate) {
          query.set("endDate", filters.endDate);
        }
        if (filters.category && filters.category !== "all") {
          query.set("categorySlug", filters.category);
        }
        if (filters.transmission && filters.transmission !== "all") {
          query.set("transmission", filters.transmission);
        }
        if (filters.fuelType && filters.fuelType !== "all") {
          query.set("fuelType", filters.fuelType);
        }
        if (filters.seats && filters.seats !== "all") {
          query.set("seats", filters.seats);
        }
        if (filters.brand && filters.brand !== "all") {
          query.set("brand", filters.brand);
        }
        if (filters.maxPrice < maxFleetBudget) {
          query.set("maxPrice", filters.maxPrice.toString());
        }

        const res = await fetch(`/api/v1/cars?${query.toString()}`);
        const data = await res.json();
        const carList = Array.isArray(data?.data?.cars)
          ? data.data.cars
          : Array.isArray(data?.data)
          ? data.data
          : [];
        if (!isCancelled && (data?.success || carList.length > 0)) {
          setCars(carList);
        }
      } catch (err) {
        console.error("Failed to load filtered cars:", err);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    }

    fetchFilteredCars();

    return () => {
      isCancelled = true;
    };
  }, [
    filters.location,
    filters.startDate,
    filters.endDate,
    filters.category,
    filters.transmission,
    filters.fuelType,
    filters.seats,
    filters.brand,
    filters.maxPrice,
    maxFleetBudget,
    initialCars.length,
  ]);

  const handleReset = () => {
    setSortBy("popular");
    setFilters({
      location: "all",
      startDate: "",
      startTime: "10:00",
      endDate: "",
      endTime: "10:00",
      minPrice: 1500,
      maxPrice: maxFleetBudget,
      category: "all",
      transmission: "all",
      fuelType: "all",
      seats: "all",
      brand: "all",
    });
    router.push("/cars");
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.location !== "all") count++;
    if (filters.category !== "all") count++;
    if (filters.transmission !== "all") count++;
    if (filters.fuelType !== "all") count++;
    if (filters.seats !== "all") count++;
    if (filters.brand !== "all") count++;
    if (filters.maxPrice < maxFleetBudget) count++;
    if (filters.startDate !== "") count++;
    return count;
  }, [filters, maxFleetBudget]);

  const sortedCars = useMemo(() => {
    return [...cars].sort((a, b) => {
      const getCarPrice = (car: any) => {
        const plans = Array.isArray(car.rental_plans) ? car.rental_plans : [];
        const matchingPlan =
          planMode === "monthly"
            ? plans.find((p: any) => isMonthlyRentalPlan(p))
            : plans.find((p: any) => !isMonthlyRentalPlan(p)) || plans[0];
        return matchingPlan?.price
          ? Number(matchingPlan.price)
          : Number(car.price_per_day);
      };

      if (sortBy === "price_asc") {
        return getCarPrice(a) - getCarPrice(b);
      }
      if (sortBy === "price_desc") {
        return getCarPrice(b) - getCarPrice(a);
      }
      if (sortBy === "name_asc") {
        return (a.name || "").localeCompare(b.name || "");
      }
      // default: 'popular'
      if (a.is_sold_out && !b.is_sold_out) return 1;
      if (!a.is_sold_out && b.is_sold_out) return -1;
      return (b.fleet_count || 1) - (a.fleet_count || 1);
    });
  }, [cars, sortBy, planMode]);

  const isAllCities = filters.location === "all" || !filters.location;
  const matchedLocation = dynamicLocations.find(
    (loc) =>
      loc.slug === filters.location ||
      loc.city?.toLowerCase() === filters.location.toLowerCase() ||
      loc.name?.toLowerCase() === filters.location.toLowerCase()
  );
  const activeCityName = isAllCities
    ? "All Cities"
    : matchedLocation?.city ||
      matchedLocation?.name ||
      (filters.location === "delhi-ncr"
        ? "Delhi NCR"
        : filters.location === "lucknow"
        ? "Lucknow"
        : filters.location.replace(/-/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase()));

  return (
    <div className="container pt-2.5 pb-12 md:pt-4 md:pb-16">
      {/* Standalone Filter Trigger Row (No Card Container) */}
      <div className="mb-4 flex flex-col gap-2.5 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          <button
            type="button"
            onClick={() => setIsMobileDrawerOpen(true)}
            className="inline-flex items-center justify-center gap-2 min-h-[38px] md:min-h-[34px] py-1.5 px-4 rounded-full bg-gradient-to-b from-[#fffbf0] to-[#fbf5e6] hover:from-[#fff8e7] hover:to-[#f5ecd4] text-[#855f13] hover:text-[#6c4c0b] border border-[#dfb34a] shadow-2xs hover:shadow-xs active:scale-97 transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0"
          >
            <div className="w-4.5 h-4.5 rounded-full bg-white/90 border border-[#dfb34a]/60 flex items-center justify-center text-[#936e16] group-hover:scale-105 transition-transform shrink-0">
              <SlidersHorizontal className="w-2.5 h-2.5 text-[#936e16]" />
            </div>
            <span className="text-xs font-semibold tracking-wide whitespace-nowrap">Filter Fleet</span>
            {(activeFilterCount > 0 || sortBy !== "popular") && (
              <span className="min-w-4 h-4 px-1 rounded-full bg-[#936e16] text-white text-[9.5px] font-semibold flex items-center justify-center shadow-2xs">
                {activeFilterCount + (sortBy !== "popular" ? 1 : 0)}
              </span>
            )}
          </button>

          {(activeFilterCount > 0 || sortBy !== "popular") && (
            <button
              onClick={handleReset}
              type="button"
              className="inline-flex items-center gap-1 min-h-[36px] md:min-h-[32px] text-xs font-medium text-amber-700 hover:text-amber-900 hover:underline transition-colors py-1 px-2 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3 text-amber-600 shrink-0" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Daily / Monthly Plan Mode Bar & Months Stepper */}
        <div className="flex flex-col min-[460px]:flex-row min-[460px]:flex-wrap min-[460px]:items-center gap-2 w-full md:w-auto md:justify-end">
          <div
            role="group"
            aria-label="Rental plan type"
            className="flex items-center p-1 rounded-full bg-slate-100 border border-slate-200/90 w-full min-[460px]:w-auto min-w-0"
          >
            <button
              type="button"
              aria-pressed={planMode === "daily"}
              onClick={() => setPlanMode("daily")}
              className={`flex-1 min-[460px]:flex-initial min-h-[36px] md:min-h-[32px] px-3.5 py-1.5 md:py-1 rounded-full text-xs md:text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer border-0 text-center ${
                planMode === "daily"
                  ? "bg-[#090e1a] text-[#f7d58b] shadow-2xs"
                  : "bg-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              Daily KM Plans
            </button>
            <button
              type="button"
              aria-pressed={planMode === "monthly"}
              onClick={() => setPlanMode("monthly")}
              className={`flex-1 min-[460px]:flex-initial min-h-[36px] md:min-h-[32px] px-3.5 py-1.5 md:py-1 rounded-full text-xs md:text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer border-0 text-center ${
                planMode === "monthly"
                  ? "bg-[#090e1a] text-[#f7d58b] shadow-2xs"
                  : "bg-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              Monthly Plans
            </button>
          </div>

          {planMode === "monthly" && (
            <div className="inline-flex items-center justify-between min-[460px]:justify-center gap-2 px-2 py-1 rounded-full bg-[#fffbf0] border border-[#dfb34a] shadow-2xs w-full min-[460px]:w-auto shrink-0">
              <button
                type="button"
                aria-label="Decrease months"
                disabled={monthsCount <= 1}
                onClick={() => setMonthsCount((m) => Math.max(1, m - 1))}
                className="w-8 h-8 md:w-7 md:h-7 rounded-full bg-white border border-slate-200 text-[#090e1a] font-bold text-sm md:text-xs flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0 active:scale-95 transition-transform"
              >
                −
              </button>
              <span className="text-xs md:text-[11px] font-extrabold text-[#855f13] px-2 tabular-nums whitespace-nowrap text-center">
                {monthsCount} {monthsCount === 1 ? "Month" : "Months"}
              </span>
              <button
                type="button"
                aria-label="Increase months"
                disabled={monthsCount >= 60}
                onClick={() => setMonthsCount((m) => Math.min(60, m + 1))}
                className="w-8 h-8 md:w-7 md:h-7 rounded-full bg-white border border-slate-200 text-[#090e1a] font-bold text-sm md:text-xs flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0 active:scale-95 transition-transform"
              >
                +
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Full-Width Cars Grid (4 Cards in a Row on Desktop) */}
      <div className="space-y-6">
        {loading ? (
          <div className="min-h-[360px] flex flex-col items-center justify-center bg-white rounded-3xl border border-slate-200 p-12 text-center">
            <RefreshCw className="w-8 h-8 text-[#c59b27] animate-spin mb-3" />
            <p className="text-sm font-bold text-[#0b0f19]">
              Checking Live Fleet Telemetry...
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Verifying real-time car availability in {activeCityName}
            </p>
          </div>
        ) : sortedCars.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-[#fffdf7] text-[#c59b27] border border-[#e5b94f]/40 mx-auto flex items-center justify-center shadow-xs">
              <Search className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#0b0f19] font-heading">
                No Cars Found For Selected Filters
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 font-sans">
                We could not find any vehicles matching all your criteria in{" "}
                {activeCityName}. Try changing dates or clearing some filters.
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0b0f19] text-[#c59b27] font-bold text-xs hover:bg-slate-800 transition-colors shadow-sm"
            >
              Clear All Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {sortedCars.map((car) => (
              <CarSearchCard
                key={car.id}
                car={car}
                startDate={filters.startDate}
                endDate={filters.endDate}
                planMode={planMode}
                months={planMode === "monthly" ? String(monthsCount) : undefined}
              />
            ))}
          </div>
        )}
      </div>

      {/* Filter Modal / Drawer (Responsive on Mobile & Desktop) */}
      {isMobileDrawerOpen && (
        <div
          className="fixed inset-0 z-[99999] overflow-y-auto flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fleet-filter-modal-title"
        >
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileDrawerOpen(false)}
            aria-hidden="true"
          />

          {/* Modal Container */}
           <div
             ref={filterModalRef}
             tabIndex={-1}
             className="relative bg-white rounded-2xl sm:rounded-3xl max-h-[calc(100dvh-16px)] sm:max-h-[85vh] w-[calc(100%-16px)] sm:w-full max-w-full sm:max-w-2xl md:max-w-3xl lg:max-w-4xl z-10 flex flex-col shadow-[0_25px_70px_rgba(0,0,0,0.25)] border border-slate-200/80 overflow-hidden animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 overscroll-contain my-2 sm:my-0 focus:outline-none"
           >
            {/* Header */}
             <div className="flex-shrink-0 flex items-center justify-between px-3.5 sm:px-6 py-3 border-b border-slate-100 bg-[#fcfbf9] gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-[#fffbf0] border border-[#dfb34a]/40 text-[#936e16] flex items-center justify-center shadow-2xs shrink-0">
                  <SlidersHorizontal className="w-4 h-4 text-[#936e16]" />
                </div>
                <div className="min-w-0">
                  <h3 id="fleet-filter-modal-title" className="pr-modal-title font-bold text-[#090e1a] font-heading truncate">
                    Filter Fleet Inventory
                  </h3>
                   <p className="hidden sm:block text-[11px] text-slate-400 font-light m-0">
                    Refine by city hub, trip dates, category &amp; vehicle specifications ({sortedCars.length} available)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-900 hover:underline transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3 text-amber-600 shrink-0" />
                    <span>Reset All</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  aria-label="Close filters modal"
                  className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Filters Body with flex-1 min-h-0 */}
             <div className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-6 py-3.5 space-y-4 overscroll-contain">
              <FleetSearchFilter
                filters={filters}
                onChange={setFilters}
                onReset={handleReset}
                totalResults={sortedCars.length}
                isMobileModal={true}
                sortBy={sortBy}
                onSortChange={setSortBy}
                dynamicCategories={dynamicCategories}
                dynamicLocations={dynamicLocations}
                dynamicBrands={dynamicBrands}
                maxBudgetCeiling={maxFleetBudget}
              />
            </div>

            {/* Footer CTA */}
             <div className="flex-shrink-0 px-4 sm:px-7 py-3.5 pb-[max(14px,env(safe-area-inset-bottom))] border-t border-slate-100 bg-white flex flex-wrap items-center justify-between gap-3">
               <div className="hidden sm:block text-xs text-slate-500 font-light">
                {activeFilterCount > 0 ? (
                  <span>
                    <strong className="font-semibold text-slate-800">{activeFilterCount}</strong> active filters applied
                  </span>
                ) : (
                  <span>Showing all available verified vehicles</span>
                )}
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {(activeFilterCount > 0 || sortBy !== "popular") && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="flex-1 sm:flex-initial py-2 px-4 rounded-full border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 text-xs font-medium whitespace-nowrap transition-all cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className="flex-1 sm:flex-initial py-2.5 px-6 rounded-full bg-gradient-to-r from-[#c59b27] via-[#d4a838] to-[#b88d22] hover:brightness-105 text-[#0b0f19] font-semibold text-xs tracking-wide text-center whitespace-nowrap shadow-xs active:scale-98 transition-all cursor-pointer"
                >
                  View {sortedCars.length} {sortedCars.length === 1 ? "Vehicle" : "Vehicles"} →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
