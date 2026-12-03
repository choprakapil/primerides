"use client";

import React from "react";
import Link from "next/link";
import DraggableDashboardGrid, { DashboardWidget } from "../admin/ui/DraggableDashboardGrid";
import TrendArrowBadge from "../admin/ui/TrendArrowBadge";
import {
  CalendarCheck,
  Car,
  ShieldCheck,
  CreditCard,
  ArrowRight,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  PhoneCall,
  MessageCircle,
  MapPin,
  FileCheck,
  ShieldAlert,
  Fuel,
  Sparkles,
} from "lucide-react";
import { formatIstDate } from "@/lib/dates";

interface CustomerDashboardOverviewProps {
  customer: any;
  activeBooking: any;
  recentBookings: any[];
  stats: {
    totalBookings: number;
    activeTrips: number;
    totalSpent: number;
    hasVerifiedDL: boolean;
  };
}

export default function CustomerDashboardOverview({
  customer,
  activeBooking,
  recentBookings,
  stats,
}: CustomerDashboardOverviewProps) {
  const latestBooking = activeBooking || (recentBookings && recentBookings.length > 0 ? recentBookings[0] : null);

  // Real operational widgets replacing dummy VIP points & fake charts
  const widgets: DashboardWidget[] = [
    {
      id: "customer-reservation-hub",
      title: "Current Reservation & Handover Checklist",
      category: "Operations",
      colSpanClass: "col-12 col-xl-7",
      component: (
        <div className="card h-100 border pastel-card pastel-card-sky shadow-2xs">
          <div className="card-body p-4 d-flex flex-column justify-content-between">
            {latestBooking ? (
              <div>
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <div className="d-flex align-items-center gap-2">
                    <div className="avatar avatar-sm bg-sky-100 text-sky-700 rounded-circle d-flex align-items-center justify-content-center">
                      <Car className="w-4 h-4 text-sky-600" />
                    </div>
                    <div>
                      <h6 className="card-title mb-0 fw-bold text-dark">
                        {activeBooking ? "Active On-Road Journey" : "Next Scheduled Reservation"}
                      </h6>
                      <span className="text-muted text-xs">
                        Ref #{latestBooking.booking_code} • {latestBooking.location?.name || "Delhi NCR Hub"}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`badge rounded-pill px-3 py-1 text-xs fw-bold ${
                      latestBooking.status === "confirmed"
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-300"
                        : latestBooking.status === "active"
                        ? "bg-sky-50 text-sky-800 border border-sky-300"
                        : "bg-amber-50 text-amber-900 border border-amber-300"
                    }`}
                  >
                    {latestBooking.status === "confirmed"
                      ? "Confirmed"
                      : latestBooking.status === "active"
                      ? "Active Trip"
                      : "Pending Settlement"}
                  </span>
                </div>

                {/* Car Spec Banner */}
                <div className="bg-white border rounded-3 p-3 mb-3 shadow-2xs">
                  <div className="row align-items-center g-2">
                    <div className="col-12 col-md-7">
                      <h5 className="fw-bold text-dark mb-1">{latestBooking.car?.name}</h5>
                      <div className="d-flex flex-wrap align-items-center gap-2 text-xs text-muted">
                        <span>{latestBooking.car?.transmission || "Automatic"}</span>
                        <span>•</span>
                        <span>{latestBooking.car?.fuel_type || "Diesel"}</span>
                        <span>•</span>
                        <span>{latestBooking.pricing_tier_name || "300 KM Package"}</span>
                      </div>
                    </div>
                    <div className="col-12 col-md-5 text-md-end">
                      <div className="text-xs text-muted">Total Rental Amount</div>
                      <div className="h5 mb-0 fw-bold text-dark">
                        ₹{Number(latestBooking.total_amount || 0).toLocaleString("en-IN")}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Handover Requirements List */}
                <div className="d-flex flex-column gap-2 mb-3">
                  <div className="d-flex align-items-center justify-content-between p-2.5 rounded-2 bg-light/70 border text-xs">
                    <div className="d-flex align-items-center gap-2">
                      {stats.hasVerifiedDL ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                      )}
                      <span className="fw-semibold text-dark">Driving License Verification</span>
                    </div>
                    {stats.hasVerifiedDL ? (
                      <span className="badge bg-emerald-50 text-emerald-800 border border-emerald-300">
                        Verified
                      </span>
                    ) : (
                      <Link
                        href="/account/documents"
                        className="btn btn-xs btn-outline-warning text-amber-900 border-amber-300 fw-bold rounded-pill px-2.5 py-0.5"
                      >
                        Upload DL
                      </Link>
                    )}
                  </div>

                  <div className="d-flex align-items-center justify-content-between p-2.5 rounded-2 bg-light/70 border text-xs">
                    <div className="d-flex align-items-center gap-2">
                      {latestBooking.status === "confirmed" || latestBooking.status === "active" ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      )}
                      <span className="fw-semibold text-dark">Rental Settlement &amp; Security Deposit</span>
                    </div>
                    {latestBooking.status === "confirmed" || latestBooking.status === "active" ? (
                      <span className="badge bg-emerald-50 text-emerald-800 border border-emerald-300">
                        Settled
                      </span>
                    ) : (
                      <Link
                        href="/account/payments"
                        className="btn btn-xs btn-primary fw-bold rounded-pill px-2.5 py-0.5"
                      >
                        Pay ₹{Number(latestBooking.total_amount || 0).toLocaleString("en-IN")}
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-4 my-auto">
                <Car className="w-10 h-10 text-sky-400 mx-auto mb-2" />
                <h6 className="fw-bold text-dark mb-1">No Active Reservations</h6>
                <p className="text-muted text-xs mb-3">
                  You do not have any vehicle bookings scheduled right now. Explore our verified fleet stationed in Delhi NCR and Lucknow hubs.
                </p>
                <Link href="/cars" className="btn btn-primary btn-sm rounded-pill px-4 fw-bold">
                  Browse Available Fleet
                </Link>
              </div>
            )}

            {latestBooking && (
              <div className="pt-3 border-top d-flex align-items-center justify-content-between">
                <div className="text-xs text-muted">
                  Trip Schedule:{" "}
                  <strong className="text-dark">
                    {formatIstDate(latestBooking.start_date, { day: "numeric", month: "short" })}
                  </strong>{" "}
                  to{" "}
                  <strong className="text-dark">
                    {formatIstDate(latestBooking.end_date, { day: "numeric", month: "short" })}
                  </strong>
                </div>
                <Link
                  href={`/account/bookings?selected=${latestBooking.id}`}
                  className="btn btn-sm btn-white border shadow-2xs rounded-pill px-3 fw-bold text-xs"
                >
                  View Details &amp; Pass
                </Link>
              </div>
            )}
          </div>
        </div>
      ),
    },
    {
      id: "customer-concierge-hub",
      title: "24/7 Fleet Concierge & Roadside Support",
      category: "Support",
      colSpanClass: "col-12 col-xl-5",
      component: (
        <div className="card h-100 border pastel-card pastel-card-peach shadow-2xs">
          <div className="card-body p-4 d-flex flex-column justify-content-between">
            <div>
              {/* Header */}
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <div className="avatar avatar-sm bg-amber-100 text-amber-800 rounded-circle d-flex align-items-center justify-content-center">
                    <PhoneCall className="w-4 h-4 text-amber-700" />
                  </div>
                  <div>
                    <h6 className="card-title mb-0 fw-bold text-dark">Prime Support Desk</h6>
                    <span className="text-muted text-xs">Direct hub operations &amp; assistance</span>
                  </div>
                </div>
                <span className="badge bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-pill px-2.5 py-0.5 text-xs">
                  24/7 Active
                </span>
              </div>

              {/* Hub Contacts */}
              <div className="d-flex flex-column gap-2 mb-3">
                <div className="p-3 bg-white border border-amber-200/70 rounded-3 shadow-2xs">
                  <div className="text-xs font-bold text-dark mb-1 d-flex align-items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-600" />
                    <span>Delhi NCR Fleet Hub</span>
                  </div>
                  <div className="d-flex align-items-center justify-content-between mt-1">
                    <span className="text-xs text-muted">+91 88000 03304</span>
                    <a
                      href="tel:+918800003304"
                      className="btn btn-xs btn-white border text-dark fw-bold rounded-pill px-2.5 py-0.5 shadow-2xs hover:bg-light"
                    >
                      Call Hub
                    </a>
                  </div>
                </div>

                <div className="p-3 bg-white border border-amber-200/70 rounded-3 shadow-2xs">
                  <div className="text-xs font-bold text-dark mb-1 d-flex align-items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-600" />
                    <span>Lucknow Airport Hub &amp; Emergency</span>
                  </div>
                  <div className="d-flex align-items-center justify-content-between mt-1">
                    <span className="text-xs text-muted">+91 90453 01702</span>
                    <a
                      href="tel:+919045301702"
                      className="btn btn-xs btn-white border text-dark fw-bold rounded-pill px-2.5 py-0.5 shadow-2xs hover:bg-light"
                    >
                      Call Hub
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* Direct WhatsApp Action */}
            <div className="pt-3 border-top border-amber-200/60 d-flex align-items-center justify-content-between">
              <span className="text-xs text-muted">Instant WhatsApp Desk:</span>
              <a
                href="https://wa.me/919045301702?text=Hello%20PrimeRides%2C%20I%20need%20assistance%20with%20my%20rental%20reservation."
                target="_blank"
                rel="noreferrer"
                className="btn btn-sm btn-success text-white rounded-pill d-inline-flex align-items-center gap-1.5 px-3 py-1 font-bold text-xs shadow-2xs"
                style={{ backgroundColor: "#15803d", borderColor: "#15803d" }}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Chat on WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      ),
    },
  ];

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case "confirmed":
        return (
          <span className="badge rounded-pill bg-emerald-50 text-emerald-800 border border-emerald-300 d-inline-flex align-items-center gap-1 px-2.5 py-1 text-xs fw-semibold">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            Confirmed
          </span>
        );
      case "active":
        return (
          <span className="badge rounded-pill bg-sky-50 text-sky-800 border border-sky-300 d-inline-flex align-items-center gap-1 px-2.5 py-1 text-xs fw-semibold">
            <Clock className="w-3 h-3 text-sky-600" />
            Active Trip
          </span>
        );
      case "pending":
        return (
          <span className="badge rounded-pill bg-amber-50 text-amber-900 border border-amber-300 d-inline-flex align-items-center gap-1 px-2.5 py-1 text-xs fw-semibold">
            <AlertCircle className="w-3 h-3 text-amber-600" />
            Pending Payment
          </span>
        );
      case "cancelled":
        return (
          <span className="badge rounded-pill bg-rose-50 text-rose-800 border border-rose-300 d-inline-flex align-items-center gap-1 px-2.5 py-1 text-xs fw-semibold">
            <XCircle className="w-3 h-3 text-rose-600" />
            Cancelled
          </span>
        );
      default:
        return (
          <span className="badge rounded-pill bg-slate-100 text-slate-700 border border-slate-300 px-2.5 py-1 text-xs fw-semibold">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      {/* 4 Directional Pastel KPI Cards */}
      <div className="row g-3">
        {/* Total Bookings */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card h-100 border pastel-card pastel-card-lavender">
            <div className="card-body p-3.5">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <div className="avatar avatar-md rounded-circle bg-purple-100 text-purple-700 d-flex align-items-center justify-content-center">
                  <CalendarCheck className="w-5 h-5" />
                </div>
                <TrendArrowBadge
                  value={stats.totalBookings > 0 ? `${stats.totalBookings} Bookings` : "New Customer"}
                  period="history"
                  pastelTheme="lavender"
                />
              </div>
              <div className="text-muted text-xs font-semibold text-uppercase tracking-wider">
                Total Reservations
              </div>
              <div className="h3 mb-0 fw-bold text-dark mt-0.5">{stats.totalBookings}</div>
              <div className="text-[11px] text-muted mt-1">
                Lifetime reservations on PrimeRides
              </div>
            </div>
          </div>
        </div>

        {/* Active Trips */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card h-100 border pastel-card pastel-card-sky">
            <div className="card-body p-3.5">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <div className="avatar avatar-md rounded-circle bg-sky-100 text-sky-700 d-flex align-items-center justify-content-center">
                  <Car className="w-5 h-5" />
                </div>
                <TrendArrowBadge
                  value={stats.activeTrips > 0 ? "On Road" : "Ready"}
                  period="status"
                  pastelTheme="sky"
                />
              </div>
              <div className="text-muted text-xs font-semibold text-uppercase tracking-wider">
                Live Trips
              </div>
              <div className="h3 mb-0 fw-bold text-dark mt-0.5">{stats.activeTrips}</div>
              <div className="text-[11px] text-muted mt-1">
                Current active vehicle rentals
              </div>
            </div>
          </div>
        </div>

        {/* KYC Driving License Status */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card h-100 border pastel-card pastel-card-mint">
            <div className="card-body p-3.5">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <div className="avatar avatar-md rounded-circle bg-emerald-100 text-emerald-800 d-flex align-items-center justify-content-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <TrendArrowBadge
                  value={stats.hasVerifiedDL ? "Verified" : "Pending"}
                  period="DL Gate"
                  pastelTheme={stats.hasVerifiedDL ? "mint" : "peach"}
                />
              </div>
              <div className="text-muted text-xs font-semibold text-uppercase tracking-wider">
                Handover Gate
              </div>
              <div className="h5 mb-0 fw-bold text-dark mt-0.5">
                {stats.hasVerifiedDL ? "Handover Ready" : "DL Required"}
              </div>
              <div className="text-[11px] text-muted mt-1">
                {stats.hasVerifiedDL
                  ? "Cleared for key release"
                  : "Upload driving license before handover"}
              </div>
            </div>
          </div>
        </div>

        {/* Total Spent */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card h-100 border pastel-card pastel-card-peach">
            <div className="card-body p-3.5">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <div className="avatar avatar-md rounded-circle bg-amber-100 text-amber-800 d-flex align-items-center justify-content-center">
                  <CreditCard className="w-5 h-5" />
                </div>
                <TrendArrowBadge value="Settled" period="ledger" pastelTheme="peach" />
              </div>
              <div className="text-muted text-xs font-semibold text-uppercase tracking-wider">
                Total Spend
              </div>
              <div className="h3 mb-0 fw-bold text-dark mt-0.5">
                ₹{Number(stats.totalSpent || 0).toLocaleString("en-IN")}
              </div>
              <div className="text-[11px] text-muted mt-1">
                Completed payments &amp; security deposits
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Moveable Real Operational Widgets */}
      <DraggableDashboardGrid
        widgets={widgets}
        storageKey="primerides_customer_dashboard_widgets_v2"
      />

      {/* Recent Reservations Table */}
      <div className="card border overflow-hidden shadow-2xs rounded-4">
        <div className="card-header py-3 px-4 bg-white border-bottom d-flex align-items-center justify-content-between">
          <div>
            <h5 className="card-title mb-0 fw-bold text-dark">Recent Reservations</h5>
            <small className="text-muted">Your booking history and digital trip passes</small>
          </div>
          <Link
            href="/account/bookings"
            className="btn btn-sm btn-white border shadow-2xs text-muted hover:text-dark rounded-pill px-3"
          >
            View All ({recentBookings.length})
          </Link>
        </div>
        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th className="py-3 px-4 text-uppercase text-muted" style={{ fontSize: "11px" }}>
                    Reservation
                  </th>
                  <th className="py-3 px-4 text-uppercase text-muted" style={{ fontSize: "11px" }}>
                    Vehicle
                  </th>
                  <th className="py-3 px-4 text-uppercase text-muted" style={{ fontSize: "11px" }}>
                    Dates
                  </th>
                  <th className="py-3 px-4 text-uppercase text-muted" style={{ fontSize: "11px" }}>
                    City Hub
                  </th>
                  <th className="py-3 px-4 text-uppercase text-muted" style={{ fontSize: "11px" }}>
                    Amount
                  </th>
                  <th className="py-3 px-4 text-uppercase text-muted" style={{ fontSize: "11px" }}>
                    Status
                  </th>
                  <th className="py-3 px-4 text-uppercase text-muted text-end" style={{ fontSize: "11px" }}>
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {recentBookings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-5 text-muted">
                      <div className="mb-2">
                        <Car className="w-8 h-8 text-muted mx-auto" />
                      </div>
                      <p className="mb-2">You have not made any bookings yet.</p>
                      <Link href="/cars" className="btn btn-primary btn-sm rounded-pill px-3">
                        Browse Fleet
                      </Link>
                    </td>
                  </tr>
                ) : (
                  recentBookings.map((b) => (
                    <tr key={b.id}>
                      <td className="py-3 px-4 font-monospace fw-semibold text-purple-700">
                        #{b.booking_code}
                      </td>
                      <td className="py-3 px-4">
                        <div className="fw-bold text-dark">{b.car?.name}</div>
                        <small className="text-muted">
                          {b.car?.fuel_type} • {b.car?.transmission}
                        </small>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-dark fw-medium text-xs">
                          {formatIstDate(b.start_date, { day: "numeric", month: "short" })}
                        </div>
                        <small className="text-muted">
                          to {formatIstDate(b.end_date, { day: "numeric", month: "short" })}
                        </small>
                      </td>
                      <td className="py-3 px-4 text-muted">
                        <span className="badge bg-light border text-muted rounded-pill">
                          {b.location?.name || "Delhi NCR"}
                        </span>
                      </td>
                      <td className="py-3 px-4 fw-bold text-dark">
                        ₹{Number(b.total_amount).toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-4">{renderStatusBadge(b.status)}</td>
                      <td className="py-3 px-4 text-end">
                        <Link
                          href={`/account/bookings?selected=${b.id}`}
                          className="btn btn-sm btn-white border shadow-2xs rounded-pill px-2.5 text-xs text-muted hover:text-dark"
                        >
                          View Pass
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
