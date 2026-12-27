"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { trackPaymentInitiated, trackPaymentCompleted } from "@/lib/analytics";
import { BookingPaymentConfig, DEFAULT_POLICIES_CONFIG } from "@/types/siteSettings";
import { useFocusTrap } from "@/lib/useFocusTrap";

export interface PaymentRecord {
  id: number;
  booking_id: number;
  amount: any;
  currency: string;
  gateway: string;
  transaction_ref?: string | null;
  gateway_payment_id?: string | null;
  gateway_order_id?: string | null;
  payment_method?: string | null;
  status: string;
  created_at: string | Date;
  booking?: {
    id: number;
    booking_code?: string;
    booking_number?: string;
    car_name?: string | null;
    start_date: string | Date;
    end_date: string | Date;
    car?: {
      name?: string;
      model?: string | null;
    } | null;
    rental_plan?: {
      name: string;
    } | null;
  } | null;
}

export interface UnpaidBookingRecord {
  id: number;
  booking_code?: string;
  booking_number?: string;
  car_name?: string | null;
  total_amount?: any;
  totalPaid?: any;
  outstandingBalance?: any;
  hasPendingUtrVerification?: boolean;
  pendingUtrRef?: string | null;
  status?: string;
  start_date: string | Date;
  end_date: string | Date;
  isPaid?: boolean;
  notes?: string;
  car?: {
    name?: string;
    model?: string | null;
  } | null;
  location?: { name: string } | null;
  rental_plan?: {
    name: string;
    free_km?: number;
  } | null;
  price_snapshot?: {
    plan_name?: string;
    security_deposit?: any;
  } | null;
  payments?: Array<{
    id: number;
    status: string;
    payment_method?: string | null;
    transaction_ref?: string | null;
  }>;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
}

export interface ManualUpiConfig {
  upiId?: string | null;
  qrImageUrl?: string | null;
  accountName?: string | null;
}

interface PaymentsLedgerClientProps {
  initialPayments: PaymentRecord[];
  initialPaymentsPagination?: PaginationMeta;
  initialUnpaidBookings: UnpaidBookingRecord[];
  initialUnpaidPagination?: PaginationMeta;
  initialTotalOutstandingBalance?: number;
  manualUpiConfig?: ManualUpiConfig | null;
  bookingPaymentConfig?: BookingPaymentConfig;
  customerEmail?: string;
  customerPhone?: string;
  customerName?: string;
}

function sanitizeManualUpiConfig(config?: ManualUpiConfig | null): {
  upiId: string | null;
  qrImageUrl: string | null;
  accountName: string | null;
} {
  if (!config || typeof config !== "object") {
    return { upiId: null, qrImageUrl: null, accountName: null };
  }
  const rawUpi = typeof config.upiId === "string" ? config.upiId.trim() : "";
  const validUpi = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}$/.test(rawUpi) ? rawUpi : null;

  const rawQr = typeof config.qrImageUrl === "string" ? config.qrImageUrl.trim() : "";
  const validQr =
    rawQr && (rawQr.startsWith("https://") || rawQr.startsWith("/")) ? rawQr : null;

  const rawName = typeof config.accountName === "string" ? config.accountName.trim() : "";
  const validName = rawName ? rawName : null;

  return { upiId: validUpi, qrImageUrl: validQr, accountName: validName };
}

export default function PaymentsLedgerClient({
  initialPayments,
  initialPaymentsPagination,
  initialUnpaidBookings,
  initialUnpaidPagination,
  initialTotalOutstandingBalance,
  manualUpiConfig = null,
  bookingPaymentConfig,
  customerEmail = "customer@primerides.in",
  customerPhone = "+91 99999 99999",
  customerName = "PrimeRides Member",
}: PaymentsLedgerClientProps) {
  const validatedUpiConfig = sanitizeManualUpiConfig(manualUpiConfig);
  const paymentCfg = {
    ...DEFAULT_POLICIES_CONFIG.bookingPayment!,
    ...(bookingPaymentConfig || {}),
  };
  const minAdvancePct = Math.min(99, Math.max(1, Number(paymentCfg.minAdvancePercentage || 20)));
  const router = useRouter();
  const searchParams = useSearchParams();
  const [payments, setPayments] = useState<PaymentRecord[]>(initialPayments);
  const [paymentsPagination, setPaymentsPagination] = useState<PaginationMeta>(
    initialPaymentsPagination || {
      page: 1,
      limit: 20,
      totalCount: initialPayments.length,
      totalPages: 1,
    }
  );
  const [unpaidList, setUnpaidList] = useState<UnpaidBookingRecord[]>(initialUnpaidBookings);
  const [unpaidPagination, setUnpaidPagination] = useState<PaginationMeta>(
    initialUnpaidPagination || {
      page: 1,
      limit: 10,
      totalCount: initialUnpaidBookings.length,
      totalPages: 1,
    }
  );
  const [totalOutstandingBalance, setTotalOutstandingBalance] = useState<number>(
    Number.isFinite(Number(initialTotalOutstandingBalance))
      ? Number(initialTotalOutstandingBalance)
      : initialUnpaidBookings.reduce(
          (acc, b) => acc + Math.max(0, Number(b.total_amount || 0) - Number(b.totalPaid || 0)),
          0
        )
  );
  const [filter, setFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoadingPage, setIsLoadingPage] = useState(false);

  // Checkout Modal State (strictly 2 payment options: Minimum Advance % vs Full 100%)
  const [selectedBooking, setSelectedBooking] = useState<UnpaidBookingRecord | null>(null);
  const [paymentOption, setPaymentOption] = useState<"advance" | "full">("advance");
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const autoOpenedBookingRef = useRef<string | null>(null);
  const checkoutModalRef = useFocusTrap<HTMLDivElement>({
    isOpen: Boolean(selectedBooking),
    onClose: () => {
      if (!isProcessing) setSelectedBooking(null);
    },
    initialFocus: "first",
  });

  // Auto-open payment modal when redirected right after completing a reservation
  useEffect(() => {
    const qBookingId = searchParams?.get("bookingId");
    const qCheckout = searchParams?.get("checkout");
    if (!qBookingId || qCheckout !== "1") return;
    if (autoOpenedBookingRef.current === qBookingId) return;
    const match = unpaidList.find((b) => String(b.id) === String(qBookingId) && !b.isPaid);
    if (match) {
      autoOpenedBookingRef.current = qBookingId;
      setSelectedBooking(match);
      setPaymentOption(Number(match.totalPaid || 0) > 0 ? "full" : "advance");
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [searchParams, unpaidList]);

  const refreshAuthoritativeLedger = useCallback(
    async (targetPaymentsPage?: number, targetUnpaidPage?: number) => {
      const nextPPage = targetPaymentsPage ?? paymentsPagination.page;
      const nextUPage = targetUnpaidPage ?? unpaidPagination.page;
      setIsLoadingPage(true);
      try {
        const ledgerRes =
          nextPPage === 1 && nextUPage === 1
            ? await fetch("/api/v1/customer/payments", { cache: "no-store" })
            : await fetch(
                `/api/v1/customer/payments?paymentsPage=${nextPPage}&paymentsLimit=${paymentsPagination.limit}&unpaidPage=${nextUPage}&unpaidLimit=${unpaidPagination.limit}`,
                { cache: "no-store" }
              );
        if (ledgerRes.ok) {
          const ledgerJson = await ledgerRes.json();
          if (ledgerJson?.success && ledgerJson.data) {
            if (Array.isArray(ledgerJson.data.payments)) {
              setPayments(ledgerJson.data.payments);
            }
            if (ledgerJson.data.paymentsPagination) {
              setPaymentsPagination(ledgerJson.data.paymentsPagination);
            }
            if (Array.isArray(ledgerJson.data.unpaidBookings)) {
              setUnpaidList(ledgerJson.data.unpaidBookings);
            }
            if (ledgerJson.data.unpaidPagination) {
              setUnpaidPagination(ledgerJson.data.unpaidPagination);
            }
            if (typeof ledgerJson.data.totalOutstandingBalance === "number") {
              setTotalOutstandingBalance(ledgerJson.data.totalOutstandingBalance);
            }
          }
        }
      } catch (refreshErr) {
        console.error("Failed to refresh payment ledger:", refreshErr);
      } finally {
        setIsLoadingPage(false);
        router.refresh();
      }
    },
    [router, paymentsPagination.page, paymentsPagination.limit, unpaidPagination.page, unpaidPagination.limit]
  );

  const pendingBookings = unpaidList.filter((b) => !b.isPaid && b.status !== "cancelled");

  const filteredPayments = payments.filter((p) => {
    const isRefund = p.payment_method === "refund";
    if (filter !== "all") {
      if (filter === "refunded") {
        if (!isRefund && p.status !== "refunded") return false;
      } else if (filter === "captured") {
        if ((p.status !== "captured" && p.status !== "successful") || isRefund) return false;
      } else if (filter === "pending_verification") {
        if (p.status !== "pending_verification") return false;
      } else if (p.status !== filter) {
        return false;
      }
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const ref = (p.transaction_ref || p.gateway_payment_id || ("TXN-" + p.id)).toLowerCase();
      const code = (p.booking?.booking_code || p.booking?.booking_number || "").toLowerCase();
      const car = (p.booking?.car_name || p.booking?.car?.model || p.booking?.car?.name || "").toLowerCase();
      return ref.includes(q) || code.includes(q) || car.includes(q);
    }
    return true;
  });

  const activeCheckoutRef = useRef<{ bookingId: number; completed: boolean } | null>(null);

  const sendAbandonedReminder = useCallback((bookingId: number) => {
    try {
      const payload = JSON.stringify({ bookingId });
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([payload], { type: "application/json" });
        if (navigator.sendBeacon("/api/v1/payments/abandoned-reminder", blob)) {
          return;
        }
      }
      fetch("/api/v1/payments/abandoned-reminder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    } catch {
      // ignore client beacon errors
    }
  }, []);

  useEffect(() => {
    const handlePageHide = () => {
      const active = activeCheckoutRef.current;
      if (active && !active.completed) {
        activeCheckoutRef.current = { ...active, completed: true };
        sendAbandonedReminder(active.bookingId);
      }
    };
    window.addEventListener("pagehide", handlePageHide);
    return () => window.removeEventListener("pagehide", handlePageHide);
  }, [sendAbandonedReminder]);

  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if (typeof window === "undefined") return resolve(false);
      if ((window as any).Razorpay) return resolve(true);
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleOpenCheckout = (b: UnpaidBookingRecord) => {
    setSelectedBooking(b);
    setErrorMsg(null);
    setSuccessMsg(null);
    setPaymentOption(Number(b.totalPaid || 0) > 0 ? "full" : "advance");
  };

  const getCheckoutAmounts = (b: UnpaidBookingRecord | null) => {
    if (!b) return { total: 0, paid: 0, remaining: 0, advance: 0, full: 0 };
    const total = Number(b.total_amount || 0);
    const paid = Number(b.totalPaid || 0);
    const remaining = Math.max(0, Math.round((total - paid + Number.EPSILON) * 100) / 100);
    const advance = Math.max(1, Math.min(remaining, Math.round((total * minAdvancePct) / 100)));
    return { total, paid, remaining, advance, full: remaining };
  };

  const handleProcessPayment = async () => {
    if (!selectedBooking || isProcessing) return;

    setIsProcessing(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const { remaining, advance, paid } = getCheckoutAmounts(selectedBooking);
    const effectiveOption = paid > 0 ? "full" : paymentOption;
    const balanceAmount = effectiveOption === "advance" ? advance : remaining;

    try {
      const orderRes = await fetch("/api/v1/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: selectedBooking.id,
          paymentOption: effectiveOption,
          currency: "INR",
        }),
      });
      const orderJson = await orderRes.json();
      if (!orderRes.ok || !orderJson.success) {
        throw new Error(orderJson.error || "Failed to create Razorpay payment order.");
      }

      const { orderId, amount, currency, keyId, isMock, amountInRupees } = orderJson.data;

      // Local sandbox / simulated gateway fallback when live Razorpay keys are not active
      if (isMock) {
        const payRes = await fetch("/api/v1/customer/payments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookingId: selectedBooking.id,
            paymentMethod: "card_online",
            paymentOption: effectiveOption,
            transactionRef: orderId,
          }),
        });
        const payJson = await payRes.json();
        if (!payRes.ok || !payJson.success) {
          throw new Error(payJson.error || "Payment settlement failed.");
        }
        setSuccessMsg(
          `Payment of ₹${(amountInRupees ?? balanceAmount).toLocaleString("en-IN")} (${
            effectiveOption === "advance" ? `${minAdvancePct}% Minimum Advance` : "Full Payment"
          }) completed successfully!`
        );
        await refreshAuthoritativeLedger();
        setTimeout(() => setSelectedBooking(null), 1800);
        setIsProcessing(false);
        return;
      }

      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        setErrorMsg("Could not load Razorpay gateway. Please check your internet connection.");
        setIsProcessing(false);
        return;
      }

      const options = {
        key: keyId,
        amount: amount,
        currency: currency,
        name: "PrimeRides Luxury Rentals",
        description:
          (effectiveOption === "advance"
            ? `${minAdvancePct}% Minimum Advance - #`
            : "Full Payment - #") +
          (selectedBooking.booking_number || selectedBooking.booking_code || selectedBooking.id),
        order_id: orderId,
        prefill: {
          name: customerName,
          email: customerEmail,
          contact: customerPhone,
        },
        theme: { color: "#c59b27" },
        handler: async function (response: any) {
          if (activeCheckoutRef.current) {
            activeCheckoutRef.current.completed = true;
          }
          try {
            const verifyRes = await fetch("/api/v1/payments/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                bookingId: selectedBooking.id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
                amount: amountInRupees ?? balanceAmount,
              }),
            });
            const verifyJson = await verifyRes.json();
            if (!verifyRes.ok || !verifyJson.success) {
              throw new Error(verifyJson.error || "Payment signature verification failed.");
            }

            setSuccessMsg(verifyJson.message || "Payment verified successfully! Receipt has been issued.");
            trackPaymentCompleted({
              bookingId: selectedBooking.id,
              bookingCode: selectedBooking.booking_code || selectedBooking.booking_number,
              amount: verifyJson.data?.amount ?? balanceAmount,
              currency: "INR",
              transactionRef: verifyJson.data?.transactionRef || response.razorpay_payment_id,
              carName: selectedBooking.car_name ?? selectedBooking.car?.model ?? undefined,
            });

            await refreshAuthoritativeLedger();
            setTimeout(() => setSelectedBooking(null), 1800);
          } catch (err: any) {
            setErrorMsg(err.message || "Payment verification error.");
          } finally {
            setIsProcessing(false);
          }
        },
        modal: {
          ondismiss: function () {
            setIsProcessing(false);
            const active = activeCheckoutRef.current;
            if (active && !active.completed) {
              activeCheckoutRef.current = { ...active, completed: true };
              sendAbandonedReminder(active.bookingId);
            }
          },
        },
      };

      trackPaymentInitiated({
        bookingId: selectedBooking.id,
        amount: balanceAmount,
        currency: currency || "INR",
        orderId,
      });

      activeCheckoutRef.current = { bookingId: selectedBooking.id, completed: false };
      const rzp = new (window as any).Razorpay(options);
      rzp.open();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to initiate checkout.");
      setIsProcessing(false);
    }
  };

  return (
    <div className="pt-1">
      {/* 1. Pending Bookings Cards */}
      {pendingBookings.length > 0 && (
        <div className="mb-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <div className="d-flex align-items-center gap-2">
              <span className="spinner-grow spinner-grow-sm text-warning" style={{ width: "8px", height: "8px" }}></span>
              <h6 className="fw-bold text-dark mb-0">Reservations Awaiting Settlement</h6>
            </div>
            <span className="badge px-2.5 py-1 rounded-pill" style={{ background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a", fontWeight: 700 }}>
              {unpaidPagination.totalCount} Pending • ₹{totalOutstandingBalance.toLocaleString("en-IN")} Due (Page {unpaidPagination.page} of {unpaidPagination.totalPages})
            </span>
          </div>

          <div className="row g-3">
            {pendingBookings.map((b) => {
              const code = b.booking_number || b.booking_code || ("PR-" + b.id);
              const balance = Number(b.total_amount || 0) - Number(b.totalPaid || 0);
              const hasPendingUtr =
                Boolean(b.hasPendingUtrVerification) ||
                Boolean(
                  b.payments?.some(
                    (p) => p.status === "pending_verification" && p.payment_method !== "refund"
                  )
                );
              const pendingUtrRef =
                b.pendingUtrRef ||
                b.payments?.find(
                  (p) => p.status === "pending_verification" && p.payment_method !== "refund"
                )?.transaction_ref ||
                null;

              return (
                <div key={b.id} className="col-12 col-md-6">
                  <div className="card border rounded-4 shadow-2xs h-100" style={{ borderColor: "#e6cf8b", background: "#fcfbf9" }}>
                    <div className="card-body p-4 d-flex flex-column justify-content-between gap-3">
                      <div className="d-flex flex-wrap align-items-start justify-content-between gap-3">
                        <div>
                          <span className="badge font-monospace mb-1.5 px-2.5 py-1 rounded-pill" style={{ background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a", fontWeight: 700 }}>
                            #{code}
                          </span>
                          <h5 className="fw-bold text-dark mb-0">{b.car?.model || b.car_name || "Luxury Vehicle"}</h5>
                          <small className="text-muted">{b.rental_plan?.name || "KM Plan"} • {b.location?.name || "Delhi NCR"}</small>
                          {hasPendingUtr && (
                            <div className="mt-2">
                              <span className="badge rounded-pill px-2.5 py-1" style={{ background: "#fef3c7", color: "#92400e", border: "1px solid #f59e0b", fontWeight: 600 }}>
                                Pending Admin Verification{pendingUtrRef ? ` (${pendingUtrRef})` : ""}
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="text-sm-end">
                          <span className="text-muted d-block" style={{ fontSize: "11px" }}>DUE BALANCE</span>
                          <span className="fs-5 fw-bold text-dark" style={{ fontVariantNumeric: "tabular-nums" }}>₹{balance.toLocaleString("en-IN")}</span>
                        </div>
                      </div>

                      <div className="pt-3 border-top d-flex flex-wrap align-items-center justify-content-between gap-2" style={{ borderColor: "#ebe5d5" }}>
                        <span className="text-muted" style={{ fontSize: "12px" }}>
                          {hasPendingUtr ? "UTR awaiting finance confirmation" : "Instant 100% Secure Checkout"}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenCheckout(b)}
                          className="pr-portal-btn pr-portal-btn-gold"
                        >
                          <i className="fa-solid fa-credit-card"></i>
                          <span>{hasPendingUtr ? "Payment Options" : "Pay Now"}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {unpaidPagination.totalPages > 1 && (
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-3 pt-2 border-top">
              <small className="text-muted">
                Showing page {unpaidPagination.page} of {unpaidPagination.totalPages} ({unpaidPagination.totalCount} total unpaid reservations)
              </small>
              <div className="d-flex align-items-center gap-2">
                <button
                  type="button"
                  className="pr-portal-btn pr-portal-btn-outline"
                  disabled={unpaidPagination.page <= 1 || isLoadingPage}
                  onClick={() => refreshAuthoritativeLedger(paymentsPagination.page, unpaidPagination.page - 1)}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="pr-portal-btn pr-portal-btn-outline"
                  disabled={unpaidPagination.page >= unpaidPagination.totalPages || isLoadingPage}
                  onClick={() => refreshAuthoritativeLedger(paymentsPagination.page, unpaidPagination.page + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Filter Pills & Search */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`pr-portal-btn ${filter === "all" ? "pr-portal-btn-obsidian" : "pr-portal-btn-outline"}`}
          >
            All ({payments.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("captured")}
            className={`pr-portal-btn ${filter === "captured" ? "pr-portal-btn-obsidian" : "pr-portal-btn-outline"}`}
          >
            Captured ({payments.filter((p) => (p.status === "captured" || p.status === "successful") && p.payment_method !== "refund").length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("pending_verification")}
            className={`pr-portal-btn ${filter === "pending_verification" ? "pr-portal-btn-obsidian" : "pr-portal-btn-outline"}`}
          >
            Pending Verification ({payments.filter((p) => p.status === "pending_verification").length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("authorized")}
            className={`pr-portal-btn ${filter === "authorized" ? "pr-portal-btn-obsidian" : "pr-portal-btn-outline"}`}
          >
            Authorized ({payments.filter((p) => p.status === "authorized").length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("refunded")}
            className={`pr-portal-btn ${filter === "refunded" ? "pr-portal-btn-obsidian" : "pr-portal-btn-outline"}`}
          >
            Refunds ({payments.filter((p) => p.status === "refunded" || p.payment_method === "refund").length})
          </button>
        </div>

        <div className="position-relative flex-grow-1" style={{ maxWidth: "300px", minWidth: "220px" }}>
          <i className="fa-solid fa-magnifying-glass position-absolute top-50 start-0 translate-middle-y ms-3 text-muted"></i>
          <input
            type="text"
            placeholder="Search by Txn ID, booking..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="form-control form-control-sm ps-5 bg-white border rounded-pill"
          />
        </div>
      </div>

      {/* 3. Payments History Card List */}
      <div className="card border rounded-4 mb-4 shadow-2xs overflow-hidden" style={{ borderColor: "#e6e2d8" }}>
        <div
          className="card-header py-3 px-4 border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2"
          style={{ background: "#fcfbf9", borderColor: "#ebe5d5" }}
        >
          <div>
            <h5 className="card-title mb-0 fw-bold text-dark">Transaction History &amp; Receipts</h5>
            <small className="text-muted">
              Showing {payments.length} of {paymentsPagination.totalCount} total transactions (Page {paymentsPagination.page} of {paymentsPagination.totalPages})
            </small>
          </div>
        </div>

        <div className="card-body p-3 p-sm-4">
          {filteredPayments.length === 0 ? (
            <div className="text-center py-5 text-muted">
              <div
                className="pr-portal-avatar-circle mx-auto mb-3"
                style={{ width: "52px", height: "52px", background: "#fdf5dd", color: "#8d6910", border: "1px solid #e6cf8b" }}
              >
                <i className="fa-solid fa-receipt fs-5"></i>
              </div>
              <p className="mb-0 fw-semibold text-dark">No transaction records found matching your filters.</p>
            </div>
          ) : (
            <div className="d-flex flex-column gap-3">
              {filteredPayments.map((p) => {
                const ref = p.transaction_ref || p.gateway_payment_id || ("TXN-" + p.id);
                const code = p.booking?.booking_code || p.booking?.booking_number || ("PR-" + p.booking_id);
                const isRefund = p.payment_method === "refund" || p.status === "refunded";
                const refundBadgeLabel =
                  p.status === "refunded"
                    ? "REFUNDED"
                    : p.status === "pending"
                      ? "REFUND PENDING"
                      : p.status === "failed"
                        ? "REFUND FAILED"
                        : "REFUND";

                const statusBadgeStyle =
                  isRefund && p.status === "refunded"
                    ? { background: "#fdf5dd", color: "#78550d", border: "1px solid #e6cf8b", fontWeight: 700 }
                    : isRefund && p.status === "pending"
                      ? { background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a", fontWeight: 700 }
                      : p.status === "captured" || p.status === "successful"
                        ? { background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", fontWeight: 700 }
                        : p.status === "pending_verification" || p.status === "pending"
                          ? { background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a", fontWeight: 700 }
                          : p.status === "authorized"
                            ? { background: "#eff6ff", color: "#1e40af", border: "1px solid #bfdbfe", fontWeight: 700 }
                            : { background: "#fef2f2", color: "#991b1b", border: "1px solid #fecaca", fontWeight: 700 };

                return (
                  <div
                    key={p.id}
                    className="p-3 p-sm-4 rounded-3 border bg-white d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3"
                    style={{ borderColor: "#ebe5d5" }}
                  >
                    <div className="min-w-0">
                      <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                        <span className="font-monospace fw-bold text-dark" style={{ fontSize: "13px" }}>
                          {ref}
                        </span>
                        <span className="badge rounded-pill px-2.5 py-1" style={statusBadgeStyle}>
                          {isRefund ? refundBadgeLabel : p.status.replace(/_/g, " ").toUpperCase()}
                        </span>
                      </div>
                      <div className="fw-semibold text-dark" style={{ fontSize: "14px" }}>
                        {p.booking?.car_name || p.booking?.car?.model || "Vehicle Rental"}{" "}
                        <span className="font-monospace text-muted fw-medium" style={{ fontSize: "12.5px" }}>
                          &middot; #{code}
                        </span>
                      </div>
                      <div className="d-flex flex-wrap align-items-center gap-2 text-muted mt-1" style={{ fontSize: "12px" }}>
                        <span>
                          {new Date(p.created_at).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        <span>&middot;</span>
                        <span className="text-uppercase fw-semibold">
                          {isRefund ? "Refund Disbursement" : `${p.gateway} • ${p.payment_method || "Online"}`}
                        </span>
                      </div>
                    </div>

                    <div className="d-flex align-items-center justify-content-between justify-content-md-end gap-3 flex-shrink-0 pt-2 pt-md-0 border-top border-md-top-0">
                      <div className="text-md-end">
                        {isRefund ? (
                          <div>
                            <span className="fw-bold fs-6" style={{ color: "#78550d", fontVariantNumeric: "tabular-nums" }}>
                              -₹{Number(p.amount || 0).toLocaleString("en-IN")}
                            </span>
                            <small className="d-block fw-semibold" style={{ fontSize: "10px", color: "#8d6910" }}>
                              {p.status === "refunded" ? "CREDITED" : p.status.toUpperCase()}
                            </small>
                          </div>
                        ) : (
                          <span className="fw-bold fs-6 text-dark" style={{ fontVariantNumeric: "tabular-nums" }}>
                            ₹{Number(p.amount || 0).toLocaleString("en-IN")}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {paymentsPagination.totalPages > 1 && (
          <div className="card-footer py-3 px-4 bg-transparent border-top d-flex flex-wrap align-items-center justify-content-between gap-2">
            <small className="text-muted">
              Page {paymentsPagination.page} of {paymentsPagination.totalPages} &bull; {paymentsPagination.totalCount} total ledger records
            </small>
            <div className="d-flex align-items-center gap-2">
              <button
                type="button"
                className="pr-portal-btn pr-portal-btn-outline"
                disabled={paymentsPagination.page <= 1 || isLoadingPage}
                onClick={() => refreshAuthoritativeLedger(paymentsPagination.page - 1, unpaidPagination.page)}
              >
                Previous
              </button>
              <button
                type="button"
                className="pr-portal-btn pr-portal-btn-outline"
                disabled={paymentsPagination.page >= paymentsPagination.totalPages || isLoadingPage}
                onClick={() => refreshAuthoritativeLedger(paymentsPagination.page + 1, unpaidPagination.page)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. Checkout Modal (Strictly 2 Options: Minimum Advance % vs Full 100% Payment) */}
      {selectedBooking && (() => {
        const amounts = getCheckoutAmounts(selectedBooking);
        const alreadyPartialPaid = amounts.paid > 0;
        const selectedPayable =
          alreadyPartialPaid || paymentOption === "full" ? amounts.full : amounts.advance;
        const remainingAfterAdvance = Math.max(0, amounts.full - amounts.advance);

        return (
          <>
            <div className="modal show d-block" role="dialog" aria-modal="true" aria-labelledby="pr-checkout-modal-title" tabIndex={-1} style={{ zIndex: 1055 }}>
              <div className="modal-dialog modal-dialog-centered" ref={checkoutModalRef}>
                <div className="modal-content rounded-4 border-0 shadow-lg">
                  <div className="modal-header py-3 px-4 border-bottom">
                    <h5 id="pr-checkout-modal-title" className="modal-title fw-bold text-dark">Complete Booking Payment</h5>
                    <button
                      type="button"
                      className="btn-close"
                      aria-label="Close"
                      onClick={() => setSelectedBooking(null)}
                      disabled={isProcessing}
                    />
                  </div>

                  <div className="modal-body p-4">
                    <div className="p-3 rounded-3 bg-light border mb-3 d-flex align-items-center justify-content-between gap-3">
                      <div>
                        <small className="text-muted d-block">VEHICLE &amp; RESERVATION</small>
                        <span className="fw-bold text-dark">
                          {selectedBooking.car?.model || selectedBooking.car_name || "Self-Drive Luxury Car"}
                        </span>
                        <small className="d-block text-muted font-monospace">
                          #{selectedBooking.booking_number || selectedBooking.booking_code || selectedBooking.id}
                        </small>
                      </div>
                      <div className="text-end shrink-0">
                        <small className="text-muted d-block">
                          {alreadyPartialPaid ? "REMAINING BALANCE" : "TOTAL BOOKING"}
                        </small>
                        <span className="fs-5 fw-bold text-dark tabular-nums">
                          ₹{amounts.remaining.toLocaleString("en-IN")}
                        </span>
                      </div>
                    </div>

                    {errorMsg && <div className="alert alert-danger py-2 px-3 mb-3 text-sm">{errorMsg}</div>}
                    {successMsg && <div className="alert alert-success py-2 px-3 mb-3 text-sm">{successMsg}</div>}

                    <div className="mb-2">
                      <label className="form-label fw-bold text-dark text-sm mb-2">
                        Choose Payment Option
                      </label>
                      <div className="d-flex flex-column gap-2.5">
                        {!alreadyPartialPaid && (
                          <label
                            className={`p-3 rounded-3 border d-flex align-items-center justify-content-between cursor-pointer transition-all ${
                              paymentOption === "advance"
                                ? "border-[#c59b27] bg-[#fffdf6] shadow-2xs"
                                : "bg-white border-slate-200"
                            }`}
                          >
                            <div className="d-flex align-items-start gap-2.5 min-w-0">
                              <input
                                type="radio"
                                name="paymentTierOption"
                                checked={paymentOption === "advance"}
                                onChange={() => setPaymentOption("advance")}
                                className="form-check-input mt-1"
                              />
                              <div>
                                <span className="fw-bold text-dark d-block">
                                  {(paymentCfg.advanceLabel || "Minimum {pct}% Advance").includes("{pct}")
                                    ? (paymentCfg.advanceLabel || "Minimum {pct}% Advance").replace(
                                        /\{pct\}/g,
                                        String(minAdvancePct)
                                      )
                                    : `${paymentCfg.advanceLabel} (${minAdvancePct}%)`}
                                </span>
                                <small className="text-muted d-block">
                                  {paymentCfg.advanceSubtext ||
                                    "Pay the minimum booking advance now to initiate verification (final confirmation follows pending balance clearance)."}
                                </small>
                                <small className="text-amber-800 fw-semibold d-block mt-0.5">
                                  Remaining ₹{remainingAfterAdvance.toLocaleString("en-IN")} payable at pickup
                                </small>
                              </div>
                            </div>
                            <span className="fw-black text-[#936e16] fs-6 ms-2 shrink-0 tabular-nums">
                              ₹{amounts.advance.toLocaleString("en-IN")}
                            </span>
                          </label>
                        )}

                        <label
                          className={`p-3 rounded-3 border d-flex align-items-center justify-content-between cursor-pointer transition-all ${
                            alreadyPartialPaid || paymentOption === "full"
                              ? "border-[#c59b27] bg-[#fffdf6] shadow-2xs"
                              : "bg-white border-slate-200"
                          }`}
                        >
                          <div className="d-flex align-items-start gap-2.5 min-w-0">
                            <input
                              type="radio"
                              name="paymentTierOption"
                              checked={alreadyPartialPaid || paymentOption === "full"}
                              onChange={() => setPaymentOption("full")}
                              className="form-check-input mt-1"
                            />
                            <div>
                              <span className="fw-bold text-dark d-block">
                                {alreadyPartialPaid
                                  ? "Pay Remaining Balance (100%)"
                                  : paymentCfg.fullLabel || "Full Booking Payment (100%)"}
                              </span>
                              <small className="text-muted d-block">
                                {paymentCfg.fullSubtext ||
                                  "Settle 100% of total payable now with zero pending balance at pickup"}
                              </small>
                            </div>
                          </div>
                          <span className="fw-black text-[#090e1a] fs-6 ms-2 shrink-0 tabular-nums">
                            ₹{amounts.full.toLocaleString("en-IN")}
                          </span>
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="modal-footer py-3 px-4 border-top d-flex justify-content-between align-items-center">
                    <button
                      type="button"
                      className="pr-portal-btn pr-portal-btn-outline"
                      onClick={() => setSelectedBooking(null)}
                      disabled={isProcessing}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="pr-portal-btn pr-portal-btn-gold"
                      onClick={handleProcessPayment}
                      disabled={isProcessing}
                    >
                      {isProcessing
                        ? "Processing..."
                        : `Pay ₹${selectedPayable.toLocaleString("en-IN")} Now`}
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-backdrop fade show" style={{ zIndex: 1050 }}></div>
          </>
        );
      })()}
    </div>
  );
}
