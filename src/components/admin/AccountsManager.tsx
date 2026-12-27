"use client";

import React, { useState, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import TrendArrowBadge from "./ui/TrendArrowBadge";
import RevenueTrendAreaChart from "./charts/RevenueTrendAreaChart";
import { computeBookingPaymentSummary } from "@/server/payments/accounting";
import {
  Receipt,
  CreditCard,
  Banknote,
  QrCode,
  Search,
  Filter,
  Download,
  Printer,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  RotateCcw,
  AlertCircle,
  Calendar,
  ShieldCheck,
  Eye,
  Copy,
  Check,
  Plus,
  FileSpreadsheet,
  TrendingUp,
  Wallet,
  Percent,
  MapPin,
  User,
  Car,
  Gauge,
  Sparkles,
  ExternalLink,
  ChevronDown,
  X,
  Building2,
  BadgeAlert,
} from "lucide-react";
import {
  PageContainer,
  PageHeader,
  AdminCard,
  AdminButton,
  AdminBadge,
  AdminModal,
  AdminEmptyState,
  AdminPagination,
} from "@/components/admin/ui";

export interface PaymentRecord {
  id: number;
  booking_id: number;
  transaction_ref: string;
  gateway: string;
  amount: number | string;
  currency: string;
  status: string;
  payment_method?: string | null;
  metadata?: any;
  created_at: string;
  booking?: {
    id: number;
    booking_code: string;
    full_name: string;
    phone: string;
    email?: string | null;
    car_name?: string | null;
    car?: {
      id: number;
      name: string;
      brand: string;
      image_url?: string | null;
    } | null;
    location?: {
      id: number;
      name: string;
      city: string;
    } | null;
    rental_plan?: {
      id: number;
      name: string;
      free_km?: number | null;
    } | null;
    coupon_code?: string | null;
    discount_amount?: any;
    base_amount?: any;
    price_snapshot?: {
      plan_name?: string | null;
      free_km?: number | null;
      extra_km_rate?: any;
      security_deposit?: any;
      tax_amount?: any;
    } | null;
    customer?: {
      id: number;
      full_name: string;
      phone: string;
      email?: string | null;
    } | null;
    trip?: {
      start_odometer?: number | null;
      start_fuel_level?: string | null;
      inspection_notes?: string | null;
    } | null;
  } | null;
}

export interface BookingSummaryItem {
  id: number;
  booking_code: string;
  full_name: string;
  phone: string;
  base_amount?: any;
  discount_amount?: any;
  coupon_code?: string | null;
  total_amount: number | string;
  status: string;
  created_at: string;
  payments?: Array<{
    id: number;
    amount: any;
    status: string;
    payment_method?: string | null;
  }>;
}

interface AccountsManagerProps {
  initialPayments: PaymentRecord[];
  initialBookings: BookingSummaryItem[];
  canManagePayments?: boolean;
  canViewPayments?: boolean;
  currentAdmin: {
    username: string;
    role: string;
  };
}

/**
 * WS8.2: CSV/formula-injection neutralization for one cell — escapes
 * embedded quotes and prefixes spreadsheet-formula-leading values
 * (= + - @, incl. leading whitespace/| variants) with a single quote.
 * Exported for behavioral testing (R-09).
 */
export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? "");
  const dangerous = /^[\s|]*[=+\-@]/.test(raw);
  const safe = dangerous ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export default function AccountsManager({
  initialPayments,
  initialBookings,
  canManagePayments,
  canViewPayments,
  currentAdmin,
}: AccountsManagerProps) {
  const router = useRouter();
  const hasManagePermission =
    canManagePayments !== undefined ? canManagePayments : currentAdmin?.role === "superadmin";

  const [payments, setPayments] = useState<PaymentRecord[]>(initialPayments);
  const [bookings, setBookings] = useState<BookingSummaryItem[]>(initialBookings);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [hubFilter, setHubFilter] = useState<string>("all");
  const [ledgerPage, setLedgerPage] = useState(1);
  const LEDGER_PAGE_SIZE = 10;
  const [copiedRef, setCopiedRef] = useState<string | null>(null);

  // Modals
  const [inspectingPayment, setInspectingPayment] = useState<PaymentRecord | null>(null);

  // Admin UTR Verification Modal State
  const [verifyingPayment, setVerifyingPayment] = useState<PaymentRecord | null>(null);
  const [verifyDecision, setVerifyDecision] = useState<"approve" | "reject">("approve");
  const [verifyEvidenceRef, setVerifyEvidenceRef] = useState("");
  const [verifyNotes, setVerifyNotes] = useState("");
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifySuccess, setVerifySuccess] = useState<string | null>(null);

  // Manual Offline Payment Modal State
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualBookingCode, setManualBookingCode] = useState("");
  const [manualAmount, setManualAmount] = useState("");
  const [manualMethod, setManualMethod] = useState("cash");
  const [manualRef, setManualRef] = useState("");
  const [manualNotes, setManualNotes] = useState("");
  const [isSubmittingManual, setIsSubmittingManual] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualSuccess, setManualSuccess] = useState<string | null>(null);

  const refreshAuthoritativeLedger = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/admin/payments", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (json?.success && json.data) {
          if (Array.isArray(json.data.payments)) {
            setPayments(json.data.payments);
          }
          if (Array.isArray(json.data.bookings)) {
            setBookings(json.data.bookings);
          }
        }
      }
    } catch (err) {
      console.error("Failed to refresh authoritative admin ledger:", err);
    } finally {
      router.refresh();
    }
  }, [router]);

  // Calculate Key Financial Metrics using canonical net-payment accounting
  const metrics = useMemo(() => {
    const overallSummary = computeBookingPaymentSummary(payments, 0);
    let online = 0;
    let upi = 0;
    let curbsidePos = 0;
    let refundedCount = 0;
    let pendingRefundCount = 0;
    let failedRefundCount = 0;
    let capturedCount = 0;
    let pendingVerificationCount = 0;

    payments.forEach((p) => {
      const amt = Number(p.amount || 0);
      const isRefund = p.payment_method === "refund";
      const isSettled = (p.status === "captured" || p.status === "successful") && !isRefund;

      if (isSettled) {
        capturedCount += 1;

        if (p.gateway === "razorpay" || p.payment_method === "card_online") {
          online += amt;
        } else if (p.gateway === "upi" || p.payment_method === "upi" || p.payment_method === "upi_pos") {
          upi += amt;
        } else if (
          p.gateway === "cash" ||
          p.gateway === "admin_pos" ||
          p.payment_method === "cash" ||
          p.payment_method === "card_pos" ||
          p.payment_method === "bank_transfer" ||
          p.payment_method === "cheque"
        ) {
          curbsidePos += amt;
        }
      }

      if (p.status === "pending_verification") {
        pendingVerificationCount += 1;
      }
      if (isRefund) {
        if (p.status === "refunded") refundedCount += 1;
        else if (p.status === "pending") pendingRefundCount += 1;
        else if (p.status === "failed") failedRefundCount += 1;
      }
    });

    const uncollectedBalance = bookings
      .filter((b) => b.status !== "cancelled" && b.status !== "expired")
      .reduce((sum, b) => {
        const bSummary = computeBookingPaymentSummary((b.payments || []) as any[], b.total_amount);
        return sum + bSummary.outstandingBalance;
      }, 0);

    return {
      captured: overallSummary.grossCaptured,
      capturedCount,
      netRealized: overallSummary.netPaid,
      online,
      upi,
      curbsidePos,
      authorized: overallSummary.authorizedHolds,
      pendingVerification: overallSummary.pendingVerification,
      pendingVerificationCount,
      refunded: overallSummary.completedRefunds,
      refundedCount,
      pendingRefunds: overallSummary.pendingRefunds,
      pendingRefundCount,
      failedRefunds: overallSummary.failedRefunds,
      failedRefundCount,
      uncollectedBalance,
      totalCount: payments.length,
    };
  }, [payments, bookings]);

  const pendingVerificationPayments = useMemo(
    () => payments.filter((p) => p.status === "pending_verification"),
    [payments]
  );

  const modeDistribution = useMemo(() => {
    const total = metrics.captured || 1;
    return {
      onlinePct: Math.round((metrics.online / total) * 100),
      upiPct: Math.round((metrics.upi / total) * 100),
      curbsidePct: Math.round((metrics.curbsidePos / total) * 100),
    };
  }, [metrics]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      const isRefund = p.status === "refunded" || p.payment_method === "refund";
      if (statusFilter !== "all") {
        if (statusFilter === "captured" && ((p.status !== "captured" && p.status !== "successful") || isRefund)) {
          return false;
        }
        if (statusFilter === "pending_verification" && p.status !== "pending_verification") return false;
        if (statusFilter === "authorized" && p.status !== "authorized") return false;
        if (statusFilter === "refunded" && !isRefund) return false;
        if (statusFilter === "failed" && p.status !== "failed") return false;
      }

      if (methodFilter !== "all") {
        if (methodFilter === "refund" && !isRefund) {
          return false;
        }
        if (methodFilter === "online" && p.gateway !== "razorpay" && p.payment_method !== "card_online") {
          return false;
        }
        if (methodFilter === "upi" && p.gateway !== "upi" && p.payment_method !== "upi" && p.payment_method !== "upi_pos") {
          return false;
        }
        if (
          methodFilter === "curbside" &&
          p.gateway !== "cash" &&
          p.gateway !== "admin_pos" &&
          p.gateway !== "bank_transfer" &&
          p.gateway !== "cheque" &&
          p.payment_method !== "cash" &&
          p.payment_method !== "card_pos" &&
          p.payment_method !== "bank_transfer" &&
          p.payment_method !== "cheque"
        ) {
          return false;
        }
      }

      if (hubFilter !== "all") {
        const city = (p.booking?.location?.city || "").toLowerCase();
        if (!city.includes(hubFilter.toLowerCase())) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const ref = (p.transaction_ref || "").toLowerCase();
        const code = (p.booking?.booking_code || "").toLowerCase();
        const customer = (p.booking?.full_name || p.booking?.customer?.full_name || "").toLowerCase();
        const phone = (p.booking?.phone || p.booking?.customer?.phone || "").toLowerCase();
        const car = (p.booking?.car_name || p.booking?.car?.name || "").toLowerCase();

        return (
          ref.includes(q) ||
          code.includes(q) ||
          customer.includes(q) ||
          phone.includes(q) ||
          car.includes(q)
        );
      }

      return true;
    });
  }, [payments, statusFilter, methodFilter, hubFilter, searchQuery]);

  const copyToClipboard = (text: string, refKey: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedRef(refKey);
    setTimeout(() => setCopiedRef(null), 1800);
  };

  const openVerifyModal = (payment: PaymentRecord, initialDecision: "approve" | "reject") => {
    if (!hasManagePermission) return;
    setVerifyingPayment(payment);
    setVerifyDecision(initialDecision);
    setVerifyEvidenceRef("");
    setVerifyNotes("");
    setVerifyError(null);
    setVerifySuccess(null);
  };

  const handleSubmitUtrVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyingPayment || isVerifyingPayment || !hasManagePermission) return;

    setIsVerifyingPayment(true);
    setVerifyError(null);
    setVerifySuccess(null);

    try {
      const payload =
        verifyDecision === "approve"
          ? {
              decision: "approve",
              evidenceRef: verifyEvidenceRef.trim(),
              notes: verifyNotes.trim(),
            }
          : {
              decision: "reject",
              notes: verifyNotes.trim(),
            };

      const res = await fetch(`/api/v1/admin/payments/${verifyingPayment.id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to verify payment.");
      }

      setVerifySuccess(json.message || "Payment verification completed.");
      await refreshAuthoritativeLedger();
      setTimeout(() => {
        setVerifyingPayment(null);
        setVerifySuccess(null);
      }, 900);
    } catch (err: any) {
      setVerifyError(err?.message || "Payment verification failed.");
    } finally {
      setIsVerifyingPayment(false);
    }
  };

  const handleRecordManualPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingManual || !hasManagePermission) return;
    if (!manualBookingCode.trim() || !manualAmount.trim()) {
      setManualError("Please provide booking code and amount.");
      return;
    }

    setIsSubmittingManual(true);
    setManualError(null);
    setManualSuccess(null);

    try {
      const res = await fetch("/api/v1/admin/payments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: manualBookingCode.trim(),
          amount: parseFloat(manualAmount),
          paymentMethod: manualMethod,
          transactionRef: manualRef.trim(),
          notes: manualNotes.trim() || undefined,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to record manual settlement.");
      }

      setManualSuccess(json.message || "Settlement recorded successfully!");
      await refreshAuthoritativeLedger();
      setTimeout(() => {
        setIsManualModalOpen(false);
        setManualSuccess(null);
      }, 900);
    } catch (err: any) {
      setManualError(err.message || "Failed to record settlement.");
    } finally {
      setIsSubmittingManual(false);
    }
  };

  const exportToCSV = () => {
    const csvCell = escapeCsvCell;
    const headers = [
      "Transaction Reference",
      "Date",
      "Booking Code",
      "Customer Name",
      "Customer Phone",
      "Vehicle",
      "City Hub",
      "Payment Mode",
      "Gateway",
      "Status",
      "Amount (INR)",
    ];

    const rows = filteredPayments.map((p) => {
      const isRefund = p.status === "refunded" || p.payment_method === "refund";
      const amt = isRefund ? -Math.abs(Number(p.amount || 0)) : Number(p.amount || 0);
      return [
        csvCell(p.transaction_ref),
        csvCell(new Date(p.created_at).toLocaleString("en-IN")),
        csvCell(p.booking?.booking_code || ""),
        csvCell(p.booking?.full_name || ""),
        csvCell(p.booking?.phone || ""),
        csvCell(p.booking?.car_name || p.booking?.car?.name || ""),
        csvCell(p.booking?.location?.city || ""),
        csvCell(isRefund ? "refund" : p.payment_method || "online"),
        csvCell(p.gateway),
        csvCell(p.status),
        amt,
      ];
    });

    const csvBody = [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const blob = new Blob(["\uFEFF" + csvBody], { type: "text/csv;charset=utf-8;" });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", blobUrl);
    link.setAttribute(
      "download",
      `primerides_financial_ledger_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  };

  const getMethodBadge = (method?: string | null, gateway?: string) => {
    const m = (method || "").toLowerCase();
    const g = (gateway || "").toLowerCase();

    if (m === "refund" || g === "refund") {
      return (
        <span className="badge bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-pill d-inline-flex align-items-center gap-1">
          <RotateCcw className="w-3 h-3" />
          <span>Refund Disbursement</span>
        </span>
      );
    }
    if (m === "cash" || g === "cash") {
      return (
        <span className="badge bg-success-subtle text-success border border-success-subtle rounded-pill d-inline-flex align-items-center gap-1">
          <Banknote className="w-3 h-3" />
          <span>Cash in Hand</span>
        </span>
      );
    }
    if (m === "card_pos" || g === "admin_pos") {
      return (
        <span className="badge bg-info-subtle text-info border border-info-subtle rounded-pill d-inline-flex align-items-center gap-1">
          <CreditCard className="w-3 h-3" />
          <span>POS Terminal</span>
        </span>
      );
    }
    if (m === "upi" || m === "upi_pos" || g === "upi") {
      return (
        <span className="badge bg-primary-subtle text-primary border border-primary-subtle rounded-pill d-inline-flex align-items-center gap-1">
          <QrCode className="w-3 h-3" />
          <span>UPI QR</span>
        </span>
      );
    }
    if (m === "bank_transfer" || g === "bank_transfer" || m === "cheque" || g === "cheque") {
      return (
        <span className="badge bg-secondary-subtle text-secondary border border-secondary-subtle rounded-pill d-inline-flex align-items-center gap-1">
          <Banknote className="w-3 h-3" />
          <span>{m === "cheque" || g === "cheque" ? "Cheque" : "Bank Transfer"}</span>
        </span>
      );
    }
    return (
      <span className="badge bg-warning-subtle text-warning border border-warning-subtle rounded-pill d-inline-flex align-items-center gap-1">
        <CreditCard className="w-3 h-3" />
        <span>Razorpay</span>
      </span>
    );
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "captured":
      case "successful":
        return (
          <span className="badge bg-success-subtle text-success border border-success-subtle rounded-pill d-inline-flex align-items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>Settled / Captured</span>
          </span>
        );
      case "pending_verification":
        return (
          <span className="badge bg-warning-subtle text-warning border border-warning-subtle rounded-pill d-inline-flex align-items-center gap-1">
            <BadgeAlert className="w-3 h-3" />
            <span>Pending UTR Verification</span>
          </span>
        );
      case "pending":
        return (
          <span className="badge bg-secondary-subtle text-secondary border border-secondary-subtle rounded-pill d-inline-flex align-items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>Pending</span>
          </span>
        );
      case "failed":
        return (
          <span className="badge bg-danger-subtle text-danger border border-danger-subtle rounded-pill d-inline-flex align-items-center gap-1">
            <AlertCircle className="w-3 h-3" />
            <span>Failed</span>
          </span>
        );
      case "authorized":
        return (
          <span className="badge bg-info-subtle text-info border border-info-subtle rounded-pill d-inline-flex align-items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>Authorized Hold</span>
          </span>
        );
      case "refunded":
        return (
          <span className="badge bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-pill d-inline-flex align-items-center gap-1">
            <RotateCcw className="w-3 h-3" />
            <span>Refunded</span>
          </span>
        );
      default:
        return (
          <span className="badge bg-light text-muted border rounded-pill d-inline-flex align-items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>{status}</span>
          </span>
        );
    }
  };

  return (
    <PageContainer>
      {/* Top Header & Executive Action Bar */}
      <PageHeader
        eyebrow="Financial Management"
        title="Accounts & Financial Reports"
        description="Real-time transaction reconciliation, collection breakdowns by payment mode, and audit reports."
        actions={
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <button
              type="button"
              className="btn btn-white btn-sm border shadow-sm d-inline-flex align-items-center gap-1.5"
              onClick={() => window.print()}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Report</span>
            </button>
            {hasManagePermission && (
              <button
                type="button"
                className="btn btn-outline-primary btn-sm d-inline-flex align-items-center gap-1.5"
                onClick={() => {
                  setManualBookingCode("");
                  setManualAmount("");
                  setManualMethod("cash");
                  setManualRef("");
                  setManualNotes("");
                  setManualError(null);
                  setManualSuccess(null);
                  setIsManualModalOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Record Settlement</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm d-inline-flex align-items-center gap-1.5"
              onClick={exportToCSV}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-white" />
              <span>Export CSV</span>
            </button>
          </div>
        }
      />

      {/* 1. FINANCIAL KPI METRICS ROW */}
      <div className="row g-3 mb-4">
        {/* Total Settled Collections */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card h-100 border pastel-card pastel-card-mint">
            <div className="card-header pb-0 border-0 bg-transparent pt-3 px-4 d-flex align-items-center justify-content-between">
              <div className="avatar rounded-circle d-flex align-items-center justify-content-center bg-emerald-100 text-emerald-700" style={{ width: "42px", height: "42px" }}>
                <Wallet className="w-4 h-4" />
              </div>
              <TrendArrowBadge value={`${metrics.capturedCount} settled`} period="entries" pastelTheme="mint" />
            </div>
            <div className="card-body pt-3 px-4 pb-3">
              <p className="text-muted mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                Total Collections (Gross)
              </p>
              <h3 className="mb-1 fw-bold text-dark">
                ₹{metrics.captured.toLocaleString("en-IN")}
              </h3>
              <div className="d-flex align-items-center justify-content-between mt-1 pt-1 border-top" style={{ fontSize: "12px" }}>
                <span className="text-muted">Net Realized:</span>
                <strong className="text-emerald-700 fw-bold">
                  ₹{metrics.netRealized.toLocaleString("en-IN")}
                </strong>
              </div>
              <small className="text-muted d-block mt-0.5" style={{ fontSize: "11px" }}>
                {metrics.capturedCount} settlements (excl. {metrics.refundedCount} refunds)
              </small>
            </div>
          </div>
        </div>

        {/* Online Gateway (Razorpay) */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card h-100 border pastel-card pastel-card-lavender">
            <div className="card-header pb-0 border-0 bg-transparent pt-3 px-4 d-flex align-items-center justify-content-between">
              <div className="avatar rounded-circle d-flex align-items-center justify-content-center bg-purple-100 text-purple-700" style={{ width: "42px", height: "42px" }}>
                <CreditCard className="w-4 h-4" />
              </div>
              <TrendArrowBadge value={`${modeDistribution.onlinePct}% share`} period="Razorpay" pastelTheme="lavender" />
            </div>
            <div className="card-body pt-3 px-4 pb-3">
              <p className="text-muted mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                Online (Razorpay)
              </p>
              <h3 className="mb-1 fw-bold text-dark">
                ₹{metrics.online.toLocaleString("en-IN")}
              </h3>
              <small className="text-muted d-block" style={{ fontSize: "12px" }}>
                Secured via instant 3D Gateway
              </small>
            </div>
          </div>
        </div>

        {/* Handover POS & Cash */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card h-100 border pastel-card pastel-card-sky">
            <div className="card-header pb-0 border-0 bg-transparent pt-3 px-4 d-flex align-items-center justify-content-between">
              <div className="avatar rounded-circle d-flex align-items-center justify-content-center bg-sky-100 text-sky-700" style={{ width: "42px", height: "42px" }}>
                <Banknote className="w-4 h-4" />
              </div>
              <TrendArrowBadge value={`${modeDistribution.curbsidePct}% share`} period="curbside" pastelTheme="sky" />
            </div>
            <div className="card-body pt-3 px-4 pb-3">
              <p className="text-muted mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                Curbside POS & Cash
              </p>
              <h3 className="mb-1 fw-bold text-dark">
                ₹{metrics.curbsidePos.toLocaleString("en-IN")}
              </h3>
              <small className="text-muted d-block" style={{ fontSize: "12px" }}>
                Collected at vehicle delivery
              </small>
            </div>
          </div>
        </div>

        {/* Outstanding Booking Balance */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card h-100 border pastel-card pastel-card-peach">
            <div className="card-header pb-0 border-0 bg-transparent pt-3 px-4 d-flex align-items-center justify-content-between">
              <div className="avatar rounded-circle d-flex align-items-center justify-content-center bg-amber-100 text-amber-700" style={{ width: "42px", height: "42px" }}>
                <Clock className="w-4 h-4" />
              </div>
              <TrendArrowBadge value="Pending" period="handover" pastelTheme="peach" />
            </div>
            <div className="card-body pt-3 px-4 pb-3">
              <p className="text-muted mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                Outstanding Balance
              </p>
              <h3 className="mb-1 fw-bold text-dark">
                ₹{metrics.uncollectedBalance.toLocaleString("en-IN")}
              </h3>
              <small className="text-muted d-block" style={{ fontSize: "12px" }}>
                Pending collection at handover
              </small>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Revenue Dynamic Graph */}
      {(canViewPayments ?? (canManagePayments || currentAdmin?.role === "superadmin")) && (
        <div className="mb-4">
          <RevenueTrendAreaChart />
        </div>
      )}

      {/* 2. PAYMENT MODE DISTRIBUTION BAR */}
      <div className="card border mb-4">
        <div className="card-body p-4">
          <div className="d-flex align-items-center justify-content-between mb-3">
            <div className="d-flex align-items-center gap-2">
              <Percent className="w-4 h-4 text-primary" />
              <h6 className="card-title mb-0 fw-bold">Payment Mode Revenue Composition</h6>
            </div>
            <small className="text-muted">
              Total Settled: <strong className="text-dark">₹{metrics.captured.toLocaleString("en-IN")}</strong>
            </small>
          </div>

          <div className="progress progress-sm mb-3 rounded-pill overflow-hidden" style={{ height: "10px" }}>
            <div
              className="progress-bar bg-warning"
              style={{ width: `${modeDistribution.onlinePct || 0}%` }}
              title={`Online: ${modeDistribution.onlinePct}%`}
            />
            <div
              className="progress-bar bg-info"
              style={{ width: `${modeDistribution.curbsidePct || 0}%` }}
              title={`Curbside POS: ${modeDistribution.curbsidePct}%`}
            />
            <div
              className="progress-bar bg-primary"
              style={{ width: `${modeDistribution.upiPct || 0}%` }}
              title={`UPI QR: ${modeDistribution.upiPct}%`}
            />
          </div>

          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 pt-1" style={{ fontSize: "12px" }}>
            <div className="d-flex align-items-center gap-2">
              <span className="badge bg-warning rounded-circle p-1" style={{ width: "8px", height: "8px" }}></span>
              <span className="text-muted">Online 3D Gateway:</span>
              <strong className="text-dark">₹{metrics.online.toLocaleString("en-IN")} ({modeDistribution.onlinePct}%)</strong>
            </div>
            <div className="d-flex align-items-center gap-2">
              <span className="badge bg-info rounded-circle p-1" style={{ width: "8px", height: "8px" }}></span>
              <span className="text-muted">Curbside POS & Cash:</span>
              <strong className="text-dark">₹{metrics.curbsidePos.toLocaleString("en-IN")} ({modeDistribution.curbsidePct}%)</strong>
            </div>
            <div className="d-flex align-items-center gap-2">
              <span className="badge bg-primary rounded-circle p-1" style={{ width: "8px", height: "8px" }}></span>
              <span className="text-muted">UPI QR Transfer:</span>
              <strong className="text-dark">₹{metrics.upi.toLocaleString("en-IN")} ({modeDistribution.upiPct}%)</strong>
            </div>
            {metrics.refunded > 0 && (
              <div className="d-flex align-items-center gap-2">
                <span className="badge bg-purple-600 rounded-circle p-1" style={{ width: "8px", height: "8px" }}></span>
                <span className="text-muted">Refund Disbursements:</span>
                <strong className="text-purple-700">₹{metrics.refunded.toLocaleString("en-IN")} ({metrics.refundedCount})</strong>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. TRANSACTION LEDGER CONTROLS (ALIGNED 2-ROW LUXURY TOOLBAR) */}
      <div className="admin-filter-shell mb-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="admin-pill-bar admin-pill-bar--sm" role="tablist" aria-label="Filter transactions by status">
            {[
              { key: "all", label: "All", count: payments.length },
              { key: "captured", label: "Settled / Captured" },
              { key: "pending_verification", label: "Pending Verification", count: metrics.pendingVerificationCount },
              { key: "authorized", label: "Authorized Holds" },
              { key: "refunded", label: "Refunded" },
              { key: "failed", label: "Failed" },
            ].map((tab) => {
              const isSelected = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setStatusFilter(tab.key);
                    setLedgerPage(1);
                  }}
                  className={`admin-pill-btn ${isSelected ? "active" : ""}`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === "number" && (
                    <span className="admin-pill-count">{tab.count}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center pt-2 border-t border-slate-100">
          <div className="md:col-span-6 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="admin-search-accounts"
              name="admin-search-accounts"
              type="text"
              placeholder="Search Txn ID, booking code, customer..."
              aria-label="Search transactions by ID, customer, or method"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setLedgerPage(1);
              }}
              className="w-full h-9 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 focus:bg-white focus:border-[#c59b27] focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={methodFilter}
              onChange={(e) => {
                setMethodFilter(e.target.value);
                setLedgerPage(1);
              }}
              className="w-full h-9 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 focus:bg-white focus:border-[#c59b27] focus:outline-none"
            >
              <option value="all">All Payment Modes</option>
              <option value="online">Online Gateway</option>
              <option value="curbside">Curbside POS &amp; Cash</option>
              <option value="upi">UPI QR Code</option>
              <option value="refund">Refund Disbursements</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={hubFilter}
              onChange={(e) => {
                setHubFilter(e.target.value);
                setLedgerPage(1);
              }}
              className="w-full h-9 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 focus:bg-white focus:border-[#c59b27] focus:outline-none"
            >
              <option value="all">All Locations</option>
              {Array.from(
                new Map(
                  payments
                    .map((p) => p.booking?.location)
                    .filter((l): l is { id: number; name: string; city: string } => Boolean(l?.city || l?.name))
                    .map((l) => {
                      const label = (l.city || l.name).replace(/^Self Drive Car Rental in /i, "").trim();
                      return [label.toLowerCase(), label];
                    })
                ).entries()
              ).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 3B. PENDING UTR VERIFICATION QUEUE (CARDS) */}
      {pendingVerificationPayments.length > 0 && (
        <div className="bg-amber-50/60 border border-amber-200 rounded-2xl p-4 mb-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-200/70">
            <div className="flex items-center gap-2">
              <BadgeAlert className="w-4 h-4 text-amber-700" />
              <h6 className="mb-0 font-extrabold text-[#090e1a] text-sm">
                Pending UTR Verification Queue ({pendingVerificationPayments.length})
              </h6>
            </div>
            <small className="text-amber-900/80 text-xs">
              Verify bank statement credit before approving. UTR submissions never confirm bookings automatically.
            </small>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {pendingVerificationPayments.map((p) => (
              <div
                key={`pending-utr-${p.id}`}
                className="bg-white rounded-xl border border-amber-200 p-3.5 shadow-2xs space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <code className="font-bold text-xs text-[#090e1a] bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                    {p.transaction_ref}
                  </code>
                  <span className="font-black text-sm text-[#090e1a]">
                    ₹{Number(p.amount || 0).toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="text-xs">
                  <div className="font-bold text-[#8d6910]">
                    {p.booking?.booking_code || `BK-#${p.booking_id}`} • {p.booking?.car_name || p.booking?.car?.name || "Vehicle"}
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    {p.booking?.full_name || p.booking?.customer?.full_name || "Guest"} • {p.booking?.phone || p.booking?.customer?.phone || ""}
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-1.5">
                  {hasManagePermission ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-sm btn-success px-3 rounded-pill"
                        disabled={isVerifyingPayment}
                        onClick={() => openVerifyModal(p, "approve")}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger px-3 rounded-pill"
                        disabled={isVerifyingPayment}
                        onClick={() => openVerifyModal(p, "reject")}
                      >
                        Reject
                      </button>
                    </>
                  ) : (
                    <span className="badge bg-light text-muted border">View Only</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. FINANCIAL LEDGER CARDS GRID + PAGINATION */}
      <div className="space-y-4 mb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h6 className="mb-0 font-extrabold text-[#090e1a] text-sm">
            Transaction Ledger ({filteredPayments.length})
          </h6>
          <small className="text-slate-500 text-xs">
            Click any card to inspect full invoice &amp; receipt breakdown
          </small>
        </div>

        {filteredPayments.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#e8edf2] p-8 text-center shadow-2xs">
            <Receipt className="w-10 h-10 text-slate-400 mb-2 mx-auto" />
            <h6 className="font-bold text-[#090e1a] mb-1">No Transactions Found</h6>
            <p className="text-slate-500 mb-0 text-xs">
              No payments match your selected search query or filters.
            </p>
          </div>
        ) : (
          (() => {
            const totalPages = Math.max(1, Math.ceil(filteredPayments.length / LEDGER_PAGE_SIZE));
            const safePage = Math.min(ledgerPage, totalPages);
            const pagedPayments = filteredPayments.slice(
              (safePage - 1) * LEDGER_PAGE_SIZE,
              safePage * LEDGER_PAGE_SIZE
            );

            return (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {pagedPayments.map((p, idx) => {
                    const serial = (safePage - 1) * LEDGER_PAGE_SIZE + idx + 1;
                    const isCopied = copiedRef === `TXN-${p.id}`;
                    const isRefund = p.status === "refunded" || p.payment_method === "refund";
                    return (
                      <div
                        key={p.id}
                        onClick={() => setInspectingPayment(p)}
                        className="admin-data-card p-4 sm:p-5 cursor-pointer flex flex-col justify-between gap-3.5"
                      >
                        {/* Top Header: Ref + Copy + Date + Amount */}
                        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black bg-[#fdf5dd] text-[#8d6910] border border-[#e6cf8b] tabular-nums">
                                #{String(serial).padStart(2, "0")}
                              </span>
                              <code className="text-[#090e1a] font-bold bg-slate-100 px-2.5 py-0.5 rounded-lg border border-slate-200 text-xs">
                                {p.transaction_ref}
                              </code>
                              <button
                                type="button"
                                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer bg-transparent border-0"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  copyToClipboard(p.transaction_ref, `TXN-${p.id}`);
                                }}
                                title="Copy Transaction Ref"
                              >
                                {isCopied ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap">
                              <span className="font-medium text-slate-700">
                                {new Date(p.created_at).toLocaleDateString("en-IN", {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })}{" "}
                                •{" "}
                                {new Date(p.created_at).toLocaleTimeString("en-IN", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                              <span>• GW: {p.gateway}</span>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            {isRefund ? (
                              <>
                                <div className="font-black text-base text-purple-700">
                                  -₹{Number(p.amount || 0).toLocaleString("en-IN")}
                                </div>
                                <span className="text-[10px] font-bold uppercase text-purple-600">
                                  REFUND CREDIT
                                </span>
                              </>
                            ) : (
                              <>
                                <div className="font-black text-lg text-[#090e1a]">
                                  ₹{Number(p.amount || 0).toLocaleString("en-IN")}
                                </div>
                                <span className="text-[10px] font-bold uppercase text-slate-400">
                                  {p.currency || "INR"}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Middle Details Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div className="bg-slate-50/80 rounded-xl p-2.5 border border-slate-100">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                              Customer
                            </span>
                            <div className="font-bold text-[#090e1a] mt-0.5">
                              {p.booking?.full_name || p.booking?.customer?.full_name || "Guest Customer"}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {p.booking?.phone || p.booking?.customer?.phone || "No phone"}
                            </div>
                          </div>

                          <div className="bg-slate-50/80 rounded-xl p-2.5 border border-slate-100">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                              Booking &amp; Hub
                            </span>
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                              <code className="text-[#8d6910] font-bold text-xs">
                                {p.booking?.booking_code || `BK-#${p.booking_id}`}
                              </code>
                              {p.booking?.location?.city && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#fdf5dd] text-[#78550d] border border-[#e6cf8b]">
                                  {p.booking.location.city}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                              {p.booking?.car_name || p.booking?.car?.name || "Vehicle"}
                            </div>
                          </div>
                        </div>

                        {/* Bottom Footer: Badges + Actions */}
                        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            {getMethodBadge(p.payment_method, p.gateway)}
                            {getStatusBadge(p.status)}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {p.status === "pending_verification" && hasManagePermission && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-success rounded-pill px-2.5"
                                  disabled={isVerifyingPayment}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openVerifyModal(p, "approve");
                                  }}
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-danger rounded-pill px-2.5"
                                  disabled={isVerifyingPayment}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openVerifyModal(p, "reject");
                                  }}
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-[#090e1a] text-[#f7d58b] hover:brightness-110 transition-all border-0 cursor-pointer"
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspectingPayment(p);
                              }}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Inspect Receipt</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <AdminPagination
                  currentPage={safePage}
                  totalItems={filteredPayments.length}
                  pageSize={LEDGER_PAGE_SIZE}
                  onPageChange={setLedgerPage}
                  itemLabel="transactions"
                />
              </>
            );
          })()
        )}
      </div>

      {/* 5. INVOICE & RECEIPT MODAL */}
      <AdminModal
        isOpen={Boolean(inspectingPayment)}
        onClose={() => setInspectingPayment(null)}
        title="Transaction Invoice & Reconciliation"
        subtitle={inspectingPayment ? `Reference: ${inspectingPayment.transaction_ref}` : ""}
        size="lg"
        footer={
          <div className="d-flex align-items-center justify-content-between w-100">
            <button
              type="button"
              className="btn btn-light border btn-sm"
              onClick={() => setInspectingPayment(null)}
            >
              Close
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm d-inline-flex align-items-center gap-1.5"
              onClick={() => window.print()}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Tax Receipt</span>
            </button>
          </div>
        }
      >
        {inspectingPayment && (
          <div>
            {/* Header banner */}
            <div className="d-flex align-items-center justify-content-between p-3 bg-light rounded-3 mb-3 border">
              <div>
                <small className="text-muted text-uppercase fw-semibold d-block" style={{ fontSize: "11px" }}>
                  Settlement Status
                </small>
                <div className="mt-1">
                  {getStatusBadge(inspectingPayment.status)}
                </div>
              </div>
              <div className="text-end">
                <small className="text-muted text-uppercase fw-semibold d-block" style={{ fontSize: "11px" }}>
                  {inspectingPayment.status === "refunded" || inspectingPayment.payment_method === "refund"
                    ? "Refund Disbursement"
                    : "Collected Amount"}
                </small>
                <h4 className={`fw-bold mb-0 ${
                  inspectingPayment.status === "refunded" || inspectingPayment.payment_method === "refund"
                    ? "text-purple-700"
                    : "text-dark"
                }`}>
                  {inspectingPayment.status === "refunded" || inspectingPayment.payment_method === "refund" ? "-" : ""}
                  ₹{Number(inspectingPayment.amount || 0).toLocaleString("en-IN")}
                </h4>
              </div>
            </div>

            {/* Two-column summary */}
            <div className="row g-3 mb-3">
              <div className="col-12 col-md-6">
                <div className="p-3 border rounded-3 h-100">
                  <h6 className="fw-bold text-dark mb-2" style={{ fontSize: "13px" }}>
                    Customer Details
                  </h6>
                  <div className="d-flex flex-column gap-1" style={{ fontSize: "12.5px" }}>
                    <div>
                      <span className="text-muted">Name: </span>
                      <strong className="text-dark">
                        {inspectingPayment.booking?.full_name || inspectingPayment.booking?.customer?.full_name || "N/A"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-muted">Phone: </span>
                      <span className="text-dark font-mono">
                        {inspectingPayment.booking?.phone || inspectingPayment.booking?.customer?.phone || "N/A"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted">Email: </span>
                      <span className="text-dark">
                        {inspectingPayment.booking?.email || inspectingPayment.booking?.customer?.email || "N/A"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6">
                <div className="p-3 border rounded-3 h-100">
                  <h6 className="fw-bold text-dark mb-2" style={{ fontSize: "13px" }}>
                    Booking & Vehicle
                  </h6>
                  <div className="d-flex flex-column gap-1" style={{ fontSize: "12.5px" }}>
                    <div>
                      <span className="text-muted">Booking Code: </span>
                      <code className="text-primary fw-bold">
                        {inspectingPayment.booking?.booking_code || `BK-#${inspectingPayment.booking_id}`}
                      </code>
                    </div>
                    <div>
                      <span className="text-muted">Vehicle: </span>
                      <strong className="text-dark">
                        {inspectingPayment.booking?.car_name || inspectingPayment.booking?.car?.name || "N/A"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-muted">Location Hub: </span>
                      <span className="text-dark">
                        {inspectingPayment.booking?.location?.name || inspectingPayment.booking?.location?.city || "N/A"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Price Snapshot & Ledger breakdown (Clean Card Grid) */}
            <div className="rounded-xl border border-[#e8edf2] overflow-hidden bg-white">
              <div className="py-2.5 px-3.5 bg-slate-50 border-b border-[#e8edf2]">
                <h6 className="mb-0 font-bold text-xs text-[#090e1a]">
                  Rental Package &amp; Ledger Breakdown
                </h6>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-[10.5px] font-bold uppercase text-slate-400 block">KM Package Tier</span>
                  <span className="font-bold text-[#090e1a]">
                    {inspectingPayment.booking?.price_snapshot?.plan_name ||
                      inspectingPayment.booking?.rental_plan?.name ||
                      "Standard Rental"}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-[10.5px] font-bold uppercase text-slate-400 block">Included Kilometers</span>
                  <span className="font-bold text-[#090e1a]">
                    {inspectingPayment.booking?.price_snapshot?.free_km ||
                      inspectingPayment.booking?.rental_plan?.free_km ||
                      300}{" "}
                    KM
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-[10.5px] font-bold uppercase text-slate-400 block">Extra KM Overage Rate</span>
                  <span className="font-bold text-[#090e1a]">
                    ₹{Number(inspectingPayment.booking?.price_snapshot?.extra_km_rate || 7)} / km
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-[10.5px] font-bold uppercase text-slate-400 block">Security Deposit (Refundable)</span>
                  <span className="font-bold text-[#090e1a]">
                    ₹{Number(inspectingPayment.booking?.price_snapshot?.security_deposit || 5000).toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="sm:col-span-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-[10.5px] font-bold uppercase text-slate-400 block">Payment Gateway / Processor</span>
                  <span className="font-bold text-[#090e1a] capitalize">
                    {inspectingPayment.gateway} ({inspectingPayment.payment_method || "standard"})
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </AdminModal>
      {/* MODAL 2: Record Manual Offline Payment Modal */}
      {isManualModalOpen && (
        <AdminModal
          isOpen={isManualModalOpen}
          onClose={() => setIsManualModalOpen(false)}
          title="Record Curbside & Offline Settlement"
          subtitle="Log cash collections, curbside POS terminal swipes, UPI transfers, or bank deposits."
          size="md"
        >
          {manualSuccess && (
            <div className="p-3 bg-success-subtle border border-success-subtle text-success small rounded-3 mb-3 d-flex align-items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{manualSuccess}</span>
            </div>
          )}

          {manualError && (
            <div className="p-3 bg-danger-subtle border border-danger-subtle text-danger small rounded-3 mb-3 d-flex align-items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>{manualError}</span>
            </div>
          )}

          <form onSubmit={handleRecordManualPayment} className="d-flex flex-column gap-3">
            <div>
              <label className="form-label fw-bold small text-dark mb-1">
                Booking Number / Code *
              </label>
              <input
                type="text"
                required
                className="form-control form-control-sm font-monospace"
                placeholder="e.g. PR-2026-102941 or 12"
                value={manualBookingCode}
                onChange={(e) => setManualBookingCode(e.target.value)}
              />
              <small className="text-muted d-block mt-0.5" style={{ fontSize: "11px" }}>
                Enter the booking code or ID to attribute this collection.
              </small>
            </div>

            <div className="row g-2">
              <div className="col-12 col-sm-6">
                <label className="form-label fw-bold small text-dark mb-1">
                  Amount Collected (₹ INR) *
                </label>
                <div className="input-group input-group-sm">
                  <span className="input-group-text">₹</span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    min="1"
                    className="form-control form-control-sm fw-bold"
                    placeholder="e.g. 5000"
                    value={manualAmount}
                    onChange={(e) => setManualAmount(e.target.value)}
                  />
                </div>
              </div>

              <div className="col-12 col-sm-6">
                <label className="form-label fw-bold small text-dark mb-1">
                  Payment Mode *
                </label>
                <select
                  className="form-select form-select-sm"
                  value={manualMethod}
                  onChange={(e) => setManualMethod(e.target.value)}
                >
                  <option value="cash">Cash at Curbside</option>
                  <option value="card_pos">Curbside POS Terminal (Card)</option>
                  <option value="upi">UPI Direct / QR Code</option>
                  <option value="bank_transfer">Bank Transfer (NEFT/RTGS)</option>
                  <option value="cheque">Corporate Cheque</option>
                </select>
              </div>
            </div>

            <div>
              <label className="form-label fw-bold small text-dark mb-1">
                Transaction / Slip Reference No.
              </label>
              <input
                type="text"
                className="form-control form-control-sm font-monospace"
                placeholder="e.g. POS-98412 or UPI UTR No."
                value={manualRef}
                onChange={(e) => setManualRef(e.target.value)}
              />
            </div>

            <div>
              <label className="form-label fw-bold small text-dark mb-1">
                Settlement Notes / Handover Agent
              </label>
              <textarea
                rows={2}
                className="form-control form-control-sm"
                placeholder="e.g. Collected by hub executive at Terminal 3 handover..."
                value={manualNotes}
                onChange={(e) => setManualNotes(e.target.value)}
              />
            </div>

            <div className="d-flex align-items-center justify-content-end gap-2 pt-3 border-top mt-2">
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="btn btn-sm btn-white border rounded-pill px-3"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingManual}
                className="btn btn-sm btn-primary rounded-pill px-4 d-inline-flex align-items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isSubmittingManual ? "Recording..." : "Record Settlement"}</span>
              </button>
            </div>
          </form>
        </AdminModal>
      )}
      {/* MODAL 3: Admin UTR Verification Modal */}
      {verifyingPayment && hasManagePermission && (
        <AdminModal
          isOpen={Boolean(verifyingPayment)}
          onClose={() => {
            if (!isVerifyingPayment) setVerifyingPayment(null);
          }}
          title={verifyDecision === "approve" ? "Approve Pending UPI UTR" : "Reject Pending UPI UTR"}
          subtitle={`Payment #${verifyingPayment.id} • UTR: ${verifyingPayment.transaction_ref}`}
          size="md"
        >
          {verifySuccess && (
            <div className="p-3 bg-success-subtle border border-success-subtle text-success small rounded-3 mb-3 d-flex align-items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{verifySuccess}</span>
            </div>
          )}

          {verifyError && (
            <div className="p-3 bg-danger-subtle border border-danger-subtle text-danger small rounded-3 mb-3 d-flex align-items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>{verifyError}</span>
            </div>
          )}

          <div className="p-3 rounded-3 bg-light border mb-3 small">
            <div className="d-flex justify-content-between mb-1">
              <span className="text-muted">Booking:</span>
              <strong className="text-dark">
                {verifyingPayment.booking?.booking_code || `BK-#${verifyingPayment.booking_id}`}
              </strong>
            </div>
            <div className="d-flex justify-content-between mb-1">
              <span className="text-muted">Customer:</span>
              <strong className="text-dark">
                {verifyingPayment.booking?.full_name || verifyingPayment.booking?.customer?.full_name || "Guest"}
              </strong>
            </div>
            <div className="d-flex justify-content-between">
              <span className="text-muted">Submitted Amount:</span>
              <strong className="text-dark">
                ₹{Number(verifyingPayment.amount || 0).toLocaleString("en-IN")}
              </strong>
            </div>
          </div>

          <form onSubmit={handleSubmitUtrVerification} className="d-flex flex-column gap-3">
            <div>
              <label className="form-label fw-bold small text-dark mb-1">Decision</label>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  disabled={isVerifyingPayment}
                  className={`btn btn-sm flex-fill ${verifyDecision === "approve" ? "btn-success" : "btn-outline-secondary"}`}
                  onClick={() => setVerifyDecision("approve")}
                >
                  Approve (Verified in Bank)
                </button>
                <button
                  type="button"
                  disabled={isVerifyingPayment}
                  className={`btn btn-sm flex-fill ${verifyDecision === "reject" ? "btn-danger" : "btn-outline-secondary"}`}
                  onClick={() => setVerifyDecision("reject")}
                >
                  Reject UTR
                </button>
              </div>
            </div>

            {verifyDecision === "approve" && (
              <div>
                <label className="form-label fw-bold small text-dark mb-1">
                  Independent Bank / Statement Evidence Reference *
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  disabled={isVerifyingPayment}
                  className="form-control form-control-sm font-monospace"
                  placeholder="e.g. HDFC-STMT-20261203-991"
                  value={verifyEvidenceRef}
                  onChange={(e) => setVerifyEvidenceRef(e.target.value)}
                />
                <small className="text-muted d-block mt-0.5" style={{ fontSize: "11px" }}>
                  Must reference a bank statement / settlement ID, not merely repeat the customer UTR.
                </small>
              </div>
            )}

            <div>
              <label className="form-label fw-bold small text-dark mb-1">
                {verifyDecision === "approve" ? "Verification Notes (min 10 chars) *" : "Rejection Reason"}
              </label>
              <textarea
                rows={3}
                required={verifyDecision === "approve"}
                minLength={verifyDecision === "approve" ? 10 : undefined}
                disabled={isVerifyingPayment}
                className="form-control form-control-sm"
                placeholder={
                  verifyDecision === "approve"
                    ? "Describe how the credit was independently verified in the bank ledger..."
                    : "Reason for rejecting this UTR submission..."
                }
                value={verifyNotes}
                onChange={(e) => setVerifyNotes(e.target.value)}
              />
            </div>

            <div className="d-flex align-items-center justify-content-end gap-2 pt-3 border-top">
              <button
                type="button"
                disabled={isVerifyingPayment}
                onClick={() => setVerifyingPayment(null)}
                className="btn btn-sm btn-white border rounded-pill px-3"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isVerifyingPayment}
                className={`btn btn-sm rounded-pill px-4 ${verifyDecision === "approve" ? "btn-success" : "btn-danger"}`}
              >
                {isVerifyingPayment
                  ? "Submitting..."
                  : verifyDecision === "approve"
                    ? "Confirm Approval"
                    : "Confirm Rejection"}
              </button>
            </div>
          </form>
        </AdminModal>
      )}
    </PageContainer>
  );
}
