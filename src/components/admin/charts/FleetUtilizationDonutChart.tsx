"use client";

import React, { useState } from "react";
import { PieChart } from "lucide-react";
import TrendArrowBadge from "../ui/TrendArrowBadge";

export interface FleetCategorySegment {
  id: string;
  name: string;
  percentage: number;
  count: number;
  color: string;
  pastelBg: string;
}

interface FleetUtilizationDonutChartProps {
  segments?: FleetCategorySegment[];
  availableUnits?: number;
  totalUnits?: number;
}

const EMPTY_SEGMENTS: FleetCategorySegment[] = [];

export default function FleetUtilizationDonutChart({
  segments: initialSegments = EMPTY_SEGMENTS,
  availableUnits: initialAvailableUnits,
  totalUnits: initialTotalUnits,
}: FleetUtilizationDonutChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [segments, setSegments] = useState<FleetCategorySegment[]>(initialSegments);
  const [availableCount, setAvailableCount] = useState<number | undefined>(initialAvailableUnits);

  React.useEffect(() => {
    if (initialSegments.length === 0 && initialAvailableUnits === undefined) return;
    setSegments(initialSegments);
    setAvailableCount(initialAvailableUnits);
  }, [initialSegments, initialAvailableUnits]);

  React.useEffect(() => {
    if (initialSegments.length > 0) return;
    fetch("/api/v1/cars")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const cars = Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.data?.cars)
          ? json.data.cars
          : [];
        if (cars.length === 0) return;

        const catMap: Record<string, number> = {};
        let totalUnitSum = 0;
        let readyUnitSum = 0;
        cars.forEach((c: any) => {
          const units = Number(c.fleet_count || 1);
          const catName = c.category?.name || "Uncategorized";
          catMap[catName] = (catMap[catName] || 0) + units;
          totalUnitSum += units;
          if (c.is_available !== false) readyUnitSum += units;
        });

        const colors = [
          { color: "#c59b27", pastelBg: "#fdf5dd" },
          { color: "#0ea5e9", pastelBg: "#e0f2fe" },
          { color: "#10b981", pastelBg: "#d1fae5" },
          { color: "#f59e0b", pastelBg: "#fef3c7" },
        ];

        const calculated = Object.entries(catMap).map(([name, count], idx) => ({
          id: `cat-${idx}`,
          name,
          count,
          percentage: totalUnitSum > 0 ? Math.round((count / totalUnitSum) * 100) : 0,
          color: colors[idx % colors.length].color,
          pastelBg: colors[idx % colors.length].pastelBg,
        }));

        setSegments(calculated);
        setAvailableCount(readyUnitSum);
      })
      .catch(() => {});
  }, [initialSegments.length]);

  // SVG Geometry
  const size = 200;
  const center = size / 2;
  const radius = 76;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;

  let currentOffset = 0;

  const activeSegment = hoveredId ? segments.find((s) => s.id === hoveredId) : null;
  const totalUnits = initialTotalUnits ?? segments.reduce((sum, s) => sum + s.count, 0);
  const readyUnits = availableCount ?? totalUnits;
  const readyPct = totalUnits > 0 ? Math.round((readyUnits / totalUnits) * 100) : 0;

  return (
    <div className="card h-100 border pastel-card pastel-card-mint">
      <div className="card-body p-4">
        {/* Header */}
        <div className="d-flex align-items-center justify-content-between mb-3 gap-2">
          <div className="d-flex align-items-center gap-2">
            <div className="avatar avatar-sm bg-emerald-100 text-emerald-700 rounded-circle d-flex align-items-center justify-content-center">
              <PieChart className="w-4 h-4" />
            </div>
            <div>
              <h6 className="card-title mb-0 fw-bold text-dark">Fleet Category Breakdown</h6>
              <span className="text-muted text-xs">Inventory distribution by category</span>
            </div>
          </div>
          <TrendArrowBadge
            value={totalUnits > 0 ? `${readyPct}%` : "0 Units"}
            period={totalUnits > 0 ? "ready" : "fleet"}
            pastelTheme={totalUnits > 0 ? "mint" : "peach"}
          />
        </div>

        {segments.length === 0 ? (
          <div className="py-5 text-center text-muted text-xs">
            No active vehicles found in fleet inventory.
          </div>
        ) : (
          <>
            {/* Chart & Central Metric */}
            <div className="d-flex align-items-center justify-content-center my-2 position-relative">
              <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="transform -rotate-90">
                <circle
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke="#f1f5f9"
                  strokeWidth={strokeWidth}
                />

                {segments.map((seg) => {
                  const strokeDasharray = `${(seg.percentage / 100) * circumference} ${circumference}`;
                  const strokeDashoffset = -currentOffset;
                  currentOffset += (seg.percentage / 100) * circumference;
                  const isHovered = hoveredId === seg.id;

                  return (
                    <circle
                      key={seg.id}
                      cx={center}
                      cy={center}
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                      strokeDasharray={strokeDasharray}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="round"
                      style={{
                        transition: "all 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
                        cursor: "pointer",
                        opacity: hoveredId && !isHovered ? 0.45 : 1,
                      }}
                      onMouseEnter={() => setHoveredId(seg.id)}
                      onMouseLeave={() => setHoveredId(null)}
                    />
                  );
                })}
              </svg>

              {/* Central Metric Badge */}
              <div className="position-absolute top-50 start-50 translate-middle text-center user-select-none pointer-events-none">
                {activeSegment ? (
                  <div className="animate-in zoom-in-95 duration-200">
                    <div className="fs-4 mb-0 fw-semibold text-slate-700">{activeSegment.percentage}%</div>
                    <div className="text-[10px] font-medium text-slate-500 text-uppercase tracking-wider">
                      {activeSegment.count} {activeSegment.count === 1 ? "Unit" : "Units"}
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="fs-4 mb-0 fw-semibold text-slate-700">{totalUnits}</div>
                    <div className="text-[10px] font-medium text-slate-500 text-uppercase tracking-wider">
                      Total Units
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Legend Chips */}
            <div className="row g-2 mt-2 pt-1">
              {segments.map((seg) => {
                const isHovered = hoveredId === seg.id;
                return (
                  <div key={seg.id} className="col-6">
                    <div
                      onMouseEnter={() => setHoveredId(seg.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      className={`d-flex align-items-center justify-content-between p-2 rounded-3 border transition-all cursor-pointer ${
                        isHovered ? "bg-white shadow-sm border-dark/20 scale-102" : "bg-light/60 border-transparent"
                      }`}
                    >
                      <div className="d-flex align-items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-circle shrink-0"
                          style={{ backgroundColor: seg.color }}
                        />
                        <span className="text-xs font-semibold text-dark text-truncate">
                          {seg.name}
                        </span>
                      </div>
                      <span className="text-xs font-bold text-muted ms-1">
                        {seg.percentage}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
