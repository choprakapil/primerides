"use client";

import React from "react";
import {
  MapPin,
  Calendar,
  Filter,
  RotateCcw,
  SlidersHorizontal,
  ArrowUpDown,
  Fuel,
  Gauge,
  Users,
  Car,
  Check,
} from "lucide-react";

export interface FilterState {
  location: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  minPrice: number;
  maxPrice: number;
  category: string;
  transmission: string;
  fuelType: string;
  seats: string;
  brand: string;
}

interface DynamicCategoryOption {
  id?: number;
  name: string;
  slug: string;
}

interface DynamicLocationOption {
  id?: number;
  name: string;
  city: string;
  slug: string;
}

interface FleetSearchFilterProps {
  filters: FilterState;
  onChange: (filters: FilterState) => void;
  onReset: () => void;
  totalResults: number;
  isMobileModal?: boolean;
  sortBy?: string;
  onSortChange?: (sortBy: string) => void;
  dynamicCategories?: DynamicCategoryOption[];
  dynamicLocations?: DynamicLocationOption[];
  dynamicBrands?: string[];
  maxBudgetCeiling?: number;
}

export default function FleetSearchFilter({
  filters,
  onChange,
  onReset,
  totalResults,
  isMobileModal = false,
  sortBy = "popular",
  onSortChange,
  dynamicCategories = [],
  dynamicLocations = [],
  dynamicBrands = [],
  maxBudgetCeiling = 15000,
}: FleetSearchFilterProps) {
  const updateFilter = (key: keyof FilterState, value: any) => {
    onChange({
      ...filters,
      [key]: value,
    });
  };

  const categories =
    dynamicCategories.length > 0
      ? [
          { label: "All Categories", value: "all" },
          ...dynamicCategories.map((c) => ({ label: c.name, value: c.slug })),
        ]
      : [
          { label: "All Categories", value: "all" },
          { label: "7-Seater SUVs", value: "suv" },
          { label: "Compact SUVs", value: "compact-suv" },
          { label: "4x4 & Adventure", value: "adventure" },
          { label: "Hatchbacks", value: "hatchback" },
          { label: "Luxury Sedans", value: "luxury" },
        ];

  const transmissions = [
    { label: "All", value: "all" },
    { label: "Automatic", value: "Automatic" },
    { label: "Manual", value: "Manual" },
  ];

  const fuelTypes = [
    { label: "All", value: "all" },
    { label: "Petrol", value: "Petrol" },
    { label: "Diesel", value: "Diesel" },
    { label: "Hybrid", value: "Hybrid" },
    { label: "Electric", value: "Electric" },
  ];

  const seatingOptions = [
    { label: "All", value: "all" },
    { label: "5 Seater", value: "5" },
    { label: "7 Seater", value: "7" },
    { label: "8 Seater", value: "8" },
  ];

  const locationOptions = React.useMemo(() => {
    const base = [{ label: "All Cities", value: "all" }];
    if (dynamicLocations.length > 0) {
      const seen = new Set<string>();
      for (const loc of dynamicLocations) {
        const val = loc.slug || loc.city;
        if (!val || seen.has(val)) continue;
        seen.add(val);
        const cleanLabel = loc.name
          ? loc.name.replace(/\s+hub$/i, "").trim()
          : loc.city.replace(/^Self Drive Car Rental in\s+/i, "").trim();
        base.push({ label: cleanLabel || loc.city, value: val });
      }
      return base;
    }
    return [
      { label: "All Cities", value: "all" },
      { label: "Delhi NCR", value: "delhi-ncr" },
      { label: "Lucknow", value: "lucknow" },
    ];
  }, [dynamicLocations]);

  const brands = React.useMemo(() => {
    if (dynamicBrands.length > 0) {
      return [
        { label: "All Brands", value: "all" },
        ...dynamicBrands.map((b) => ({ label: b, value: b })),
      ];
    }
    return [
      { label: "All Brands", value: "all" },
      { label: "Toyota", value: "Toyota" },
      { label: "Maruti Suzuki", value: "Maruti Suzuki" },
      { label: "Mahindra", value: "Mahindra" },
      { label: "Hyundai", value: "Hyundai" },
    ];
  }, [dynamicBrands]);

  const todayLocalDate = React.useMemo(() => {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
    return local.toISOString().slice(0, 10);
  }, []);

  const hasActiveFilters =
    filters.location !== "all" ||
    filters.category !== "all" ||
    filters.transmission !== "all" ||
    filters.fuelType !== "all" ||
    filters.seats !== "all" ||
    filters.brand !== "all" ||
    filters.minPrice > 1500 ||
    filters.maxPrice < maxBudgetCeiling ||
    filters.startDate !== "" ||
    filters.endDate !== "" ||
    sortBy !== "popular";

  const containerClasses = isMobileModal
    ? "bg-white p-1 space-y-4"
    : "bg-white rounded-3xl border border-slate-200/90 shadow-[0_4px_24px_rgba(0,0,0,0.04)] p-4 sticky top-28 space-y-4";

  const Component = isMobileModal ? "div" : "aside";

  return (
    <Component className={containerClasses}>
      {/* Header (Desktop only; mobile drawer has its own header) */}
      {!isMobileModal && (
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-amber-50 text-amber-600 border border-amber-200/50 flex items-center justify-center flex-shrink-0 shadow-2xs">
              <SlidersHorizontal className="w-3 h-3 text-amber-600" />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 text-[13px] leading-tight font-heading">
                Filter Fleet
              </h3>
              <p className="text-[10.5px] text-slate-400 font-sans">{totalResults} vehicles available</p>
            </div>
          </div>

          {hasActiveFilters && (
            <button
              onClick={onReset}
              type="button"
              className="flex-shrink-0 inline-flex items-center gap-1 text-[10.5px] font-medium text-amber-700 hover:text-amber-800 hover:underline transition-colors py-0.5 px-1.5"
            >
              <RotateCcw className="w-2.5 h-2.5 text-amber-600" />
              <span>Reset</span>
            </button>
          )}
        </div>
      )}

      {/* Grid container: 2 columns on tablet/desktop when in modal */}
      <div className={isMobileModal ? "grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-8" : "space-y-4"}>
        {/* Column 1: Sort Order, City Hub, Trip Dates, Daily Budget, Vehicle Category */}
        <div className="space-y-3.5 min-w-0">
          {onSortChange && (
            <div className="space-y-1.5 pb-2.5 border-b border-slate-100">
              <label
                htmlFor="fleet-filter-sort"
                id="fleet-filter-sort-label"
                className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 !flex items-center"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mr-2" />
                <span>Sort Vehicles By</span>
              </label>
              <select
                id="fleet-filter-sort"
                name="sortBy"
                aria-label="Sort cars"
                aria-labelledby="fleet-filter-sort-label"
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value)}
                className="w-full text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-xl px-3 py-2 focus:bg-white focus:border-[#dfb34a] focus:outline-none transition-all cursor-pointer shadow-2xs"
              >
                <option value="popular">Popularity &amp; Stock</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="name_asc">Model Name (A-Z)</option>
              </select>
            </div>
          )}

          {/* 1. Location Selection - Clean Self-Sizing Pills (Zero Bar Overflow) */}
          <div className="space-y-1.5">
            <div id="fleet-filter-city-label" className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 !flex items-center">
              <MapPin className="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mr-2" />
              <span>Pickup City Hub</span>
            </div>
            <div role="group" aria-labelledby="fleet-filter-city-label" className="flex flex-wrap gap-1.5">
              {locationOptions.map((loc) => {
                const isSelected = filters.location === loc.value;
                return (
                  <button
                    key={loc.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => updateFilter("location", loc.value)}
                    className={`py-1.5 px-3 text-[11px] rounded-full border transition-all duration-200 whitespace-nowrap shrink-0 ${
                      isSelected
                        ? "bg-[#fff8e6] text-[#855f13] border-[#c59b27] font-semibold shadow-2xs"
                        : "bg-slate-50 hover:bg-white text-slate-700 border-slate-200 font-medium hover:text-slate-900 hover:border-slate-300"
                    }`}
                  >
                    {loc.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Rental Trip Dates */}
          <div className="space-y-1.5 pt-2.5 border-t border-slate-100">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 !flex items-center">
              <Calendar className="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mr-2" />
              <span>Trip Dates &amp; Availability</span>
            </div>
            <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2">
              <div className="min-w-0">
                <label htmlFor="fleet-filter-start-date" className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block mb-1">
                  Pickup Date
                </label>
                <input
                  id="fleet-filter-start-date"
                  name="startDate"
                  aria-label="Rental pickup date"
                  type="date"
                  value={filters.startDate}
                  min={todayLocalDate}
                  onChange={(e) => updateFilter("startDate", e.target.value)}
                  className="w-full min-w-0 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl px-3 py-1.5 focus:border-[#c59b27] focus:outline-none transition-all shadow-2xs"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="fleet-filter-end-date" className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block mb-1">
                  Return Date
                </label>
                <input
                  id="fleet-filter-end-date"
                  name="endDate"
                  aria-label="Rental return date"
                  type="date"
                  value={filters.endDate}
                  min={filters.startDate || undefined}
                  onChange={(e) => updateFilter("endDate", e.target.value)}
                  className="w-full min-w-0 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl px-3 py-1.5 focus:border-[#c59b27] focus:outline-none transition-all shadow-2xs"
                />
              </div>
            </div>
            {filters.startDate && filters.endDate && (
              <p className="text-[10.5px] font-medium text-emerald-700 bg-emerald-50/70 border border-emerald-200/70 px-2.5 py-1 rounded-xl flex items-center gap-1.5 m-0">
                <span className="font-bold text-emerald-600">✓</span>
                <span>Live unit stock verified for selected dates</span>
              </p>
            )}
          </div>

          {/* 3. Price Range Slider */}
          <div className="space-y-1.5 pt-2.5 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="fleet-filter-budget" className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                Daily Budget (Max)
              </label>
              <span className="text-xs font-bold text-[#855f13] whitespace-nowrap">
                ₹{filters.maxPrice.toLocaleString("en-IN")}/day
              </span>
            </div>
            <input
              id="fleet-filter-budget"
              name="maxPrice"
              aria-label="Maximum daily rental budget"
              type="range"
              min="1500"
              max={maxBudgetCeiling}
              step="500"
              value={Math.min(filters.maxPrice, maxBudgetCeiling)}
              aria-valuemin={1500}
              aria-valuemax={maxBudgetCeiling}
              aria-valuenow={Math.min(filters.maxPrice, maxBudgetCeiling)}
              aria-valuetext={`₹${Math.min(filters.maxPrice, maxBudgetCeiling).toLocaleString("en-IN")} per day`}
              onChange={(e) => updateFilter("maxPrice", Number(e.target.value))}
              className="w-full accent-amber-600 cursor-pointer h-1.5"
            />
            <div className="flex justify-between text-[10px] font-medium text-slate-400">
              <span>₹1,500</span>
              <span>₹{Math.round((1500 + maxBudgetCeiling) / 2).toLocaleString("en-IN")}</span>
              <span>₹{maxBudgetCeiling.toLocaleString("en-IN")}+</span>
            </div>
          </div>

          {/* 4. Car Category / Body Type - Clean Wrapped Pills */}
          <div className="space-y-1.5 pt-2.5 border-t border-slate-100">
            <div id="fleet-filter-category-label" className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 !flex items-center">
              <Car className="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mr-2" />
              <span>Vehicle Category</span>
            </div>
            <div role="group" aria-labelledby="fleet-filter-category-label" className="flex flex-wrap gap-1.5">
              {categories.map((cat) => {
                const isSelected = filters.category === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => updateFilter("category", cat.value)}
                    className={`py-1.5 px-3 text-[11px] rounded-full border transition-all duration-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      isSelected
                        ? "bg-[#fff8e6] text-[#855f13] border-[#c59b27] font-semibold shadow-2xs"
                        : "bg-slate-50 hover:bg-white text-slate-700 border-slate-200 font-medium hover:text-slate-900 hover:border-slate-300"
                    }`}
                  >
                    <span>{cat.label}</span>
                    {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-[#c59b27] flex-shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Column 2: Transmission, Fuel Type, Seating Capacity, Make / Brand */}
        <div className="space-y-3.5 min-w-0">
          {/* 5. Transmission - Clean Self-Sizing Pills */}
          <div className="space-y-1.5 pt-2.5 md:pt-0 border-t border-slate-100 md:border-t-0">
            <div id="fleet-filter-transmission-label" className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 !flex items-center">
              <Gauge className="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mr-2" />
              <span>Transmission</span>
            </div>
            <div role="group" aria-labelledby="fleet-filter-transmission-label" className="flex flex-wrap gap-1.5">
              {transmissions.map((tr) => {
                const isSelected = filters.transmission === tr.value;
                return (
                  <button
                    key={tr.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => updateFilter("transmission", tr.value)}
                    className={`py-1.5 px-3 text-[11px] rounded-full border transition-all duration-200 whitespace-nowrap shrink-0 ${
                      isSelected
                        ? "bg-[#fff8e6] text-[#855f13] border-[#c59b27] font-semibold shadow-2xs"
                        : "bg-slate-50 hover:bg-white text-slate-700 border-slate-200 font-medium hover:text-slate-900 hover:border-slate-300"
                    }`}
                  >
                    {tr.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6. Fuel Type - Clean Wrapped Pills */}
          <div className="space-y-1.5 pt-2.5 border-t border-slate-100">
            <div id="fleet-filter-fuel-label" className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 !flex items-center">
              <Fuel className="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mr-2" />
              <span>Fuel Type</span>
            </div>
            <div role="group" aria-labelledby="fleet-filter-fuel-label" className="flex flex-wrap gap-1.5">
              {fuelTypes.map((fuel) => {
                const isSelected = filters.fuelType === fuel.value;
                return (
                  <button
                    key={fuel.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => updateFilter("fuelType", fuel.value)}
                    className={`py-1.5 px-3 text-[11px] rounded-full border transition-all duration-200 whitespace-nowrap shrink-0 ${
                      isSelected
                        ? "bg-[#fff8e6] text-[#855f13] border-[#c59b27] font-semibold shadow-2xs"
                        : "bg-slate-50 hover:bg-white text-slate-700 border-slate-200 font-medium hover:text-slate-900 hover:border-slate-300"
                    }`}
                  >
                    {fuel.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 7. Seating Capacity - Clean Self-Sizing Pills */}
          <div className="space-y-1.5 pt-2.5 border-t border-slate-100">
            <div id="fleet-filter-seats-label" className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 !flex items-center">
              <Users className="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mr-2" />
              <span>Seating Capacity</span>
            </div>
            <div role="group" aria-labelledby="fleet-filter-seats-label" className="flex flex-wrap gap-1.5">
              {seatingOptions.map((seat) => {
                const isSelected = filters.seats === seat.value;
                return (
                  <button
                    key={seat.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => updateFilter("seats", seat.value)}
                    className={`py-1.5 px-3 text-[11px] rounded-full border transition-all duration-200 whitespace-nowrap shrink-0 ${
                      isSelected
                        ? "bg-[#fff8e6] text-[#855f13] border-[#c59b27] font-semibold shadow-2xs"
                        : "bg-slate-50 hover:bg-white text-slate-700 border-slate-200 font-medium hover:text-slate-900 hover:border-slate-300"
                    }`}
                  >
                    {seat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 8. Brand */}
          <div className="space-y-1.5 pt-2.5 border-t border-slate-100">
            <label htmlFor="fleet-filter-brand" id="fleet-filter-brand-label" className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 !flex items-center">
              <Filter className="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mr-2" />
              <span>Make / Manufacturer</span>
            </label>
            <select
              id="fleet-filter-brand"
              name="brand"
              aria-label="Filter by vehicle make or brand"
              aria-labelledby="fleet-filter-brand-label"
              value={filters.brand}
              onChange={(e) => updateFilter("brand", e.target.value)}
              className="w-full text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-xl px-3 py-2 focus:bg-white focus:border-[#dfb34a] focus:outline-none transition-all cursor-pointer shadow-2xs"
            >
              {brands.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </Component>
  );
}
