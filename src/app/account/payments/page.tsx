import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentCustomer } from "@/server/auth/customer";
import { getCustomerPayments, getCustomerPortalStats, getCustomerUnpaidBookings } from "@/server/booking";
import PaymentsLedgerClient from "@/components/account/PaymentsLedgerClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export default async function CustomerPaymentsPage() {
  const customer = await getCurrentCustomer();
  if (!customer) {
    redirect("/account/login?callbackUrl=/account/payments");
  }

  const [rawPayments, stats, rawUnpaidBookings] = await Promise.all([
    getCustomerPayments(customer.id),
    getCustomerPortalStats(customer.id),
    getCustomerUnpaidBookings(customer.id),
  ]);

  const payments = JSON.parse(JSON.stringify(rawPayments));
  const unpaidBookings = JSON.parse(JSON.stringify(rawUnpaidBookings));

  const totalCaptured = payments
    .filter((p: any) => (p.status === "captured" || p.status === "successful") && p.payment_method !== "refund")
    .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);

  const refundPayments = payments.filter(
    (p: any) => p.status === "refunded" || p.payment_method === "refund"
  );
  const totalRefunded = refundPayments.reduce(
    (sum: number, p: any) => sum + Number(p.amount || 0),
    0
  );

  const netSettled = Math.max(0, totalCaptured - totalRefunded);

  const totalAuthorized = payments
    .filter((p: any) => p.status === "authorized")
    .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);

  const pendingUnpaidTotal = unpaidBookings
    .reduce((sum: number, b: any) => sum + (Number(b.total_amount || 0) - Number(b.totalPaid || 0)), 0);

  return (
    <div className="py-2">
      {/* Page Header */}
      <div className="app-page-head d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 mb-4">
        <div>
          <span className="badge bg-primary-subtle text-primary border border-primary-subtle px-2.5 py-1 rounded-pill mb-2 fw-semibold" style={{ fontSize: "11px" }}>
            BILLING &amp; ACCOUNTS
          </span>
          <h4 className="fw-bold text-dark mb-1">
            Payments &amp; Ledger
          </h4>
          <p className="text-muted mb-0" style={{ fontSize: "13px" }}>
            View completed transactions, refund disbursements, security deposit authorizations, and Razorpay receipts.
          </p>
        </div>

        <div className="d-flex align-items-center gap-2">
          <Link href="/cars" className="btn btn-primary btn-sm px-3 d-flex align-items-center gap-1.5 fw-bold">
            <i className="fa-solid fa-plus"></i>
            <span>New Booking</span>
          </Link>
        </div>
      </div>

      {/* 4 Metric Cards */}
      <div className="row g-4 mb-4">
        {/* Net Settled */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border h-100 shadow-sm">
            <div className="card-header pb-0 border-0 bg-transparent pt-3 px-4 d-flex align-items-center justify-content-between">
              <div
                className="avatar rounded-circle d-flex align-items-center justify-content-center"
                style={{ width: "44px", height: "44px", background: "#dcfce7", color: "#15803d" }}
              >
                <i className="fa-solid fa-wallet fs-5"></i>
              </div>
              <span className="badge rounded-pill px-2.5 py-1.5" style={{ background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", fontWeight: 700 }}>
                Net Paid
              </span>
            </div>
            <div className="card-body pt-3 px-4 pb-4">
              <p className="text-muted mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>Net Settled</p>
              <h2 className="mb-0 fw-bold text-dark">₹{netSettled.toLocaleString("en-IN")}</h2>
              <small className="text-muted d-block mt-1">
                {totalRefunded > 0 ? `Gross ₹${totalCaptured.toLocaleString("en-IN")} (after refunds)` : "Settled rental charges & fees"}
              </small>
            </div>
          </div>
        </div>

        {/* Refunds & Credits */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border h-100 shadow-sm">
            <div className="card-header pb-0 border-0 bg-transparent pt-3 px-4 d-flex align-items-center justify-content-between">
              <div
                className="avatar rounded-circle d-flex align-items-center justify-content-center"
                style={{ width: "44px", height: "44px", background: "#f3e8ff", color: "#7e22ce" }}
              >
                <i className="fa-solid fa-rotate-left fs-5"></i>
              </div>
              <span className="badge rounded-pill px-2.5 py-1.5" style={{ background: "#faf5ff", color: "#6b21a8", border: "1px solid #e9d5ff", fontWeight: 700 }}>
                Refunds
              </span>
            </div>
            <div className="card-body pt-3 px-4 pb-4">
              <p className="text-muted mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>Refunds Credited</p>
              <h2 className="mb-0 fw-bold text-purple-700">₹{totalRefunded.toLocaleString("en-IN")}</h2>
              <small className="text-muted d-block mt-1">
                {refundPayments.length} refund transactions returned
              </small>
            </div>
          </div>
        </div>

        {/* Security Deposits */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border h-100 shadow-sm">
            <div className="card-header pb-0 border-0 bg-transparent pt-3 px-4 d-flex align-items-center justify-content-between">
              <div
                className="avatar rounded-circle d-flex align-items-center justify-content-center"
                style={{ width: "44px", height: "44px", background: "#e0f2fe", color: "#0369a1" }}
              >
                <i className="fa-solid fa-shield-halved fs-5"></i>
              </div>
              <span className="badge rounded-pill px-2.5 py-1.5" style={{ background: "#f0fdfa", color: "#0f766e", border: "1px solid #99f6e4", fontWeight: 700 }}>
                Deposit Hold
              </span>
            </div>
            <div className="card-body pt-3 px-4 pb-4">
              <p className="text-muted mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>Security Deposits</p>
              <h2 className="mb-0 fw-bold text-dark">₹{totalAuthorized.toLocaleString("en-IN")}</h2>
              <small className="text-muted d-block mt-1">Authorized holds (refunded post-trip)</small>
            </div>
          </div>
        </div>

        {/* Pending Payments */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border h-100 shadow-sm">
            <div className="card-header pb-0 border-0 bg-transparent pt-3 px-4 d-flex align-items-center justify-content-between">
              <div
                className="avatar rounded-circle d-flex align-items-center justify-content-center"
                style={{ width: "44px", height: "44px", background: "#fef9c3", color: "#a16207" }}
              >
                <i className="fa-solid fa-clock fs-5"></i>
              </div>
              <span className="badge rounded-pill px-2.5 py-1.5" style={{ background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a", fontWeight: 700 }}>
                Pending
              </span>
            </div>
            <div className="card-body pt-3 px-4 pb-4">
              <p className="text-muted mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>Pending Payments</p>
              <h2 className="mb-0 fw-bold text-dark">₹{pendingUnpaidTotal.toLocaleString("en-IN")}</h2>
              <small className="text-muted d-block mt-1">{unpaidBookings.length} bookings awaiting settlement</small>
            </div>
          </div>
        </div>
      </div>

      <PaymentsLedgerClient
        initialPayments={payments}
        initialUnpaidBookings={unpaidBookings}
        customerEmail={customer.email || undefined}
        customerPhone={customer.phone}
        customerName={customer.fullName}
      />
    </div>
  );
}
