"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  Users,
  Search,
  Phone,
  Mail,
  ShieldCheck,
  ShieldAlert,
  Clock,
  CalendarCheck,
  Car,
  ExternalLink,
  Eye,
  X,
  MessageSquare,
  FileText,
  CreditCard,
  Sparkles,
  ChevronRight,
  UserCheck,
  Shield,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import {
  AdminButton,
  AdminBadge,
  AdminModal,
  AdminCard,
  AdminEmptyState,
  AdminPagination,
} from "@/components/admin/ui";

export interface CustomerBooking {
  id: number;
  booking_code: string;
  status: string;
  start_date: string | Date;
  end_date: string | Date;
  total_amount: number | string;
  created_at: string | Date;
  car?: {
    id: number;
    brand: string;
    name: string;
    primary_image?: string | null;
  } | null;
}

export interface CustomerDocument {
  id: number;
  type: string;
  status: string;
  storage_key: string;
  mime_type?: string | null;
  file_name?: string | null;
  rejection_reason?: string | null;
  verified_at?: string | Date | null;
  created_at: string | Date;
}

export interface CustomerRecord {
  id: number;
  phone: string;
  email?: string | null;
  full_name: string;
  avatar_url?: string | null;
  is_verified: boolean;
  computedKycStatus: "verified" | "pending" | "unverified";
  totalSpend: number;
  totalBookings: number;
  activeBookingsCount: number;
  created_at: string | Date;
  updated_at: string | Date;
  bookings: CustomerBooking[];
  documents: CustomerDocument[];
}

interface CustomerDirectoryProps {
  initialCustomers: CustomerRecord[];
  initialTelemetry: {
    totalCustomers: number;
    verifiedKycCount: number;
    pendingKycCount: number;
    activeRentersCount: number;
  };
}

export default function CustomerDirectory({
  initialCustomers,
  initialTelemetry,
}: CustomerDirectoryProps) {
  const [customers, setCustomers] = useState<CustomerRecord[]>(initialCustomers);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<"all" | "verified" | "pending" | "unverified">("all");
  const [customerPage, setCustomerPage] = useState(1);
  const CUSTOMERS_PAGE_SIZE = 10;
  const [inspectingCustomer, setInspectingCustomer] = useState<CustomerRecord | null>(null);
  const [activeDossierTab, setActiveDossierTab] = useState<"overview" | "bookings" | "documents">("overview");

  // Filtering
  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      const matchesStatus =
        selectedStatus === "all" ? true : c.computedKycStatus === selectedStatus;

      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        c.full_name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        `PR-CUST-${c.id}`.toLowerCase().includes(q);

      return matchesStatus && matchesSearch;
    });
  }, [customers, searchQuery, selectedStatus]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const getDocTypeLabel = (type: string) => {
    switch (type) {
      case "driving_license_front":
        return "Driving License (Front)";
      case "driving_license_back":
        return "Driving License (Back)";
      case "aadhaar":
        return "Aadhaar Card";
      case "passport":
        return "Passport";
      default:
        return type.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
    }
  };

  const getBookingStatusBadge = (status: string) => {
    switch (status) {
      case "confirmed":
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">Confirmed</span>;
      case "active":
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">Active Trip</span>;
      case "completed":
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">Completed</span>;
      case "cancelled":
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200">Cancelled</span>;
      case "pending":
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">Pending</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Executive Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3 border border-slate-200/90 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Total Registered</span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{initialTelemetry.totalCustomers}</p>
          <p className="text-[11px] text-slate-600 mt-1">Verified & onboarding accounts</p>
        </div>

        <div className="bg-white p-5 rounded-3 border border-slate-200/90 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Active Renters</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
              <Car className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{initialTelemetry.activeRentersCount}</p>
          <p className="text-[11px] text-amber-700 mt-1 font-medium">Currently driving or confirmed</p>
        </div>

        <div className="bg-white p-5 rounded-3 border border-slate-200/90 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">KYC Verified</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{initialTelemetry.verifiedKycCount}</p>
          <p className="text-[11px] text-emerald-700 mt-1 font-medium">Clear for vehicle handover</p>
        </div>

        <div className="bg-white p-5 rounded-3 border border-slate-200/90 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Pending Review</span>
            <div className="w-8 h-8 rounded-xl bg-sky-50 flex items-center justify-center text-sky-600">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{initialTelemetry.pendingKycCount}</p>
          <p className="text-[11px] text-sky-700 mt-1 font-medium">Awaiting moderation</p>
        </div>
      </div>

      {/* 2. Search & Filter Toolbar */}
      <div className="bg-white p-4 rounded-3 border border-slate-200/90 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Search */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            id="admin-search-customers"
            name="admin-search-customers"
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCustomerPage(1);
            }}
            placeholder="Search by name, phone, email, ID..."
            aria-label="Search customers by name, phone, email, or ID"
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-800 placeholder-slate-500 focus:outline-none focus:border-[#c59b27] focus:bg-white transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 text-xs"
            >
              ✕
            </button>
          )}
        </div>

        {/* Status Filter Chips */}
        <div className="admin-pill-bar max-w-full" role="tablist" aria-label="Filter customers by KYC status">
          {(
            [
              { key: "all", label: "All Customers" },
              { key: "verified", label: "KYC Verified" },
              { key: "pending", label: "In Review" },
              { key: "unverified", label: "Unverified" },
            ] as const
          ).map((filter) => {
            const isSelected = selectedStatus === filter.key;
            return (
              <button
                key={filter.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setSelectedStatus(filter.key);
                  setCustomerPage(1);
                }}
                className={`admin-pill-btn ${isSelected ? "active" : ""}`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Customer Directory Roster */}
      {filteredCustomers.length === 0 ? (
        <div className="bg-white rounded-3 border border-slate-200/90 p-8 shadow-sm">
          <AdminEmptyState
            title="No Customers Found"
            description={
              searchQuery
                ? `No customer profiles matching "${searchQuery}".`
                : "No customers match the selected filter."
            }
          />
        </div>
      ) : (
        (() => {
          const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / CUSTOMERS_PAGE_SIZE));
          const safePage = Math.min(customerPage, totalPages);
          const pagedCustomers = filteredCustomers.slice(
            (safePage - 1) * CUSTOMERS_PAGE_SIZE,
            safePage * CUSTOMERS_PAGE_SIZE
          );

          return (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {pagedCustomers.map((cust, idx) => {
                  const serial = (safePage - 1) * CUSTOMERS_PAGE_SIZE + idx + 1;
                  const initials = cust.full_name
                    .split(" ")
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase();

                  const formattedDate = new Date(cust.created_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  });

                  return (
                    <div
                      key={cust.id}
                      className="admin-data-card p-4 sm:p-5 flex flex-col justify-between gap-3.5"
                    >
                      {/* Top Header: Avatar + Name + KYC Badge */}
                      <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-full bg-[#fdf5dd] text-[#8d6910] border border-[#e6cf8b] font-black text-xs flex items-center justify-center shrink-0">
                            {initials || "PR"}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black bg-[#fdf5dd] text-[#8d6910] border border-[#e6cf8b] tabular-nums">
                                #{String(serial).padStart(2, "0")}
                              </span>
                              <p className="font-extrabold text-[#090e1a] text-sm mb-0 truncate">
                                {cust.full_name}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 flex-wrap">
                              <span className="font-mono font-semibold">PR-CUST-{cust.id}</span>
                              <span>•</span>
                              <span>Joined {formattedDate}</span>
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {cust.computedKycStatus === "verified" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Verified</span>
                            </span>
                          ) : cust.computedKycStatus === "pending" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              <Clock className="w-3.5 h-3.5 text-amber-600" />
                              <span>In Review</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                              <ShieldAlert className="w-3.5 h-3.5 text-slate-500" />
                              <span>Unverified</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Middle Grid: Contact + Bookings & Spend */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100 space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                            Contact Channels
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-[#090e1a] font-bold">{cust.phone}</span>
                            <a
                              href={`https://wa.me/${cust.phone.replace(/[^0-9]/g, "")}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1 rounded-md text-emerald-600 hover:bg-emerald-50 transition-colors"
                              title="Open WhatsApp"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </a>
                            <a
                              href={`tel:${cust.phone}`}
                              className="p-1 rounded-md text-slate-500 hover:bg-slate-100 transition-colors"
                              title="Call customer"
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </a>
                          </div>
                          {cust.email ? (
                            <a
                              href={`mailto:${cust.email}`}
                              className="text-[11px] text-slate-600 hover:text-slate-900 block truncate"
                            >
                              {cust.email}
                            </a>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">No email provided</span>
                          )}
                        </div>

                        <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100 space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                            Rentals &amp; Lifetime Value
                          </span>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-sm text-[#090e1a]">
                              {cust.totalBookings} booking{cust.totalBookings === 1 ? "" : "s"}
                            </span>
                            {cust.activeBookingsCount > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                {cust.activeBookingsCount} Active
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-emerald-700 font-bold mb-0">
                            {formatCurrency(cust.totalSpend)} total spend
                          </p>
                        </div>
                      </div>

                      {/* Footer Actions */}
                      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setInspectingCustomer(cust);
                            setActiveDossierTab("overview");
                          }}
                          className="inline-flex items-center gap-1.5 py-1.5 px-3.5 rounded-full bg-[#090e1a] hover:bg-[#c59b27] text-[#f7d58b] hover:text-[#090e1a] font-bold text-xs transition-all border-0 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Inspect Dossier</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <AdminPagination
                currentPage={safePage}
                totalItems={filteredCustomers.length}
                pageSize={CUSTOMERS_PAGE_SIZE}
                onPageChange={setCustomerPage}
                itemLabel="customers"
              />
            </>
          );
        })()
      )}

      {/* 4. Customer Dossier Modal */}
      {inspectingCustomer && (
        <AdminModal
          isOpen={true}
          onClose={() => setInspectingCustomer(null)}
          title={`Customer Dossier — ${inspectingCustomer.full_name}`}
          size="xl"
        >
          <div className="space-y-6">
            {/* Dossier Header Banner */}
            <div className="p-5 rounded-3 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-3 bg-gradient-to-tr from-amber-500 to-yellow-300 text-slate-950 font-bold text-lg flex items-center justify-center shadow-lg shadow-amber-500/20 shrink-0">
                  {inspectingCustomer.full_name
                    .split(" ")
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase() || "PR"}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-white">{inspectingCustomer.full_name}</h2>
                    {inspectingCustomer.computedKycStatus === "verified" && (
                      <span title="KYC Verified">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Account ID: PR-CUST-{inspectingCustomer.id} • Registered{" "}
                    {new Date(inspectingCustomer.created_at).toLocaleDateString()}
                  </p>
                </div>
              </div>

              {/* Direct Communication Buttons */}
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`https://wa.me/${inspectingCustomer.phone.replace(/[^0-9]/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href={`tel:${inspectingCustomer.phone}`}
                  className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs flex items-center gap-1.5 transition-all"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call</span>
                </a>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="pb-1">
              <div className="admin-pill-bar" role="tablist" aria-label="Customer dossier sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeDossierTab === "overview"}
                  onClick={() => setActiveDossierTab("overview")}
                  className={`admin-pill-btn ${activeDossierTab === "overview" ? "active" : ""}`}
                >
                  Profile &amp; Overview
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeDossierTab === "bookings"}
                  onClick={() => setActiveDossierTab("bookings")}
                  className={`admin-pill-btn ${activeDossierTab === "bookings" ? "active" : ""}`}
                >
                  <span>Reservation History</span>
                  <span className="admin-pill-count">
                    {inspectingCustomer.bookings.length}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeDossierTab === "documents"}
                  onClick={() => setActiveDossierTab("documents")}
                  className={`admin-pill-btn ${activeDossierTab === "documents" ? "active" : ""}`}
                >
                  <span>KYC &amp; Identity</span>
                  <span className="admin-pill-count">
                    {inspectingCustomer.documents.length}
                  </span>
                </button>
              </div>
            </div>

            {/* TAB 1: Overview */}
            {activeDossierTab === "overview" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Contact Information
                    </p>
                    <div className="mt-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Mobile Phone:</span>
                        <span className="font-semibold text-slate-900 font-mono">
                          {inspectingCustomer.phone}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Email Address:</span>
                        <span className="font-semibold text-slate-900">
                          {inspectingCustomer.email || "Not provided"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Member Since:</span>
                        <span className="font-semibold text-slate-900">
                          {new Date(inspectingCustomer.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Rental & Financial Telemetry
                    </p>
                    <div className="mt-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Total Bookings:</span>
                        <span className="font-bold text-slate-900">
                          {inspectingCustomer.totalBookings}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Active / Upcoming Trips:</span>
                        <span className="font-bold text-amber-700">
                          {inspectingCustomer.activeBookingsCount}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Lifetime Spent:</span>
                        <span className="font-bold text-emerald-700 font-mono">
                          {formatCurrency(inspectingCustomer.totalSpend)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* KYC Summary Card */}
                <div className="p-4 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200/60 flex items-center justify-center text-amber-600">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">Vehicle Handover Verification</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {inspectingCustomer.computedKycStatus === "verified"
                          ? "Driving license verified. Handover permission granted."
                          : inspectingCustomer.computedKycStatus === "pending"
                          ? "Documents uploaded and awaiting admin approval."
                          : "Customer has not yet submitted required verification credentials."}
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/admin/documents"
                    className="py-1.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1 transition-colors"
                  >
                    <span>Open Moderation</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            )}

            {/* TAB 2: Reservation History */}
            {activeDossierTab === "bookings" && (
              <div className="space-y-3">
                {inspectingCustomer.bookings.length === 0 ? (
                  <div className="p-8 text-center bg-slate-50 rounded-3 border border-slate-200">
                    <CalendarCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-semibold text-slate-700">No Reservations Yet</p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      This customer has not booked any vehicles on PrimeRides.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[350px] overflow-y-auto pr-1">
                    {inspectingCustomer.bookings.map((booking) => (
                      <div
                        key={booking.id}
                        className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-colors flex items-center justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 shrink-0 font-bold text-xs">
                            <Car className="w-5 h-5 text-amber-600" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-xs text-slate-900">
                                {booking.car ? `${booking.car.brand} ${booking.car.name}` : "Vehicle"}
                              </span>
                              {getBookingStatusBadge(booking.status)}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Code: <span className="font-mono text-slate-700">{booking.booking_code}</span> •{" "}
                              {new Date(booking.start_date).toLocaleDateString()} to{" "}
                              {new Date(booking.end_date).toLocaleDateString()}
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <p className="text-xs font-bold text-slate-900 font-mono">
                            {formatCurrency(Number(booking.total_amount || 0))}
                          </p>
                          <Link
                            href={`/admin/bookings?selected=${booking.id}`}
                            className="text-[11px] text-amber-600 hover:text-amber-700 font-semibold inline-flex items-center gap-0.5 mt-0.5"
                          >
                            <span>Manage</span>
                            <ChevronRight className="w-3 h-3" />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: KYC Documents */}
            {activeDossierTab === "documents" && (
              <div className="space-y-3">
                {inspectingCustomer.documents.length === 0 ? (
                  <div className="p-8 text-center bg-slate-50 rounded-3 border border-slate-200">
                    <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-semibold text-slate-700">No Documents Uploaded</p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      The customer has not submitted their Driving License or Aadhaar card yet.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[350px] overflow-y-auto pr-1">
                    {inspectingCustomer.documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-col justify-between space-y-3"
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="text-xs font-bold text-slate-900">
                              {getDocTypeLabel(doc.type)}
                            </span>
                            <p className="text-[10px] text-slate-500 mt-0.5">
                              Submitted {new Date(doc.created_at).toLocaleDateString()}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              doc.status === "verified"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : doc.status === "rejected"
                                ? "bg-red-50 text-red-700 border border-red-200"
                                : "bg-amber-50 text-amber-700 border border-amber-200"
                            }`}
                          >
                            {doc.status.toUpperCase()}
                          </span>
                        </div>

                        {doc.rejection_reason && (
                          <div className="p-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px]">
                            <strong>Decline Reason:</strong> {doc.rejection_reason}
                          </div>
                        )}

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                          <span className="text-[11px] text-slate-500 truncate max-w-[150px]">
                            {doc.file_name || doc.storage_key}
                          </span>
                          <Link
                            href="/admin/documents"
                            className="text-[11px] text-amber-600 hover:underline font-semibold flex items-center gap-1"
                          >
                            <span>Inspect</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Modal Footer */}
            <div className="pt-4 border-t border-slate-200 flex items-center justify-end">
              <AdminButton variant="secondary" onClick={() => setInspectingCustomer(null)}>
                Close Dossier
              </AdminButton>
            </div>
          </div>
        </AdminModal>
      )}
    </div>
  );
}
