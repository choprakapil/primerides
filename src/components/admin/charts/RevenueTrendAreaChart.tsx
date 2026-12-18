"use client";

import React, { useState } from "react";
import { TrendingUp } from "lucide-react";
import TrendArrowBadge from "../ui/TrendArrowBadge";

export interface RevenueDataPoint {
  label: string;
  revenue: number; // in INR
  trips: number;
}

export interface RevenueTrendProps {
  data7D?: RevenueDataPoint[];
  data30D?: RevenueDataPoint[];
  data12M?: RevenueDataPoint[];
}

function formatRevenueCompact(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "₹0";
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}k`;
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

const EMPTY_POINTS: RevenueDataPoint[] = [];

export default function RevenueTrendAreaChart({
  data7D = EMPTY_POINTS,
  data30D = EMPTY_POINTS,
  data12M = EMPTY_POINTS,
}: RevenueTrendProps) {
  const [period, setPeriod] = useState<"7D" | "30D" | "12M">("7D");
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [chartData, setChartData] = useState<{
    data7D: RevenueDataPoint[];
    data30D: RevenueDataPoint[];
    data12M: RevenueDataPoint[];
  }>({
    data7D,
    data30D,
    data12M,
  });

  React.useEffect(() => {
    if (data7D.length === 0 && data30D.length === 0 && data12M.length === 0) return;
    setChartData({ data7D, data30D, data12M });
  }, [data7D, data30D, data12M]);

  React.useEffect(() => {
    if (data7D.length > 0 || data30D.length > 0 || data12M.length > 0) return;
    fetch("/api/v1/admin/dashboard/revenue")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.data) {
          setChartData({
            data7D: json.data.data7D || [],
            data30D: json.data.data30D || [],
            data12M: json.data.data12M || [],
          });
        }
      })
      .catch(() => {});
  }, [data7D.length, data30D.length, data12M.length]);

  const activeData =
    period === "7D"
      ? chartData.data7D
      : period === "30D"
      ? chartData.data30D
      : chartData.data12M;

  const periodRevenueTotal = activeData.reduce((sum, d) => sum + Number(d.revenue || 0), 0);
  const periodTripsTotal = activeData.reduce((sum, d) => sum + Number(d.trips || 0), 0);

  // Chart Dimensions
  const width = 600;
  const height = 240;
  const paddingX = 45;
  const paddingY = 30;

  const rawMax = activeData.length > 0 ? Math.max(...activeData.map((d) => d.revenue)) : 0;
  const maxRevenue = rawMax > 0 ? rawMax * 1.15 : 1;

  // Calculate coordinates safely even when series has 0 revenue or 1 point
  const points = activeData.map((d, i) => {
    const ratioX = activeData.length > 1 ? i / (activeData.length - 1) : 0.5;
    const x = paddingX + ratioX * (width - paddingX * 2);
    const ratioY = rawMax > 0 ? d.revenue / maxRevenue : 0;
    const y = height - paddingY - ratioY * (height - paddingY * 2);
    return { x, y, data: d };
  });

  // Generate smooth cubic bezier SVG path
  const buildSmoothPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return "";
    if (pts.length === 1) return `M ${pts[0].x},${pts[0].y}`;
    let d = `M ${pts[0].x},${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i === 0 ? 0 : i - 1];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      d += ` C ${cp1x},${cp1y} ${cp2x},${cp2y} ${p2.x},${p2.y}`;
    }
    return d;
  };

  const linePath = buildSmoothPath(points);
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x},${height - paddingY} L ${points[0].x},${height - paddingY} Z`
      : "";

  const activePoint =
    points.length > 0
      ? hoverIndex !== null && points[hoverIndex]
        ? points[hoverIndex]
        : points[points.length - 1]
      : null;

  return (
    <div className="card h-100 border pastel-card pastel-card-lavender">
      <div className="card-body p-4">
        {/* Header with Title, Period Switcher, and Verified DB Summary Badge */}
        <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
          <div>
            <div className="d-flex align-items-center gap-2 flex-wrap">
              <div className="avatar avatar-sm bg-amber-100 text-amber-800 rounded-circle d-flex align-items-center justify-content-center">
                <TrendingUp className="w-4 h-4" />
              </div>
              <h6 className="card-title mb-0 fw-bold text-dark">Settled Revenue &amp; Bookings Trend</h6>
              <TrendArrowBadge
                value={formatRevenueCompact(periodRevenueTotal)}
                period={`${period} settled`}
                pastelTheme={periodRevenueTotal > 0 ? "mint" : "peach"}
              />
            </div>
            <p className="text-muted small mb-0 mt-1">
              Captured &amp; settled payments and reservations from live database records.
            </p>
          </div>

          {/* Period Toggle Pills */}
          <div className="admin-pill-bar admin-pill-bar--sm" role="tablist" aria-label="Revenue chart timeframe">
            {(["7D", "30D", "12M"] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={period === p}
                onClick={() => {
                  setPeriod(p);
                  setHoverIndex(null);
                }}
                className={`admin-pill-btn ${period === p ? "active" : ""}`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* Highlight Stats Bar */}
        <div className="d-flex align-items-baseline gap-3 mb-2 pt-1 flex-wrap">
          <div>
            <span className="text-muted text-[11px] font-medium text-uppercase tracking-wider">
              {hoverIndex !== null && activePoint
                ? `${activePoint.data.label} Settled`
                : `${period} Settled Proceeds`}
            </span>
            <div className="fs-5 mb-0 fw-semibold text-slate-800">
              {hoverIndex !== null && activePoint
                ? formatRevenueCompact(activePoint.data.revenue)
                : formatRevenueCompact(periodRevenueTotal)}
            </div>
          </div>
          <div className="border-start ps-3">
            <span className="text-muted text-[11px] font-medium text-uppercase tracking-wider">
              {hoverIndex !== null && activePoint ? `${activePoint.data.label} Bookings` : `${period} Reservations`}
            </span>
            <div className="fs-6 mb-0 fw-medium text-slate-700">
              {hoverIndex !== null && activePoint ? activePoint.data.trips : periodTripsTotal}{" "}
              {(hoverIndex !== null && activePoint ? activePoint.data.trips : periodTripsTotal) === 1
                ? "Booking"
                : "Bookings"}
            </div>
          </div>
        </div>

        {/* Interactive SVG Area Chart */}
        {points.length === 0 ? (
          <div className="py-5 text-center text-muted text-xs">
            No settled revenue or reservation trend data available yet.
          </div>
        ) : (
          <div className="position-relative w-100 mt-2" style={{ overflow: "visible" }}>
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-100 h-auto"
              style={{ maxHeight: "210px" }}
              onMouseLeave={() => setHoverIndex(null)}
            >
              <defs>
                <linearGradient id="lavenderGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#c59b27" stopOpacity="0.34" />
                  <stop offset="70%" stopColor="#e5b94f" stopOpacity="0.12" />
                  <stop offset="100%" stopColor="#fdf6e2" stopOpacity="0" />
                </linearGradient>

                <linearGradient id="strokeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#8d6910" />
                  <stop offset="50%" stopColor="#c59b27" />
                  <stop offset="100%" stopColor="#d8a834" />
                </linearGradient>
              </defs>

              {[0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                const y = height - paddingY - ratio * (height - paddingY * 2);
                return (
                  <line
                    key={idx}
                    x1={paddingX}
                    y1={y}
                    x2={width - paddingX}
                    y2={y}
                    stroke="#f1f5f9"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                );
              })}

              <path d={areaPath} fill="url(#lavenderGradient)" />
              <path
                d={linePath}
                fill="none"
                stroke="url(#strokeGradient)"
                strokeWidth="2.5"
                strokeLinecap="round"
              />

              {hoverIndex !== null && activePoint && (
                <line
                  x1={activePoint.x}
                  y1={paddingY}
                  x2={activePoint.x}
                  y2={height - paddingY}
                  stroke="#c59b27"
                  strokeDasharray="3 3"
                  strokeWidth="1.5"
                />
              )}

              {points.map((pt, idx) => {
                const isCurrent = hoverIndex === idx || (hoverIndex === null && idx === points.length - 1);
                return (
                  <g
                    key={idx}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoverIndex(idx)}
                  >
                    <rect
                      x={pt.x - 20}
                      y={0}
                      width={40}
                      height={height}
                      fill="transparent"
                    />
                    {isCurrent && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="9"
                        fill="#c59b27"
                        fillOpacity="0.22"
                        className="animate-pulse"
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isCurrent ? 5 : 3.5}
                      fill="#ffffff"
                      stroke="#c59b27"
                      strokeWidth="2.5"
                    />
                    <text
                      x={pt.x}
                      y={height - 8}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={isCurrent ? "500" : "400"}
                      fill={isCurrent ? "#090e1a" : "#94a3b8"}
                    >
                      {pt.data.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}
