"use client";

import React from "react";
import Link from "next/link";
import DraggableDashboardGrid, { DashboardWidget } from "./ui/DraggableDashboardGrid";
import RevenueTrendAreaChart, { RevenueDataPoint } from "./charts/RevenueTrendAreaChart";
import FleetUtilizationDonutChart, { FleetCategorySegment } from "./charts/FleetUtilizationDonutChart";
import LocationPerformanceBarChart, { LocationMetrics } from "./charts/LocationPerformanceBarChart";
import LiveFleetTelemetryCard, { DispatchOperationsSummary } from "./charts/LiveFleetTelemetryCard";
import TrendArrowBadge from "./ui/TrendArrowBadge";
import {
  Car,
  CalendarCheck,
  ShieldCheck,
  Users,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  Check,
  AlertTriangle,
} from "lucide-react";

interface AdminDashboardOverviewProps {
  stats: {
    totalCars: number;
    availableModels: number;
    totalUnits: number;
    availableUnits: number;
    activeBookings: number;
    activeTrips: number;
    pendingKyc: number;
    totalCustomers: number;
    verifiedCustomers: number;
  };
  revenueTrend: {
    data7D: RevenueDataPoint[];
    data30D: RevenueDataPoint[];
    data12M: RevenueDataPoint[];
  };
  categorySegments: FleetCategorySegment[];
  hubMetrics: LocationMetrics[];
  dispatchSummary: DispatchOperationsSummary;
  recentBookings: any[];
}

const statusConfig: Record<
  string,
  { label: string; cls: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  confirmed: { label: "Confirmed", cls: "status-confirmed", Icon: CheckCircle2 },
  active: { label: "Active Trip", cls: "status-active", Icon: Clock },
  pending: { label: "Pending", cls: "status-pending", Icon: AlertCircle },
  completed: { label: "Completed", cls: "status-confirmed", Icon: Check },
  cancelled: { label: "Cancelled", cls: "status-cancelled", Icon: XCircle },
  expired: { label: "Expired", cls: "status-cancelled", Icon: AlertTriangle },
};

export default function AdminDashboardOverview({
  stats,
  revenueTrend,
  categorySegments,
  hubMetrics,
  dispatchSummary,
  recentBookings,
}: AdminDashboardOverviewProps) {
  const kpiCards = [
    {
      key: "totalCars",
      value: stats.totalCars,
      label: "Active Fleet Models",
      sub: `${stats.availableUnits} of ${stats.totalUnits} total units active across ${hubMetrics.length || 0} hub${hubMetrics.length === 1 ? "" : "s"}`,
      trendValue: `${stats.availableModels}/${stats.totalCars}`,
      trendPeriod: "live",
      trendTheme: "peach" as const,
      Icon: Car,
      iconBg: "kpi-icon-gold",
      accentClass: "kpi-card-gold",
    },
    {
      key: "activeBookings",
      value: stats.activeBookings,
      label: "Active & Confirmed",
      sub: `${stats.activeTrips} currently on trip right now`,
      trendValue: `${stats.activeTrips} on trip`,
      trendPeriod: "live",
      trendTheme: "mint" as const,
      Icon: CalendarCheck,
      iconBg: "kpi-icon-emerald",
      accentClass: "kpi-card-emerald",
    },
    {
      key: "pendingKyc",
      value: stats.pendingKyc,
      label: "Pending KYC Queue",
      sub: "Customer documents awaiting review",
      trendValue: stats.pendingKyc > 0 ? "Action Req" : "Clear",
      trendPeriod: "DL",
      trendTheme: "peach" as const,
      Icon: ShieldCheck,
      iconBg: "kpi-icon-amber",
      accentClass: "kpi-card-amber",
    },
    {
      key: "totalCustomers",
      value: stats.totalCustomers,
      label: "Registered Customers",
      sub: `${stats.verifiedCustomers} verified customer profile${stats.verifiedCustomers === 1 ? "" : "s"}`,
      trendValue: `${stats.verifiedCustomers} verified`,
      trendPeriod: "accounts",
      trendTheme: "sky" as const,
      Icon: Users,
      iconBg: "kpi-icon-sky",
      accentClass: "kpi-card-sky",
    },
  ];

  const widgets: DashboardWidget[] = [
    {
      id: "revenue-trend",
      title: "Settled Revenue & Bookings Trend",
      category: "Financials",
      colSpanClass: "col-12 col-xl-8",
      component: (
        <RevenueTrendAreaChart
          data7D={revenueTrend.data7D}
          data30D={revenueTrend.data30D}
          data12M={revenueTrend.data12M}
        />
      ),
    },
    {
      id: "fleet-donut",
      title: "Fleet Category Breakdown",
      category: "Operations",
      colSpanClass: "col-12 col-xl-4",
      component: (
        <FleetUtilizationDonutChart
          segments={categorySegments}
          availableUnits={stats.availableUnits}
          totalUnits={stats.totalUnits}
        />
      ),
    },
    {
      id: "location-bars",
      title: "Hub Performance & Revenue",
      category: "Regional",
      colSpanClass: "col-12 col-xl-6",
      component: <LocationPerformanceBarChart locations={hubMetrics} />,
    },
    {
      id: "live-telemetry",
      title: "Operations & Dispatch Status",
      category: "Operations",
      colSpanClass: "col-12 col-xl-6",
      component: <LiveFleetTelemetryCard dispatch={dispatchSummary} />,
    },
  ];

  const renderStatus = (status: string) => {
    const cfg = statusConfig[status];
    if (!cfg) return <span className="dash-status dash-status-default">{status}</span>;
    const { label, cls, Icon } = cfg;
    return (
      <span className={`dash-status ${cls}`}>
        <Icon className="w-3 h-3" />
        {label}
      </span>
    );
  };

  return (
    <div className="dash-overview">
      {/* ── KPI Cards ──────────────────────────────────── */}
      <div className="dash-kpi-grid">
        {kpiCards.map(({ key, value, label, sub, trendValue, trendPeriod, trendTheme, Icon, iconBg, accentClass }) => (
          <div key={key} className={`dash-kpi-card ${accentClass}`}>
            <div className="dash-kpi-top">
              <div className={`dash-kpi-icon ${iconBg}`}>
                <Icon className="w-5 h-5" />
              </div>
              <TrendArrowBadge value={trendValue} period={trendPeriod} pastelTheme={trendTheme} />
            </div>
            <div className="dash-kpi-label">{label}</div>
            <div className="dash-kpi-value">{value}</div>
            <div className="dash-kpi-sub">{sub}</div>
          </div>
        ))}
      </div>

      {/* ── Chart Widgets Grid ─────────────────────────── */}
      <DraggableDashboardGrid
        widgets={widgets}
        storageKey="primerides_admin_overview_widgets_v2"
      />

      {/* ── Recent Reservations Cards Grid ───────────────── */}
      <div className="dash-table-card">
        <div className="dash-table-header">
          <div>
            <h2 className="dash-table-title">Recent Trip Reservations</h2>
            <p className="dash-table-sub">Live booking requests, chauffeur options &amp; customer status</p>
          </div>
          <Link href="/admin/bookings" className="dash-table-view-all">
            View All
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="p-4">
          {recentBookings.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500">
              No reservations found.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {recentBookings.map((b) => (
                <Link
                  key={b.id}
                  href={`/admin/bookings?selected=${b.id}`}
                  className="admin-data-card p-4 flex flex-col justify-between gap-2.5 text-decoration-none"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <span className="dash-booking-id">#{b.booking_code || b.id}</span>
                    {renderStatus(b.status)}
                  </div>

                  <div className="space-y-1 text-xs">
                    <div className="font-bold text-[#090e1a] text-sm">
                      {b.customer?.full_name || b.full_name || "Customer"}
                    </div>
                    <div className="text-slate-500 font-mono text-[11px]">
                      {b.customer?.phone || b.phone || "—"}
                    </div>
                    <div className="font-semibold text-[#1c274c] pt-1">
                      {b.car?.name || b.car_name || "Vehicle"}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {b.with_chauffeur ? "Chauffeur-Driven" : "Self-Drive"}
                      {b.car?.fuel_type ? ` • ${b.car.fuel_type}` : ""}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="dash-hub-badge">
                      {b.location?.name || b.location?.city || "Unassigned"}
                    </span>
                    <span className="dash-amount font-black text-[#090e1a]">
                      ₹{Number(b.total_amount || 0).toLocaleString("en-IN")}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
