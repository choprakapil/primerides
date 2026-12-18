"use client";

import React, { useState } from "react";
import { MapPin } from "lucide-react";
import TrendArrowBadge from "../ui/TrendArrowBadge";

export interface LocationMetrics {
  id: number;
  city: string;
  state: string;
  activeCars: number;
  onTripCount: number;
  utilizationRate: number;
  settledRevenue: number;
  bookingsCount: number;
  color: string;
  popularModel: string;
}

interface LocationPerformanceBarChartProps {
  locations?: LocationMetrics[];
}

function formatInrShort(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "₹0";
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)}L`;
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

const EMPTY_LOCATIONS: LocationMetrics[] = [];

export default function LocationPerformanceBarChart({
  locations: initialLocations = EMPTY_LOCATIONS,
}: LocationPerformanceBarChartProps) {
  const [selectedCity, setSelectedCity] = useState<string>(initialLocations[0]?.city || "");
  const [locationsData, setLocationsData] = useState<LocationMetrics[]>(initialLocations);

  React.useEffect(() => {
    if (initialLocations.length === 0) return;
    setLocationsData(initialLocations);
    setSelectedCity((prev) => prev || initialLocations[0].city);
  }, [initialLocations]);

  React.useEffect(() => {
    if (initialLocations.length > 0) return;
    fetch("/api/v1/admin/locations")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const locList = Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.data?.locations)
          ? json.data.locations
          : [];
        if (locList.length > 0) {
          const mapped: LocationMetrics[] = locList.map((loc: any, idx: number) => ({
            id: loc.id ?? idx,
            city: loc.city || loc.name,
            state: loc.address ? loc.address.slice(0, 42) : loc.name || "Operational Hub",
            activeCars: Number(loc._count?.cars || 0),
            onTripCount: 0,
            utilizationRate: 0,
            settledRevenue: 0,
            bookingsCount: Number(loc._count?.bookings || 0),
            color: idx % 2 === 0 ? "#c59b27" : "#0ea5e9",
            popularModel: Number(loc._count?.bookings || 0) > 0 ? "View Bookings" : "No bookings yet",
          }));
          setLocationsData(mapped);
          if (mapped[0]?.city) setSelectedCity(mapped[0].city);
        }
      })
      .catch(() => {});
  }, [initialLocations.length]);

  const totalHubBookings = locationsData.reduce((sum, l) => sum + l.bookingsCount, 0);

  return (
    <div className="card h-100 border pastel-card pastel-card-sky">
      <div className="card-body p-4">
        {/* Header */}
        <div className="d-flex align-items-center justify-content-between mb-3 gap-2">
          <div className="d-flex align-items-center gap-2">
            <div className="avatar avatar-sm bg-sky-100 text-sky-700 rounded-circle d-flex align-items-center justify-content-center">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <h6 className="card-title mb-0 fw-bold text-dark">Hub Performance &amp; Revenue</h6>
              <span className="text-muted text-xs">Live city hub fleet, active trips &amp; settled proceeds</span>
            </div>
          </div>
          <TrendArrowBadge
            value={`${locationsData.length} ${locationsData.length === 1 ? "Hub" : "Hubs"}`}
            period={`${totalHubBookings} bookings`}
            pastelTheme="sky"
          />
        </div>

        {/* Location Comparison Cards */}
        {locationsData.length === 0 ? (
          <div className="py-5 text-center text-muted text-xs">
            No active rental hubs configured yet.
          </div>
        ) : (
          <div className="d-flex flex-column gap-3 mt-3">
            {locationsData.map((loc) => {
              const isSelected = selectedCity === loc.city;

              return (
                <div
                  key={loc.id}
                  onClick={() => setSelectedCity(loc.city)}
                  className={`p-3 rounded-4 border transition-all cursor-pointer ${
                    isSelected ? "bg-white shadow-sm border-sky-300" : "bg-light/60 border-transparent hover:bg-white"
                  }`}
                >
                  <div className="d-flex align-items-center justify-content-between mb-2 gap-2">
                    <div className="d-flex align-items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-circle shrink-0"
                        style={{ backgroundColor: loc.color }}
                      />
                      <div className="min-w-0">
                        <div className="fw-bold text-dark text-sm">{loc.city}</div>
                        <div className="text-[11px] text-muted text-truncate">{loc.state}</div>
                      </div>
                    </div>

                    <div className="text-end shrink-0">
                      <div className="fw-bold text-dark text-sm">{formatInrShort(loc.settledRevenue)}</div>
                      <span className="text-[10.5px] font-semibold text-muted">
                        {loc.bookingsCount} {loc.bookingsCount === 1 ? "Booking" : "Bookings"}
                      </span>
                    </div>
                  </div>

                  {/* Utilization Progress Bar */}
                  <div className="mb-1">
                    <div className="d-flex justify-content-between text-[11px] font-semibold text-muted mb-1">
                      <span>
                        Live Utilization ({loc.onTripCount} on trip / {loc.activeCars}{" "}
                        {loc.activeCars === 1 ? "Unit" : "Units"})
                      </span>
                      <span className="fw-bold text-dark">{loc.utilizationRate}%</span>
                    </div>
                    <div className="progress progress-sm rounded-pill bg-slate-200/80" style={{ height: "6px" }}>
                      <div
                        className="progress-bar rounded-pill"
                        role="progressbar"
                        style={{
                          width: `${loc.utilizationRate}%`,
                          backgroundColor: loc.color,
                          transition: "width 0.8s cubic-bezier(0.16, 1, 0.3, 1)",
                        }}
                        aria-valuenow={loc.utilizationRate}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      />
                    </div>
                  </div>

                  {/* Popular Model chip */}
                  <div className="d-flex align-items-center justify-content-between mt-2 pt-1 border-top border-light">
                    <span className="text-[10px] text-muted text-uppercase tracking-wider font-semibold">
                      Top Booked Vehicle
                    </span>
                    <span className="badge bg-light border text-muted rounded-pill text-[10px]">
                      {loc.popularModel}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
