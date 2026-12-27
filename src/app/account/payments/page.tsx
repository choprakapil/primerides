import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentCustomer } from "@/server/auth/customer";
import { prisma } from "@/server/db/client";
import { getCustomerPaymentsPaginated, getCustomerUnpaidBookingsPaginated } from "@/server/booking";
import { getDeduplicatedRefundDataset, roundCurrency } from "@/server/payments/accounting";
import { getPoliciesConfigAsync, getSiteSettingsAsync } from "@/server/settings";
import PaymentsLedgerClient from "@/components/account/PaymentsLedgerClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export default async function CustomerPaymentsPage() {
  const customer = await getCurrentCustomer();
  if (!customer) {
    redirect("/account/login?callbackUrl=/account/payments");
  }

  const [paymentsRes, unpaidRes, policies, siteSettings, allCustomerPayments] = await Promise.all([
    getCustomerPaymentsPaginated(customer.id, 1, 15),
    getCustomerUnpaidBookingsPaginated(customer.id, 1, 10),
    getPoliciesConfigAsync(),
    getSiteSettingsAsync(),
    prisma.payment.findMany({
      where: { booking: { customer_id: customer.id, deleted_at: null } },
      select: {
        id: true,
        booking_id: true,
        amount: true,
        status: true,
        payment_method: true,
        transaction_ref: true,
        gateway: true,
        metadata: true,
      },
    }),
  ]);

  const payments = JSON.parse(JSON.stringify(paymentsRes.payments));
  const unpaidBookings = JSON.parse(JSON.stringify(unpaidRes.unpaidBookings));

  const totalCaptured = roundCurrency(
    allCustomerPayments
      .filter((p) => (p.status === "captured" || p.status === "successful") && p.payment_method !== "refund")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0)
  );

  const refundDataset = getDeduplicatedRefundDataset(allCustomerPayments);
  const refundPayments = refundDataset.completedRefundsList;
  const totalRefunded = roundCurrency(
    refundPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
  );

  const netSettled = Math.max(0, roundCurrency(totalCaptured - totalRefunded));

  const totalAuthorized = roundCurrency(
    allCustomerPayments
      .filter((p) => p.status === "authorized" && p.payment_method !== "refund")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0)
  );

  const pendingUnpaidTotal = Number(unpaidRes.totalOutstandingBalance || 0);
  const siteUpiId = (siteSettings as any)?.upiId || (siteSettings as any)?.manualUpiId || null;
  const siteUpiQr = (siteSettings as any)?.upiQrImageUrl || (siteSettings as any)?.qrImageUrl || null;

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
                {refundPayments.length} refund transactions returned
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
              <small className="text-muted d-block mt-1">{unpaidRes.unpaidCount} bookings awaiting settlement</small>
            </div>
          </div>
        </div>
      </div>

      <Suspense fallback={<div className="p-4 text-muted">Loading payment ledger...</div>}>
        <PaymentsLedgerClient
          initialPayments={payments}
          initialUnpaidBookings={unpaidBookings}
          initialPaymentsPagination={paymentsRes.pagination}
          initialUnpaidPagination={unpaidRes.pagination}
          initialTotalOutstandingBalance={unpaidRes.totalOutstandingBalance}
          manualUpiConfig={
            siteUpiId || siteUpiQr
              ? { upiId: siteUpiId, qrImageUrl: siteUpiQr, accountName: siteSettings.legalCorporateName || siteSettings.brandName }
              : null
          }
          bookingPaymentConfig={policies.bookingPayment}
          customerEmail={customer.email || undefined}
          customerPhone={customer.phone}
          customerName={customer.fullName}
        />
      </Suspense>
    </div>
  );
}
