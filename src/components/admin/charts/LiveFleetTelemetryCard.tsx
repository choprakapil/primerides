"use client";

import React from "react";
import Link from "next/link";
import { CalendarCheck, Clock, ShieldAlert, UserCheck, ArrowUpRight } from "lucide-react";
import TrendArrowBadge from "../ui/TrendArrowBadge";

export interface DispatchOperationsSummary {
  activeTrips: number;
  confirmedUpcoming: number;
  pendingBookings: number;
  unassignedChauffeur: number;
  availableDrivers: number;
  totalDrivers: number;
  pendingKycDocs: number;
}

interface LiveFleetTelemetryCardProps {
  dispatch?: DispatchOperationsSummary;
}

export default function LiveFleetTelemetryCard({ dispatch }: LiveFleetTelemetryCardProps) {
  const summary: DispatchOperationsSummary = dispatch || {
    activeTrips: 0,
    confirmedUpcoming: 0,
    pendingBookings: 0,
    unassignedChauffeur: 0,
    availableDrivers: 0,
    totalDrivers: 0,
    pendingKycDocs: 0,
  };

  const attentionCount = summary.unassignedChauffeur + summary.pendingKycDocs;

  return (
    <div className="card h-100 border pastel-card pastel-card-peach">
      <div className="card-body p-4 d-flex flex-column justify-content-between">
        <div>
          {/* Header */}
          <div className="d-flex align-items-center justify-content-between mb-3 gap-2">
            <div className="d-flex align-items-center gap-2">
              <div className="avatar avatar-sm bg-amber-100 text-amber-700 rounded-circle d-flex align-items-center justify-content-center">
                <CalendarCheck className="w-4 h-4" />
              </div>
              <div>
                <h6 className="card-title mb-0 fw-bold text-dark">Operations &amp; Dispatch Status</h6>
                <span className="text-[11px] font-medium text-muted">
                  Live database booking pipeline, KYC &amp; chauffeur readiness
                </span>
              </div>
            </div>
            <TrendArrowBadge
              value={attentionCount > 0 ? `${attentionCount} Attention` : "Clear"}
              period="queue"
              pastelTheme={attentionCount > 0 ? "peach" : "mint"}
            />
          </div>

          {/* Real Database Operational Metrics Grid */}
          <div className="row g-2 my-2">
            <div className="col-6">
              <Link
                href="/admin/bookings?status=active"
                className="d-block p-2.5 rounded-3 bg-white border border-amber-200/70 shadow-2xs text-decoration-none hover:border-amber-400 transition-colors"
              >
                <div className="d-flex align-items-center gap-1.5 text-amber-800 text-[11px] font-bold mb-1">
                  <Clock className="w-3 h-3 text-amber-600" />
                  <span>Active On-Road Trips</span>
                </div>
                <div className="h4 mb-0 fw-bold text-dark">
                  {summary.activeTrips} {summary.activeTrips === 1 ? "Car" : "Cars"}
                </div>
                <div className="text-[10px] text-muted mt-0.5">
                  {summary.confirmedUpcoming} confirmed upcoming pickup
                  {summary.confirmedUpcoming === 1 ? "" : "s"}
                </div>
              </Link>
            </div>

            <div className="col-6">
              <Link
                href="/admin/documents"
                className="d-block p-2.5 rounded-3 bg-white border border-amber-200/70 shadow-2xs text-decoration-none hover:border-amber-400 transition-colors"
              >
                <div className="d-flex align-items-center gap-1.5 text-amber-800 text-[11px] font-bold mb-1">
                  <ShieldAlert className="w-3 h-3 text-amber-600" />
                  <span>Handover KYC Queue</span>
                </div>
                <div className={`h4 mb-0 fw-bold ${summary.pendingKycDocs > 0 ? "text-amber-700" : "text-success"}`}>
                  {summary.pendingKycDocs} Pending
                </div>
                <div className="text-[10px] text-muted mt-0.5">
                  {summary.pendingBookings} reservation{summary.pendingBookings === 1 ? "" : "s"} awaiting confirmation
                </div>
              </Link>
            </div>
          </div>
        </div>

        {/* Chauffeur Dispatch Readiness Footer */}
        <div className="mt-3 pt-2.5 border-top border-amber-100 d-flex align-items-center justify-content-between flex-wrap gap-2 text-xs">
          <div className="d-flex align-items-center gap-1.5 text-muted font-medium">
            <UserCheck className="w-3.5 h-3.5 text-amber-700" />
            <span>
              Chauffeur Roster:{" "}
              <strong className="text-dark">
                {summary.availableDrivers} / {summary.totalDrivers} Available
              </strong>
              {summary.unassignedChauffeur > 0 && (
                <span className="text-amber-700 font-semibold ms-1.5">
                  • {summary.unassignedChauffeur} trip{summary.unassignedChauffeur === 1 ? "" : "s"} awaiting driver
                </span>
              )}
            </span>
          </div>
          <Link
            href="/admin/drivers"
            className="text-decoration-none fw-bold text-amber-800 d-inline-flex align-items-center gap-1 text-[11px]"
          >
            <span>Manage Drivers</span>
            <ArrowUpRight className="w-3 h-3" />
          </Link>
        </div>
      </div>
    </div>
  );
}
