import React from "react";
import { redirect } from "next/navigation";
import { getCurrentCustomer } from "@/server/auth/customer";
import { prisma } from "@/server/db/client";
import {
  getCustomerPaymentsPaginated,
  getCustomerPortalStats,
  getCustomerUnpaidBookingsPaginated,
} from "@/server/booking";
import { computeBookingPaymentSummary } from "@/server/payments/accounting";
import PaymentsLedgerClient from "@/components/account/PaymentsLedgerClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function parsePage(val: string | string[] | undefined, fallback = 1): number {
  const s = Array.isArray(val) ? val[0] : val;
  if (!s || !/^\d+$/.test(s)) return fallback;
  return Math.max(1, parseInt(s, 10));
}

export default async function CustomerPaymentsPage(props?: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const customer = await getCurrentCustomer();
  if (!customer) {
    redirect("/account/login?callbackUrl=/account/payments");
  }

  const sp = props?.searchParams ? await props.searchParams : {};
  const paymentsPage = parsePage(sp.paymentsPage);
  const unpaidPage = parsePage(sp.unpaidPage);

  const [paginatedPayments, allPaymentsForTotals, stats, paginatedUnpaid] = await Promise.all([
    getCustomerPaymentsPaginated(customer.id, paymentsPage, 20),
    prisma.payment.findMany({
      where: {
        booking: {
          customer_id: customer.id,
          deleted_at: null,
        },
      },
      select: {
        id: true,
        amount: true,
        status: true,
        payment_method: true,
        gateway: true,
        metadata: true,
        transaction_ref: true,
        created_at: true,
      },
    }),
    getCustomerPortalStats(customer.id),
    getCustomerUnpaidBookingsPaginated(customer.id, unpaidPage, 10),
  ]);

  const payments = JSON.parse(JSON.stringify(paginatedPayments.payments));
  const unpaidBookings = JSON.parse(JSON.stringify(paginatedUnpaid.unpaidBookings));
  const summary = computeBookingPaymentSummary(allPaymentsForTotals, 0);

  const totalCaptured = summary.grossCaptured;
  const totalRefunded = summary.completedRefunds;
  const netSettled = summary.netPaid;
  const totalAuthorized = summary.authorizedHolds;
  const completedRefundCount = summary.completedRefundCount;

  const pendingUnpaidTotal = paginatedUnpaid.totalOutstandingBalance;
  const unpaidBookingCount = paginatedUnpaid.unpaidCount;

  return (
    <div className="pt-2 pt-md-3 pb-3">
      {/* Page Header */}
      <div className="app-page-head d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 mb-4">
        <div>
          <h1
            className="app-page-title mb-1.5"
            style={{ fontSize: "clamp(1.35rem, 2.2vw, 1.65rem)" }}
          >
            Payments &amp; Ledger
          </h1>
          <p className="text-muted mb-0" style={{ fontSize: "13.5px" }}>
            View completed transactions, refund disbursements, security deposit authorizations, and Razorpay receipts.
          </p>
        </div>
      </div>

      {/* 4 Metric Cards */}
      <div className="row g-3 mb-4">
        {/* Net Settled */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border rounded-4 h-100 shadow-2xs" style={{ borderColor: "#e6e2d8" }}>
            <div className="card-header pb-0 border-0 bg-transparent pt-3 px-4 d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div
                className="pr-portal-avatar-circle"
                style={{ width: "44px", height: "44px", minWidth: "44px", background: "#dcfce7", color: "#15803d" }}
              >
                <i className="fa-solid fa-wallet fs-5"></i>
              </div>
              <span className="badge rounded-pill px-2.5 py-1.5" style={{ background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", fontWeight: 700 }}>
                Net Paid
              </span>
            </div>
            <div className="card-body pt-3 px-4 pb-4">
              <p className="text-muted mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>Net Settled</p>
              <h2 className="mb-0 fw-bold text-dark" style={{ fontVariantNumeric: "tabular-nums" }}>₹{netSettled.toLocaleString("en-IN")}</h2>
              <small className="text-muted d-block mt-1">
                {totalRefunded > 0 ? `Gross ₹${totalCaptured.toLocaleString("en-IN")} (after refunds)` : "Settled rental charges & fees"}
              </small>
            </div>
          </div>
        </div>

        {/* Refunds & Credits */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border rounded-4 h-100 shadow-2xs" style={{ borderColor: "#e6e2d8" }}>
            <div className="card-header pb-0 border-0 bg-transparent pt-3 px-4 d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div
                className="pr-portal-avatar-circle"
                style={{ width: "44px", height: "44px", minWidth: "44px", background: "#fdf5dd", color: "#8d6910" }}
              >
                <i className="fa-solid fa-rotate-left fs-5"></i>
              </div>
              <span className="badge rounded-pill px-2.5 py-1.5" style={{ background: "#fdf5dd", color: "#78550d", border: "1px solid #e6cf8b", fontWeight: 700 }}>
                Refunds
              </span>
            </div>
            <div className="card-body pt-3 px-4 pb-4">
              <p className="text-muted mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>Refunds Credited</p>
              <h2 className="mb-0 fw-bold" style={{ color: "#78550d", fontVariantNumeric: "tabular-nums" }}>₹{totalRefunded.toLocaleString("en-IN")}</h2>
              <small className="text-muted d-block mt-1">
                {completedRefundCount} refund transactions returned
              </small>
            </div>
          </div>
        </div>

        {/* Security Deposits */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border rounded-4 h-100 shadow-2xs" style={{ borderColor: "#e6e2d8" }}>
            <div className="card-header pb-0 border-0 bg-transparent pt-3 px-4 d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div
                className="pr-portal-avatar-circle"
                style={{ width: "44px", height: "44px", minWidth: "44px", background: "#e0f2fe", color: "#0369a1" }}
              >
                <i className="fa-solid fa-shield-halved fs-5"></i>
              </div>
              <span className="badge rounded-pill px-2.5 py-1.5" style={{ background: "#f0fdfa", color: "#0f766e", border: "1px solid #99f6e4", fontWeight: 700 }}>
                Deposit Hold
              </span>
            </div>
            <div className="card-body pt-3 px-4 pb-4">
              <p className="text-muted mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>Security Deposits</p>
              <h2 className="mb-0 fw-bold text-dark" style={{ fontVariantNumeric: "tabular-nums" }}>₹{totalAuthorized.toLocaleString("en-IN")}</h2>
              <small className="text-muted d-block mt-1">Authorized holds (refunded post-trip)</small>
            </div>
          </div>
        </div>

        {/* Pending Payments */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border rounded-4 h-100 shadow-2xs" style={{ borderColor: "#e6e2d8" }}>
            <div className="card-header pb-0 border-0 bg-transparent pt-3 px-4 d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div
                className="pr-portal-avatar-circle"
                style={{ width: "44px", height: "44px", minWidth: "44px", background: "#fef9c3", color: "#a16207" }}
              >
                <i className="fa-solid fa-clock fs-5"></i>
              </div>
              <span className="badge rounded-pill px-2.5 py-1.5" style={{ background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a", fontWeight: 700 }}>
                Pending
              </span>
            </div>
            <div className="card-body pt-3 px-4 pb-4">
              <p className="text-muted mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>Pending Payments</p>
              <h2 className="mb-0 fw-bold text-dark" style={{ fontVariantNumeric: "tabular-nums" }}>₹{pendingUnpaidTotal.toLocaleString("en-IN")}</h2>
              <small className="text-muted d-block mt-1">{unpaidBookingCount} bookings awaiting settlement</small>
            </div>
          </div>
        </div>
      </div>

      <PaymentsLedgerClient
        initialPayments={payments}
        initialPaymentsPagination={paginatedPayments.pagination}
        initialUnpaidBookings={unpaidBookings}
        initialUnpaidPagination={paginatedUnpaid.pagination}
        customerEmail={customer.email || undefined}
        customerPhone={customer.phone}
        customerName={customer.fullName}
      />
    </div>
  );
}
