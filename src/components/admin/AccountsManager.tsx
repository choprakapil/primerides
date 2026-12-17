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
      .filter((b) => b.status === "pending" || b.status === "confirmed" || b.status === "active")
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

      {/* 3. TRANSACTION LEDGER CONTROLS (TABS, FILTERS & SEARCH) */}
      <div className="card border mb-4">
        <div className="card-body p-3">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
            {/* Authentic Nexlink Nav Pills */}
            <ul className="nav nav-pills nav-pills-custom flex-wrap gap-1 p-1 bg-light rounded-4 mb-0 max-w-full" role="tablist">
              <li className="nav-item">
                <button
                  className={`nav-link rounded-pill ${statusFilter === "all" ? "active" : ""}`}
                  onClick={() => setStatusFilter("all")}
                >
                  All ({payments.length})
                </button>
              </li>
              <li className="nav-item">
                <button
                  className={`nav-link rounded-pill ${statusFilter === "captured" ? "active" : ""}`}
                  onClick={() => setStatusFilter("captured")}
                >
                  Settled / Captured
                </button>
              </li>
              <li className="nav-item">
                <button
                  className={`nav-link rounded-pill ${statusFilter === "pending_verification" ? "active" : ""}`}
                  onClick={() => setStatusFilter("pending_verification")}
                >
                  Pending Verification ({metrics.pendingVerificationCount})
                </button>
              </li>
              <li className="nav-item">
                <button
                  className={`nav-link rounded-pill ${statusFilter === "authorized" ? "active" : ""}`}
                  onClick={() => setStatusFilter("authorized")}
                >
                  Authorized Holds
                </button>
              </li>
              <li className="nav-item">
                <button
                  className={`nav-link rounded-pill ${statusFilter === "refunded" ? "active" : ""}`}
                  onClick={() => setStatusFilter("refunded")}
                >
                  Refunded
                </button>
              </li>
              <li className="nav-item">
                <button
                  className={`nav-link rounded-pill ${statusFilter === "failed" ? "active" : ""}`}
                  onClick={() => setStatusFilter("failed")}
                >
                  Failed
                </button>
              </li>
            </ul>

            {/* Filter Dropdowns & Search */}
            <div className="d-flex align-items-center gap-2 flex-wrap ms-auto">
              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="form-select form-select-sm w-auto"
              >
                <option value="all">All Modes</option>
                <option value="online">Online Gateway</option>
                <option value="curbside">Curbside POS & Cash</option>
                <option value="upi">UPI QR Code</option>
                <option value="refund">Refund Disbursements</option>
              </select>

              <select
                value={hubFilter}
                onChange={(e) => setHubFilter(e.target.value)}
                className="form-select form-select-sm w-auto"
              >
                <option value="all">All Locations</option>
                <option value="delhi">Delhi NCR</option>
                <option value="lucknow">Lucknow</option>
              </select>

              <div className="position-relative w-full sm:w-auto" style={{ minWidth: "min(220px, 100%)" }}>
                <input
                  id="admin-search-accounts"
                  name="admin-search-accounts"
                  type="text"
                  placeholder="Search Txn ID, customer..."
                  aria-label="Search transactions by ID, customer, or method"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="form-control form-control-sm ps-5"
                />
                <Search className="w-4 h-4 text-muted position-absolute top-50 start-0 translate-middle-y ms-2.5 pointer-events-none" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3B. PENDING UTR VERIFICATION QUEUE */}
      {pendingVerificationPayments.length > 0 && (
        <div className="card border border-warning-subtle mb-4 overflow-hidden">
          <div className="card-header py-3 px-4 bg-warning-subtle border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div className="d-flex align-items-center gap-2">
              <BadgeAlert className="w-4 h-4 text-warning" />
              <h6 className="mb-0 fw-bold text-dark">
                Pending UTR Verification Queue ({pendingVerificationPayments.length})
              </h6>
            </div>
            <small className="text-muted">
              Verify bank statement credit before approving. Customer UTR submissions do not confirm bookings automatically.
            </small>
          </div>
          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th className="py-2 px-4 text-uppercase text-muted" style={{ fontSize: "11px" }}>Submitted UTR</th>
                  <th className="py-2 px-4 text-uppercase text-muted" style={{ fontSize: "11px" }}>Booking</th>
                  <th className="py-2 px-4 text-uppercase text-muted" style={{ fontSize: "11px" }}>Customer</th>
                  <th className="py-2 px-4 text-uppercase text-muted text-end" style={{ fontSize: "11px" }}>Amount</th>
                  <th className="py-2 px-4 text-uppercase text-muted text-end" style={{ fontSize: "11px" }}>Verification</th>
                </tr>
              </thead>
              <tbody>
                {pendingVerificationPayments.map((p) => (
                  <tr key={`pending-utr-${p.id}`}>
                    <td className="py-2.5 px-4">
                      <code className="fw-bold text-dark bg-light px-2 py-0.5 rounded border">
                        {p.transaction_ref}
                      </code>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="fw-semibold text-primary">
                        {p.booking?.booking_code || `BK-#${p.booking_id}`}
                      </span>
                      <small className="d-block text-muted">
                        {p.booking?.car_name || p.booking?.car?.name || "Vehicle"}
                      </small>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="fw-semibold text-dark">
                        {p.booking?.full_name || p.booking?.customer?.full_name || "Guest"}
                      </div>
                      <small className="text-muted">
                        {p.booking?.phone || p.booking?.customer?.phone || ""}
                      </small>
                    </td>
                    <td className="py-2.5 px-4 text-end fw-bold">
                      ₹{Number(p.amount || 0).toLocaleString("en-IN")}
                    </td>
                    <td className="py-2.5 px-4 text-end">
                      {hasManagePermission ? (
                        <div className="d-inline-flex align-items-center gap-1.5">
                          <button
                            type="button"
                            className="btn btn-sm btn-success px-2.5"
                            disabled={isVerifyingPayment}
                            onClick={() => openVerifyModal(p, "approve")}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger px-2.5"
                            disabled={isVerifyingPayment}
                            onClick={() => openVerifyModal(p, "reject")}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="badge bg-light text-muted border">View Only</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. FINANCIAL LEDGER TABLE */}
      <div className="card border mb-4 overflow-hidden">
        <div className="card-header d-flex align-items-center justify-content-between py-3 px-4 border-bottom bg-transparent">
          <h6 className="card-title mb-0 fw-bold text-dark">
            Transaction Ledger ({filteredPayments.length})
          </h6>
          <small className="text-muted">
            Click any row to inspect invoice & receipt breakdown
          </small>
        </div>

        {filteredPayments.length === 0 ? (
          <div className="card-body p-5 text-center">
            <Receipt className="w-10 h-10 text-muted mb-2 mx-auto" />
            <h6 className="fw-bold text-dark">No Transactions Found</h6>
            <p className="text-muted mb-0" style={{ fontSize: "13px" }}>
              No payments match your selected search query or filters.
            </p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th className="py-3 px-4 text-uppercase text-muted" style={{ fontSize: "11px" }}>Txn Reference</th>
                  <th className="py-3 px-4 text-uppercase text-muted" style={{ fontSize: "11px" }}>Date & Time</th>
                  <th className="py-3 px-4 text-uppercase text-muted" style={{ fontSize: "11px" }}>Customer</th>
                  <th className="py-3 px-4 text-uppercase text-muted" style={{ fontSize: "11px" }}>Booking / Vehicle</th>
                  <th className="py-3 px-4 text-uppercase text-muted" style={{ fontSize: "11px" }}>Payment Mode</th>
                  <th className="py-3 px-4 text-uppercase text-muted" style={{ fontSize: "11px" }}>Status</th>
                  <th className="py-3 px-4 text-uppercase text-muted text-end" style={{ fontSize: "11px" }}>Amount</th>
                  <th className="py-3 px-4 text-uppercase text-muted text-end" style={{ fontSize: "11px" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredPayments.map((p) => {
                  const isCopied = copiedRef === `TXN-${p.id}`;
                  return (
                    <tr
                      key={p.id}
                      className="cursor-pointer"
                      onClick={() => setInspectingPayment(p)}
                    >
                      {/* Txn Reference */}
                      <td className="py-3 px-4">
                        <div className="d-flex align-items-center gap-1.5">
                          <code className="text-dark fw-bold bg-light px-2 py-0.5 rounded border" style={{ fontSize: "11.5px" }}>
                            {p.transaction_ref}
                          </code>
                          <button
                            type="button"
                            className="btn btn-sm btn-link p-0 text-muted"
                            onClick={(e) => {
                              e.stopPropagation();
                              copyToClipboard(p.transaction_ref, `TXN-${p.id}`);
                            }}
                            title="Copy Transaction Ref"
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-success" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        <small className="text-muted d-block mt-0.5" style={{ fontSize: "11px" }}>
                          GW: {p.gateway}
                        </small>
                      </td>

                      {/* Date & Time */}
                      <td className="py-3 px-4">
                        <div className="fw-semibold text-dark" style={{ fontSize: "13px" }}>
                          {new Date(p.created_at).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </div>
                        <small className="text-muted" style={{ fontSize: "11px" }}>
                          {new Date(p.created_at).toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </small>
                      </td>

                      {/* Customer */}
                      <td className="py-3 px-4">
                        <div className="fw-bold text-dark" style={{ fontSize: "13px" }}>
                          {p.booking?.full_name || p.booking?.customer?.full_name || "Guest Customer"}
                        </div>
                        <small className="text-muted" style={{ fontSize: "11.5px" }}>
                          {p.booking?.phone || p.booking?.customer?.phone || "No phone"}
                        </small>
                      </td>

                      {/* Booking / Vehicle */}
                      <td className="py-3 px-4">
                        <div className="d-flex align-items-center gap-1.5">
                          <code className="text-primary fw-bold" style={{ fontSize: "12px" }}>
                            {p.booking?.booking_code || `BK-#${p.booking_id}`}
                          </code>
                          {p.booking?.location?.city && (
                            <span className="badge bg-light text-muted border rounded-pill" style={{ fontSize: "10px" }}>
                              {p.booking.location.city}
                            </span>
                          )}
                        </div>
                        <small className="text-muted d-block mt-0.5" style={{ fontSize: "11.5px" }}>
                          {p.booking?.car_name || p.booking?.car?.name || "Vehicle"}
                        </small>
                      </td>

                      {/* Payment Mode */}
                      <td className="py-3 px-4">
                        {getMethodBadge(p.payment_method, p.gateway)}
                      </td>

                      {/* Settlement Status */}
                      <td className="py-3 px-4">
                        {getStatusBadge(p.status)}
                      </td>

                      {/* Amount */}
                      <td className="py-3 px-4 text-end">
                        {p.status === "refunded" || p.payment_method === "refund" ? (
                          <div>
                            <div className="fw-bold text-purple-700" style={{ fontSize: "14px" }}>
                              -₹{Number(p.amount || 0).toLocaleString("en-IN")}
                            </div>
                            <small className="text-purple fw-semibold text-uppercase" style={{ fontSize: "10px" }}>
                              REFUND CREDIT
                            </small>
                          </div>
                        ) : (
                          <div>
                            <div className="fw-bold text-dark" style={{ fontSize: "14px" }}>
                              ₹{Number(p.amount || 0).toLocaleString("en-IN")}
                            </div>
                            <small className="text-muted text-uppercase" style={{ fontSize: "10.5px" }}>
                              {p.currency || "INR"}
                            </small>
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-end">
                        <div className="d-inline-flex align-items-center gap-1.5">
                          {p.status === "pending_verification" && hasManagePermission && (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-success"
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
                                className="btn btn-sm btn-outline-danger"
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
                            className="btn btn-sm btn-white border shadow-sm d-inline-flex align-items-center gap-1"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectingPayment(p);
                            }}
                          >
                            <Eye className="w-3.5 h-3.5 text-primary" />
                            <span>View</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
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

            {/* Price Snapshot & Ledger breakdown */}
            <div className="card border mb-0">
              <div className="card-header py-2.5 px-3 bg-light border-bottom">
                <h6 className="mb-0 fw-bold" style={{ fontSize: "12.5px" }}>
                  Rental Package & Ledger Breakdown
                </h6>
              </div>
              <div className="table-responsive">
                <table className="table table-sm table-bordered align-middle mb-0" style={{ fontSize: "12.5px" }}>
                  <tbody>
                    <tr>
                      <td className="text-muted ps-3" style={{ width: "40%" }}>KM Package Tier</td>
                      <td className="fw-semibold ps-3">
                        {inspectingPayment.booking?.price_snapshot?.plan_name ||
                          inspectingPayment.booking?.rental_plan?.name ||
                          "Standard Rental"}
                      </td>
                    </tr>
                    <tr>
                      <td className="text-muted ps-3">Included Kilometers</td>
                      <td className="fw-semibold ps-3">
                        {inspectingPayment.booking?.price_snapshot?.free_km ||
                          inspectingPayment.booking?.rental_plan?.free_km ||
                          300}{" "}
                        KM
                      </td>
                    </tr>
                    <tr>
                      <td className="text-muted ps-3">Extra KM Overage Rate</td>
                      <td className="fw-semibold ps-3">
                        ₹{Number(inspectingPayment.booking?.price_snapshot?.extra_km_rate || 7)} / km
                      </td>
                    </tr>
                    <tr>
                      <td className="text-muted ps-3">Security Deposit (Refundable)</td>
                      <td className="fw-semibold ps-3">
                        ₹{Number(inspectingPayment.booking?.price_snapshot?.security_deposit || 5000).toLocaleString("en-IN")}
                      </td>
                    </tr>
                    <tr>
                      <td className="text-muted ps-3">Payment Gateway / Processor</td>
                      <td className="fw-semibold ps-3 text-capitalize">
                        {inspectingPayment.gateway} ({inspectingPayment.payment_method || "standard"})
                      </td>
                    </tr>
                  </tbody>
                </table>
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
                placeholder="e.g. Collected by Driver Amit at Terminal 3 handover..."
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
