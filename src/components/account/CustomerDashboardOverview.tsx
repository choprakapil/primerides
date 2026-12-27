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
  concierge?: {
    phone: string;
    whatsappRaw: string;
    emergencyPhone: string;
    offices?: { title: string; phones: string[]; address: string }[];
  };
}

export default function CustomerDashboardOverview({
  customer,
  activeBooking,
  recentBookings,
  stats,
  concierge,
}: CustomerDashboardOverviewProps) {
  const latestBooking = activeBooking || (recentBookings && recentBookings.length > 0 ? recentBookings[0] : null);
  const waDigits = String(concierge?.whatsappRaw || concierge?.phone || "").replace(/[^0-9]/g, "");
  const normalizedWa = waDigits.length === 10 ? `91${waDigits}` : waDigits;
  const primaryPhone = concierge?.phone || "+91 8800003301";
  const primaryPhoneHref = primaryPhone.replace(/[^0-9+]/g, "");
  const emergencyPhone = concierge?.emergencyPhone || primaryPhone;
  const emergencyHref = emergencyPhone.replace(/[^0-9+]/g, "");
  const firstOffice = concierge?.offices?.[0];
  const secondOffice = concierge?.offices?.[1];
  const officeOnePhone = firstOffice?.phones?.[0] || primaryPhone;
  const officeTwoPhone = secondOffice?.phones?.[0] || emergencyPhone;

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
                <div className="d-flex flex-wrap align-items-start justify-content-between gap-2 mb-3">
                  <div className="d-flex align-items-center gap-2 min-w-0">
                    <div className="avatar avatar-sm bg-sky-100 text-sky-700 rounded-circle d-flex align-items-center justify-content-center shrink-0">
                      <Car className="w-4 h-4 text-sky-600" />
                    </div>
                    <div className="min-w-0">
                      <h6 className="card-title mb-0 fw-bold text-dark">
                        {activeBooking ? "Active On-Road Journey" : "Next Scheduled Reservation"}
                      </h6>
                      <span className="text-muted text-xs d-block">
                        Ref #{latestBooking.booking_code} • {latestBooking.location?.name || "Delhi NCR Hub"}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`badge rounded-pill px-2.5 py-1 text-xs fw-bold shrink-0 ${
                      latestBooking.status === "confirmed" || latestBooking.status === "completed"
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-300"
                        : latestBooking.status === "active"
                        ? "bg-sky-50 text-sky-800 border border-sky-300"
                        : latestBooking.status === "cancelled" || latestBooking.status === "expired"
                        ? "bg-red-50 text-red-700 border border-red-200"
                        : "bg-amber-50 text-amber-900 border border-amber-300"
                    }`}
                  >
                    {latestBooking.status === "confirmed"
                      ? "Confirmed"
                      : latestBooking.status === "active"
                      ? "Active Trip"
                      : latestBooking.status === "completed"
                      ? "Completed"
                      : latestBooking.status === "cancelled"
                      ? "Cancelled"
                      : latestBooking.status === "expired"
                      ? "Expired"
                      : "Pending Settlement"}
                  </span>
                </div>

                {/* Car Spec & Schedule Capsule Banner (Matches Public PDP Luxury Card) */}
                <div
                  className="rounded-4 p-3 mb-3 shadow-2xs"
                  style={{
                    background: "linear-gradient(180deg, #fffdf8 0%, #fcf7e8 100%)",
                    border: "1.5px solid #e6d7ad",
                  }}
                >
                  <div className="row align-items-center g-2">
                    <div className="col-12 col-md-7">
                      <div className="d-inline-flex align-items-center gap-1.5 px-2 py-0.5 rounded-pill mb-1.5" style={{ background: "#090e1a", color: "#f7d58b", fontSize: "10px", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" }}>
                        <Car className="w-3 h-3" />
                        <span>{latestBooking.pricing_tier_name || "300 KM Package"}</span>
                      </div>
                      <h5 className="fw-bold mb-1" style={{ color: "#090e1a" }}>{latestBooking.car?.name}</h5>
                      <div className="d-flex flex-wrap align-items-center gap-2 text-xs text-muted">
                        <span>{latestBooking.car?.transmission || "Automatic"}</span>
                        <span>•</span>
                        <span>{latestBooking.car?.fuel_type || "Diesel"}</span>
                        <span>•</span>
                        <span className="d-inline-flex align-items-center gap-1" style={{ color: "#78550d", fontWeight: 600 }}>
                          <MapPin className="w-3 h-3" />
                          {latestBooking.location?.name || "Delhi NCR Hub"}
                        </span>
                      </div>
                    </div>
                    <div className="col-12 col-md-5 text-md-end">
                      <div className="text-xs fw-semibold" style={{ color: "#78550d" }}>Total Rental Amount</div>
                      <div className="h4 mb-0 fw-bold" style={{ color: "#090e1a" }}>
                        ₹{Number(latestBooking.total_amount || 0).toLocaleString("en-IN")}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Handover Requirements List */}
                <div className="d-flex flex-column gap-2 mb-3">
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 p-2.5 rounded-3 bg-light/70 border text-xs">
                    <div className="d-flex align-items-center gap-2">
                      {stats.hasVerifiedDL ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                      )}
                      <span className="fw-semibold text-dark">Driving License Verification</span>
                    </div>
                    {stats.hasVerifiedDL ? (
                      <span className="badge rounded-pill bg-emerald-50 text-emerald-800 border border-emerald-300">
                        Verified
                      </span>
                    ) : (
                      <Link
                        href="/account/documents"
                        className="pr-portal-btn-outline"
                      >
                        Upload DL
                      </Link>
                    )}
                  </div>

                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 p-2.5 rounded-3 bg-light/70 border text-xs">
                    <div className="d-flex align-items-center gap-2">
                      {latestBooking.status === "confirmed" || latestBooking.status === "active" || latestBooking.status === "completed" ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      )}
                      <span className="fw-semibold text-dark">Rental Settlement &amp; Security Deposit</span>
                    </div>
                    {latestBooking.status === "confirmed" || latestBooking.status === "active" || latestBooking.status === "completed" ? (
                      <span className="badge rounded-pill bg-emerald-50 text-emerald-800 border border-emerald-300">
                        {latestBooking.status === "completed" ? "Completed" : "Settled"}
                      </span>
                    ) : latestBooking.status === "cancelled" || latestBooking.status === "expired" ? (
                      <span className="badge rounded-pill bg-red-50 text-red-700 border border-red-200">
                        {latestBooking.status === "cancelled" ? "Cancelled" : "Expired"}
                      </span>
                    ) : (
                      <Link
                        href="/account/payments"
                        className="pr-portal-btn-gold"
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
              <div className="pt-3 border-top d-flex flex-wrap align-items-center justify-content-between gap-2">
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
                  className="pr-portal-btn-outline"
                >
                  <span>View Details &amp; Pass</span>
                  <ArrowRight className="w-3.5 h-3.5" />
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
              <div className="d-flex flex-wrap align-items-start justify-content-between gap-2 mb-3">
                <div className="d-flex align-items-center gap-2 min-w-0">
                  <div className="avatar avatar-sm bg-amber-100 text-amber-800 rounded-circle d-flex align-items-center justify-content-center shrink-0">
                    <PhoneCall className="w-4 h-4 text-amber-700" />
                  </div>
                  <div className="min-w-0">
                    <h6 className="card-title mb-0 fw-bold text-dark">Prime Support Desk</h6>
                    <span className="text-muted text-xs d-block">Direct hub operations &amp; assistance</span>
                  </div>
                </div>
                <span className="badge bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-pill text-xs fw-semibold shrink-0">
                  24/7 Active
                </span>
              </div>

              {/* Hub Contacts */}
              <div className="d-flex flex-column gap-2 mb-3">
                <div className="p-3 bg-white border border-amber-200/70 rounded-3 shadow-2xs">
                  <div className="text-xs font-bold text-dark mb-1 d-flex align-items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>{firstOffice?.title || "Primary Fleet Hub"}</span>
                  </div>
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-1">
                    <span className="text-xs text-muted">{officeOnePhone}</span>
                    <a
                      href={`tel:${officeOnePhone.replace(/[^0-9+]/g, "") || primaryPhoneHref}`}
                      className="pr-portal-btn-outline"
                    >
                      Call Hub
                    </a>
                  </div>
                </div>

                <div className="p-3 bg-white border border-amber-200/70 rounded-3 shadow-2xs">
                  <div className="text-xs font-bold text-dark mb-1 d-flex align-items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>{secondOffice?.title || "24/7 Emergency & Support Desk"}</span>
                  </div>
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-1">
                    <span className="text-xs text-muted">{officeTwoPhone}</span>
                    <a
                      href={`tel:${officeTwoPhone.replace(/[^0-9+]/g, "") || emergencyHref}`}
                      className="pr-portal-btn-outline"
                    >
                      Call Hub
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* Direct WhatsApp Action */}
            <div className="pt-3 border-top border-amber-200/60 d-flex flex-wrap align-items-center justify-content-between gap-2">
              <span className="text-xs text-muted">Instant WhatsApp Desk:</span>
              <a
                href={`https://wa.me/${normalizedWa}?text=Hello%20PrimeRides%2C%20I%20need%20assistance%20with%20my%20rental%20reservation.`}
                target="_blank"
                rel="noreferrer"
                className="pr-portal-btn-emerald"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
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
      case "completed":
        return (
          <span className="badge rounded-pill bg-emerald-50 text-emerald-800 border border-emerald-300 d-inline-flex align-items-center gap-1 px-2.5 py-1 text-xs fw-semibold">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            Completed
          </span>
        );
      case "cancelled":
        return (
          <span className="badge rounded-pill bg-rose-50 text-rose-800 border border-rose-300 d-inline-flex align-items-center gap-1 px-2.5 py-1 text-xs fw-semibold">
            <XCircle className="w-3 h-3 text-rose-600" />
            Cancelled
          </span>
        );
      case "expired":
        return (
          <span className="badge rounded-pill bg-slate-100 text-slate-600 border border-slate-300 d-inline-flex align-items-center gap-1 px-2.5 py-1 text-xs fw-semibold">
            <Clock className="w-3 h-3 text-slate-500" />
            Expired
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
      {/* Website-Matched Obsidian & Gold Member Hero Strip */}
      <div className="pr-portal-hero d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
        <div>
          <span className="pr-portal-hero__eyebrow">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{stats.hasVerifiedDL ? "Verified Prime Member" : "Complete KYC Before Handover"}</span>
          </span>
          <h2 className="pr-portal-hero__title">
            {activeBooking
              ? `Active Journey: ${activeBooking.car?.name || "Luxury Fleet"}`
              : `Ready For Your Next Drive, ${customer?.fullName?.split(" ")[0] || "Member"}`}
          </h2>
          <p className="pr-portal-hero__sub">
            24/7 concierge handover across Delhi NCR &amp; Lucknow with guaranteed KM-tier pricing and verified commercial fleet.
          </p>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2 shrink-0">
          <Link
            href="/cars"
            className="pr-portal-btn-gold px-4 py-2"
          >
            <Car className="w-4 h-4 shrink-0" />
            <span>Explore Fleet</span>
          </Link>
          {!stats.hasVerifiedDL && (
            <Link
              href="/account/documents"
              className="btn btn-sm pr-btn-pill px-3.5 py-2 fw-bold d-inline-flex align-items-center gap-1.5 text-nowrap"
              style={{
                background: "rgba(255, 255, 255, 0.1)",
                color: "#f7d58b",
                border: "1px solid rgba(247, 213, 139, 0.45)",
              }}
            >
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Verify License</span>
            </Link>
          )}
        </div>
      </div>

      {/* 4 Directional Luxury KPI Cards */}
      <div className="row g-3">
        {/* Total Bookings */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card h-100 border pastel-card pastel-card-peach">
            <div className="card-body p-3.5">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <div className="avatar avatar-md rounded-circle bg-amber-100 text-amber-800 d-flex align-items-center justify-content-center">
                  <CalendarCheck className="w-5 h-5" />
                </div>
                <TrendArrowBadge
                  value={stats.totalBookings > 0 ? `${stats.totalBookings} Bookings` : "New Customer"}
                  period="history"
                  pastelTheme="peach"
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
                Completed payments (net of refunds)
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

      {/* Recent Reservations Card Feed (replaces cramped horizontal table) */}
      <div className="card border overflow-hidden shadow-2xs rounded-4">
        <div className="card-header py-3 px-4 bg-white border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div>
            <h5 className="card-title mb-0 fw-bold text-dark">Recent Reservations</h5>
            <small className="text-muted">Your booking history and digital trip passes</small>
          </div>
          <Link
            href="/account/bookings"
            className="pr-portal-btn-outline"
          >
            <span>View All ({recentBookings.length})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="card-body p-3 sm:p-4 bg-[#fafaf9]/70">
          {recentBookings.length === 0 ? (
            <div className="text-center py-5 px-3 text-muted bg-white rounded-3 border">
              <div className="mb-2">
                <Car className="w-8 h-8 text-muted mx-auto" />
              </div>
              <p className="mb-3 text-sm">You have not made any bookings yet.</p>
              <Link href="/cars" className="pr-portal-btn-gold">
                <span>Browse Fleet</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="d-flex flex-column gap-2.5">
              {recentBookings.slice(0, 6).map((b) => (
                <div
                  key={b.id}
                  className="bg-white border rounded-3 p-3 sm:p-3.5 shadow-2xs"
                >
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 border-bottom border-slate-100">
                    <div className="d-flex flex-wrap align-items-center gap-2">
                      <span
                        className="font-monospace fw-bold px-2.5 py-0.5 rounded-pill text-xs"
                        style={{
                          background: "#fcfbf9",
                          color: "#78550d",
                          border: "1px solid #e6d7ad",
                        }}
                      >
                        #{b.booking_code}
                      </span>
                      {renderStatusBadge(b.status)}
                    </div>
                    <span className="fw-bold text-[#090e1a] text-sm sm:text-base tabular-nums">
                      ₹{Number(b.total_amount || 0).toLocaleString("en-IN")}
                    </span>
                  </div>

                  <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2.5 pt-2.5">
                    <div className="d-flex align-items-center gap-3 min-w-0">
                      <div
                        className="rounded-3 overflow-hidden border bg-light shrink-0"
                        style={{ width: "86px", height: "62px" }}
                      >
                        <img
                          src={
                            b.car?.image_url ||
                            (Array.isArray(b.car?.images) && typeof b.car.images[0] === "string"
                              ? b.car.images[0]
                              : "/assets/img/cars/1.jpg")
                          }
                          alt={b.car?.name || "PrimeRides Vehicle"}
                          className="w-100 h-100 object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="fw-bold text-[#090e1a] text-sm sm:text-base leading-snug">
                          {b.car?.name || "PrimeRides Vehicle"}
                        </div>
                        <div className="d-flex flex-wrap align-items-center gap-x-3 gap-y-1 text-xs text-muted mt-1">
                          <span>
                            {b.car?.fuel_type || "Petrol/Diesel"} • {b.car?.transmission || "Automatic"}
                          </span>
                          <span className="d-inline-flex align-items-center gap-1 fw-medium text-[#78550d]">
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span>{b.location?.name || "Delhi NCR Hub"}</span>
                          </span>
                          <span className="d-inline-flex align-items-center gap-1 fw-semibold text-[#090e1a]">
                            <CalendarCheck className="w-3 h-3 text-[#c59b27] shrink-0" />
                            <span>
                              {formatIstDate(b.start_date, { day: "numeric", month: "short" })} →{" "}
                              {formatIstDate(b.end_date, { day: "numeric", month: "short" })}
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="d-flex flex-wrap align-items-center gap-2 shrink-0">
                      {b.status === "pending" && (
                        <Link
                          href={`/account/payments?bookingId=${b.id}&checkout=1`}
                          className="pr-portal-btn-gold"
                        >
                          Pay Now
                        </Link>
                      )}
                      <Link
                        href={`/account/bookings?selected=${b.id}`}
                        className="pr-portal-btn-outline"
                      >
                        <span>View Pass</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
