import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";

const {
  mockGetCurrentCustomer,
  mockGetCurrentAdmin,
  mockHasAdminPermission,
  mockHasVerifiedDrivingLicense,
  mockPaymentRateLimiter,
  mockNotifyBookingConfirmed,
  mockNotifyBookingCancelled,
  mockPaymentsFetch,
  mockPaymentsRefund,
  mockOrdersCreate,
  mockPrisma,
} = vi.hoisted(() => ({
  mockGetCurrentCustomer: vi.fn(),
  mockGetCurrentAdmin: vi.fn(),
  mockHasAdminPermission: vi.fn().mockReturnValue(true),
  mockHasVerifiedDrivingLicense: vi.fn().mockResolvedValue(true),
  mockPaymentRateLimiter: vi.fn().mockResolvedValue(null),
  mockNotifyBookingConfirmed: vi.fn().mockResolvedValue(undefined),
  mockNotifyBookingCancelled: vi.fn().mockResolvedValue(undefined),
  mockPaymentsFetch: vi.fn(),
  mockPaymentsRefund: vi.fn(),
  mockOrdersCreate: vi.fn(),
  mockPrisma: {
    booking: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn().mockResolvedValue(0),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    identityDocument: {
      findFirst: vi.fn().mockResolvedValue(null),
    },
    payment: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
    },
    trip: { upsert: vi.fn() },
    cancellation: { upsert: vi.fn() },
    bookingStatusHistory: { create: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
  }),
}));

vi.mock("razorpay", () => ({
  default: class MockRazorpay {
    payments = {
      fetch: mockPaymentsFetch,
      refund: mockPaymentsRefund,
    };
    orders = {
      create: mockOrdersCreate,
    };
  },
}));

vi.mock("@/server/kyc", () => ({
  hasVerifiedDrivingLicense: mockHasVerifiedDrivingLicense,
}));

vi.mock("@/lib/rateLimit", () => ({
  paymentRateLimiter: mockPaymentRateLimiter,
}));

vi.mock("@/server/auth/customer", () => ({
  getCurrentCustomer: mockGetCurrentCustomer,
}));

vi.mock("@/server/auth/rbac", () => ({
  getCurrentAdmin: mockGetCurrentAdmin,
  hasAdminPermission: mockHasAdminPermission,
  ADMIN_PERMISSIONS: {
    BOOKINGS_VIEW: "bookings.view",
    BOOKINGS_MANAGE: "bookings.manage",
    PAYMENTS_VIEW: "payments.view",
    PAYMENTS_MANAGE: "payments.manage",
  },
}));

vi.mock("@/server/notifications", () => ({
  notifyBookingConfirmed: mockNotifyBookingConfirmed,
  notifyBookingCancelled: mockNotifyBookingCancelled,
  notifyNewBookingReceived: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/server/db/client", () => ({
  prisma: mockPrisma,
}));

import {
  computeBookingPaymentSummary,
  allocateRefundAcrossCapturedPayments,
} from "@/server/payments/accounting";
import { mapRazorpayRefundStatus, createRazorpayRefund } from "@/server/payments/razorpay";
import { GET as adminPaymentsGet } from "@/app/api/v1/admin/payments/route";
import { POST as adminManualPaymentPost } from "@/app/api/v1/admin/payments/manual/route";
import { PATCH as adminBookingStatusPatch } from "@/app/api/v1/admin/bookings/[id]/status/route";
import { POST as adminRefundPost } from "@/app/api/v1/admin/bookings/[id]/refund/route";
import { POST as webhookPost } from "@/app/api/v1/payments/webhook/route";
import { POST as createOrderPost } from "@/app/api/v1/payments/create-order/route";
import { POST as verifyPaymentPost } from "@/app/api/v1/payments/verify/route";
import { GET as customerPaymentsGet } from "@/app/api/v1/customer/payments/route";
import { cancelBookingForCustomer, getCustomerOutstandingSummary } from "@/server/booking";
import AccountsManager from "@/components/admin/AccountsManager";

describe("Step 2D — Admin UI & Verification Safety", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentAdmin.mockResolvedValue({
      id: 99,
      username: "finance_ops",
      role: "Finance Manager",
      permissions: ["payments.view", "payments.manage"],
    });
    mockHasAdminPermission.mockImplementation((admin: any, perm: string | string[]) => {
      const perms = admin?.permissions || [];
      return Array.isArray(perm) ? perm.some((p) => perms.includes(p)) : perms.includes(perm);
    });
  });

  it("renders AccountsManager approval controls when authorized and hides write actions when unauthorized", () => {
    const samplePayments: any[] = [
      {
        id: 11,
        booking_id: 501,
        transaction_ref: "UTR9988776655",
        gateway: "manual_upi",
        amount: 4500,
        currency: "INR",
        status: "pending_verification",
        payment_method: "upi",
        created_at: new Date().toISOString(),
        booking: {
          id: 501,
          booking_code: "PR/2627/000501",
          full_name: "Aarav Mehta",
          phone: "+919900011222",
          status: "pending",
          total_amount: 4500,
          base_amount: 4000,
          tax_amount: 500,
          security_deposit: 0,
        },
      },
    ];
    const sampleBookings: any[] = [
      {
        id: 501,
        booking_code: "PR/2627/000501",
        full_name: "Aarav Mehta",
        phone: "+919900011222",
        total_amount: 4500,
        status: "pending",
        created_at: new Date().toISOString(),
        payments: samplePayments,
      },
    ];

    const authorizedHtml = renderToStaticMarkup(
      React.createElement(AccountsManager, {
        initialPayments: samplePayments,
        initialBookings: sampleBookings,
        canManagePayments: true,
        currentAdmin: { username: "finance_ops", role: "Finance Manager" },
      })
    );
    expect(authorizedHtml).toContain("Pending UTR Verification Queue");
    expect(authorizedHtml).toContain("Approve");
    expect(authorizedHtml).toContain("Reject");
    expect(authorizedHtml).toContain("Record Settlement");

    const readOnlyHtml = renderToStaticMarkup(
      React.createElement(AccountsManager, {
        initialPayments: samplePayments,
        initialBookings: sampleBookings,
        canManagePayments: false,
        currentAdmin: { username: "auditor_view", role: "Auditor" },
      })
    );
    expect(readOnlyHtml).not.toContain("Record Settlement");
    expect(readOnlyHtml).not.toContain(">Approve<");
    expect(readOnlyHtml).not.toContain(">Reject<");
    expect(readOnlyHtml).not.toContain("Verify &amp; Approve");
  });

  it("verifies AccountsManager uses admin verification and manual settlement APIs cleanly with duplicate-submit guard", () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "src/components/admin/AccountsManager.tsx"),
      "utf-8"
    );

    expect(source).toContain("/api/v1/admin/payments/${verifyingPayment.id}/verify");
    expect(source).toContain('fetch("/api/v1/admin/payments/manual"');
    expect(source).toContain('fetch("/api/v1/admin/payments"');
    expect(source).not.toContain("/api/v1/customer/payments");
    expect(source).toContain("if (!verifyingPayment || isVerifyingPayment || !hasManagePermission) return;");
    expect(source).toContain("if (!res.ok || !json.success)");
    expect(source).toContain("await refreshAuthoritativeLedger();");
  });

  it("enforces RBAC 403 on GET /api/v1/admin/payments and POST /api/v1/admin/payments/manual", async () => {
    mockGetCurrentAdmin.mockResolvedValue({
      id: 7,
      username: "fleet_only",
      permissions: ["fleet.view"],
    });

    const getRes = await adminPaymentsGet(
      new NextRequest("http://localhost:3000/api/v1/admin/payments")
    );
    expect(getRes.status).toBe(403);

    const postRes = await adminManualPaymentPost(
      new NextRequest("http://localhost:3000/api/v1/admin/payments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: "PR/2627/000010",
          amount: 1000,
          paymentMethod: "cash",
          transactionRef: "CASH-SLIP-01",
        }),
      })
    );
    expect(postRes.status).toBe(403);
    expect(mockPrisma.payment.create).not.toHaveBeenCalled();
  });

  it("records offline settlement safely via POST /api/v1/admin/payments/manual and confirms pending booking", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue({
      id: 501,
      deleted_at: null,
    });

    const txPaymentCreate = vi.fn().mockResolvedValue({
      id: 88,
      booking_id: 501,
      amount: 3000,
      status: "captured",
      payment_method: "cash",
      transaction_ref: "CASH-DESK-501",
    });
    const txBookingUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    const txHistoryCreate = vi.fn().mockResolvedValue({ id: 1 });
    const txAuditCreate = vi.fn().mockResolvedValue({ id: 1 });
    const txRaw = vi.fn().mockResolvedValue([{ id: 501 }]);

    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: txRaw,
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 501,
            booking_code: "PR/2627/000501",
            status: "pending",
            deleted_at: null,
            total_amount: 5000,
            payments: [{ id: 1, amount: 2000, status: "captured", payment_method: "card_online" }],
          }),
          updateMany: txBookingUpdateMany,
        },
        payment: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: txPaymentCreate,
        },
        bookingStatusHistory: { create: txHistoryCreate },
        auditLog: { create: txAuditCreate },
      })
    );

    const res = await adminManualPaymentPost(
      new NextRequest("http://localhost:3000/api/v1/admin/payments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: "PR/2627/000501",
          amount: 3000,
          paymentMethod: "cash",
          transactionRef: "CASH-DESK-501",
          notes: "Collected at Gomti Nagar desk",
        }),
      })
    );

    expect(res.status).toBe(200);
    expect(txPaymentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          booking_id: 501,
          amount: 3000,
          status: "captured",
          payment_method: "cash",
          transaction_ref: "CASH-DESK-501",
        }),
      })
    );
    expect(txBookingUpdateMany).toHaveBeenCalledWith({
      where: { id: 501, status: "pending" },
      data: { status: "confirmed" },
    });
    expect(txAuditCreate).toHaveBeenCalled();
  });
});

describe("Step 2D — Refund Status Mapping, Webhook Race Reconciliation & Validation", () => {
  const webhookSecret = "webhook_secret_step2d_test";
  const originalWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const originalKeyId = process.env.RAZORPAY_KEY_ID;
  const originalKeySecret = process.env.RAZORPAY_KEY_SECRET;
  const originalNodeEnv = process.env.NODE_ENV;

  function signWebhook(body: unknown) {
    const rawBody = JSON.stringify(body);
    const sig = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
    return new NextRequest("http://localhost:3000/api/v1/payments/webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": sig,
      },
      body: rawBody,
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RAZORPAY_WEBHOOK_SECRET = webhookSecret;
    process.env.RAZORPAY_KEY_ID = "rzp_live_step2d_mock";
    process.env.RAZORPAY_KEY_SECRET = "live_secret_step2d_mock";
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    mockGetCurrentAdmin.mockResolvedValue({
      id: 1,
      username: "admin_refund",
      permissions: ["payments.manage", "bookings.manage"],
    });
    mockHasAdminPermission.mockReturnValue(true);
  });

  afterEach(() => {
    process.env.RAZORPAY_WEBHOOK_SECRET = originalWebhookSecret;
    process.env.RAZORPAY_KEY_ID = originalKeyId;
    process.env.RAZORPAY_KEY_SECRET = originalKeySecret;
    (process.env as Record<string, string | undefined>).NODE_ENV = originalNodeEnv;
  });

  it("maps Razorpay refund statuses strictly (processed, pending, failed, unknown)", async () => {
    expect(mapRazorpayRefundStatus("processed")).toEqual({
      mappedStatus: "refunded",
      needsInvestigation: false,
      rawStatus: "processed",
    });
    expect(mapRazorpayRefundStatus("pending")).toEqual({
      mappedStatus: "pending",
      needsInvestigation: false,
      rawStatus: "pending",
    });
    expect(mapRazorpayRefundStatus("failed")).toEqual({
      mappedStatus: "failed",
      needsInvestigation: false,
      rawStatus: "failed",
    });
    expect(mapRazorpayRefundStatus("queued_manual_review")).toEqual({
      mappedStatus: "pending",
      needsInvestigation: true,
      rawStatus: "queued_manual_review",
    });

    mockPaymentsRefund.mockResolvedValueOnce({
      id: "rfnd_pend_123",
      amount: 250000,
      currency: "INR",
      payment_id: "pay_live_123",
      status: "pending",
    });

    const res = await createRazorpayRefund({
      paymentId: "pay_live_123",
      amountInRupees: 2500,
    });
    expect(res.mappedStatus).toBe("pending");
    expect(res.needsInvestigation).toBe(false);
  });

  it("stores pending status (not refunded) when Razorpay returns pending refund status", async () => {
    mockPaymentsRefund.mockResolvedValueOnce({
      id: "rfnd_gateway_pending_1",
      amount: 300000,
      currency: "INR",
      payment_id: "pay_live_cap_1",
      status: "pending",
    });

    const txPaymentUpdate = vi.fn().mockResolvedValue({ id: 901, status: "pending" });
    const txBookingUpdate = vi.fn().mockResolvedValue({ id: 80, status: "cancelled" });

    mockPrisma.$transaction
      .mockImplementationOnce(async (cb: any) =>
        cb({ $queryRaw: vi.fn().mockResolvedValue([]), 
          booking: {
            findUnique: vi.fn().mockResolvedValue({
              id: 80,
              booking_code: "PR/2627/000080",
              status: "confirmed",
              deleted_at: null,
              payments: [
                {
                  id: 1,
                  amount: 5000,
                  currency: "INR",
                  status: "captured",
                  payment_method: "card_online",
                  gateway: "razorpay",
                  transaction_ref: "pay_live_cap_1",
                },
              ],
            }),
          },
          payment: {
            create: vi.fn().mockResolvedValue({ id: 901, status: "pending" }),
          },
        })
      )
      .mockImplementationOnce(async (cb: any) =>
        cb({ $queryRaw: vi.fn().mockResolvedValue([]), 
          payment: {
            findUnique: vi.fn().mockResolvedValue({ id: 901, status: "pending", metadata: {} }),
            update: txPaymentUpdate,
          },
          booking: { update: txBookingUpdate },
          cancellation: { upsert: vi.fn() },
          bookingStatusHistory: { create: vi.fn() },
          auditLog: { create: vi.fn() },
        })
      );

    const res = await adminRefundPost(
      new NextRequest("http://localhost:3000/api/v1/admin/bookings/80/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refundAmount: 3000, reason: "Pending bank settlement test" }),
      }),
      { params: Promise.resolve({ id: "80" }) }
    );

    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.data.refundStatus).toBe("pending");
    expect(txPaymentUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 901 },
        data: expect.objectContaining({
          status: "pending",
          transaction_ref: "rfnd_gateway_pending_1",
        }),
      })
    );
  });

  it("handles webhook arriving before admin API response finishes without duplicating refund rows", async () => {
    let lockStatus = "pending";
    let lockTxRef = "";
    const webhookTxCreate = vi.fn();
    const apiPhase3Update = vi.fn();

    // Queue all 3 $transaction calls in chronological execution order:
    // 1. Admin Phase 1 reservation -> 2. Webhook refund.processed (runs inside mockPaymentsRefund) -> 3. Admin Phase 3 reconciliation
    mockPrisma.$transaction
      .mockImplementationOnce(async (cb: any) =>
        cb({ $queryRaw: vi.fn().mockResolvedValue([]), 
          booking: {
            findUnique: vi.fn().mockResolvedValue({
              id: 81,
              booking_code: "PR/2627/000081",
              status: "confirmed",
              deleted_at: null,
              payments: [
                {
                  id: 10,
                  amount: 4000,
                  currency: "INR",
                  status: "captured",
                  payment_method: "card_online",
                  gateway: "razorpay",
                  transaction_ref: "pay_live_race_81",
                },
              ],
            }),
          },
          payment: {
            create: vi.fn().mockResolvedValue({ id: 950, status: "pending" }),
          },
        })
      )
      .mockImplementationOnce(async (cb: any) =>
        cb({
          $queryRaw: vi.fn().mockResolvedValue([{ id: 81 }]),
          booking: {
            findUnique: vi.fn().mockResolvedValue({
              id: 81,
              booking_code: "PR/2627/000081",
              deleted_at: null,
              total_amount: 4000,
              payments: [
                { id: 10, booking_id: 81, amount: 4000, currency: "INR", status: "captured", payment_method: "card_online", gateway: "razorpay", transaction_ref: "pay_live_race_81" },
                { id: 950, booking_id: 81, amount: 4000, currency: "INR", status: lockStatus, payment_method: "refund", transaction_ref: lockTxRef, metadata: { original_payment_ref: "pay_live_race_81" } },
              ],
            }),
          },
          payment: {
            updateMany: vi.fn().mockImplementation(async () => {
              lockStatus = "refunded";
              return { count: 1 };
            }),
            create: webhookTxCreate,
          },
          auditLog: { create: vi.fn() },
        })
      )
      .mockImplementationOnce(async (cb: any) =>
        cb({ $queryRaw: vi.fn().mockResolvedValue([]), 
          payment: {
            findUnique: vi.fn().mockImplementation(async () => ({
              id: 950,
              status: lockStatus,
              transaction_ref: "rfnd_race_won_81",
            })),
            update: apiPhase3Update,
          },
          booking: { update: vi.fn() },
          cancellation: { upsert: vi.fn() },
          bookingStatusHistory: { create: vi.fn() },
          auditLog: { create: vi.fn() },
        })
      );

    mockPaymentsRefund.mockImplementationOnce(async (_payId: string, { notes }: any) => {
      lockTxRef = notes.internalRefundRef;

      // In webhook/route.ts: first findFirst looks up capturedPayment, second looks up existingRefund
      mockPrisma.payment.findFirst
        .mockResolvedValueOnce({
          id: 10,
          booking_id: 81,
          amount: 4000,
          currency: "INR",
          status: "captured",
          payment_method: "card_online",
          gateway: "razorpay",
          transaction_ref: "pay_live_race_81",
          booking: { id: 81, booking_code: "PR/2627/000081", total_amount: 4000 },
        })
        .mockResolvedValueOnce({
          id: 950,
          booking_id: 81,
          amount: 4000,
          currency: "INR",
          status: lockStatus,
          payment_method: "refund",
          transaction_ref: lockTxRef,
          metadata: { original_payment_ref: "pay_live_race_81" },
          booking: { id: 81, booking_code: "PR/2627/000081", total_amount: 4000 },
        });

      const whRes = await webhookPost(
        signWebhook({
          event: "refund.processed",
          payload: {
            refund: {
              entity: {
                id: "rfnd_race_won_81",
                payment_id: "pay_live_race_81",
                amount: 400000,
                currency: "INR",
                status: "processed",
                notes: { internalRefundRef: lockTxRef },
              },
            },
          },
        })
      );
      expect(whRes.status).toBe(200);
      expect(webhookTxCreate).not.toHaveBeenCalled();

      return {
        id: "rfnd_race_won_81",
        amount: 400000,
        currency: "INR",
        payment_id: "pay_live_race_81",
        status: "processed",
      };
    });

    const apiRes = await adminRefundPost(
      new NextRequest("http://localhost:3000/api/v1/admin/bookings/81/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refundAmount: 4000 }),
      }),
      { params: Promise.resolve({ id: "81" }) }
    );

    expect(apiRes.status).toBe(200);
    expect(lockStatus).toBe("refunded");
    // API Phase 3 observed webhook already transitioned row 950 -> skipped duplicate update
    expect(apiPhase3Update).not.toHaveBeenCalled();
  });

  it("logs unmatched refund webhook safely without fabricating records and rejects currency/balance mismatches", async () => {
    // 1. Missing original captured payment -> logs WEBHOOK_UNMATCHED_REFUND_FOR_RECONCILIATION
    mockPrisma.payment.findFirst.mockResolvedValue(null);
    const unmatchedRes = await webhookPost(
      signWebhook({
        event: "refund.processed",
        payload: {
          refund: {
            entity: {
              id: "rfnd_unknown_payment",
              payment_id: "pay_missing_999",
              amount: 200000,
              currency: "INR",
              status: "processed",
              notes: { bookingId: "999" },
            },
          },
        },
      })
    );
    const unmatchedJson = await unmatchedRes.json();
    expect(unmatchedRes.status).toBe(200);
    expect(unmatchedJson.unmatched).toBe(true);
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "WEBHOOK_UNMATCHED_REFUND_FOR_RECONCILIATION" }),
      })
    );
    expect(mockPrisma.payment.create).not.toHaveBeenCalled();

    // 2. Wrong currency rejected with 400 (verified inside locked tx against authoritative captured payment)
    vi.clearAllMocks();
    mockPrisma.payment.findFirst
      .mockResolvedValueOnce({
        id: 22,
        booking_id: 90,
        amount: 5000,
        currency: "INR",
        status: "captured",
        transaction_ref: "pay_cur_90",
        booking: { id: 90, total_amount: 5000 },
      })
      .mockResolvedValueOnce(null);
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 90 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 90,
            deleted_at: null,
            total_amount: 5000,
            payments: [
              { id: 22, booking_id: 90, amount: 5000, currency: "INR", status: "captured", payment_method: "card_online", transaction_ref: "pay_cur_90" },
            ],
          }),
        },
      })
    );

    const currencyRes = await webhookPost(
      signWebhook({
        event: "refund.processed",
        payload: {
          refund: {
            entity: {
              id: "rfnd_bad_cur",
              payment_id: "pay_cur_90",
              amount: 200000,
              currency: "USD",
              status: "processed",
            },
          },
        },
      })
    );
    expect(currencyRes.status).toBe(400);

    // 3. Refund webhook exceeding remaining balance is rejected & audited
    vi.clearAllMocks();
    mockPrisma.payment.findFirst
      .mockResolvedValueOnce({
        id: 22,
        booking_id: 90,
        amount: 5000,
        currency: "INR",
        status: "captured",
        transaction_ref: "pay_bal_90",
        booking: { id: 90, total_amount: 5000 },
      })
      .mockResolvedValueOnce(null);
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 90 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 90,
            deleted_at: null,
            total_amount: 5000,
            payments: [
              { id: 22, booking_id: 90, amount: 5000, currency: "INR", status: "captured", payment_method: "card_online", transaction_ref: "pay_bal_90" },
              { id: 23, booking_id: 90, amount: 3000, currency: "INR", status: "refunded", payment_method: "refund", transaction_ref: "rfnd_prev_90", metadata: { original_payment_ref: "pay_bal_90" } },
            ],
          }),
        },
      })
    );

    const exceedRes = await webhookPost(
      signWebhook({
        event: "refund.processed",
        payload: {
          refund: {
            entity: {
              id: "rfnd_too_much",
              payment_id: "pay_bal_90",
              amount: 250000, // ₹2500 > ₹2000 remaining
              currency: "INR",
              status: "processed",
            },
          },
        },
      })
    );
    expect(exceedRes.status).toBe(400);
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "WEBHOOK_REFUND_BALANCE_EXCEEDED" }),
      })
    );
  });

  it("prevents late refund.failed webhook from corrupting an already refunded payment row", async () => {
    const refundedRow = {
      id: 301,
      booking_id: 91,
      amount: 5000,
      currency: "INR",
      status: "refunded",
      payment_method: "refund",
      transaction_ref: "rfnd_done_91",
      metadata: { original_payment_ref: "pay_orig_91" },
    };
    mockPrisma.payment.findFirst.mockResolvedValueOnce({ id: 301, booking_id: 91 });
    const txUpdateMany = vi.fn();
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 91 }]),
        payment: {
          findUnique: vi.fn().mockResolvedValue(refundedRow),
          updateMany: txUpdateMany,
        },
      })
    );

    const res = await webhookPost(
      signWebhook({
        event: "refund.failed",
        payload: {
          refund: {
            entity: {
              id: "rfnd_done_91",
              payment_id: "pay_orig_91",
              amount: 500000,
              error_code: "LATE_CONFLICT",
            },
          },
        },
      })
    );
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.ignored).toBe("already_refunded");
    expect(txUpdateMany).not.toHaveBeenCalled();
  });

  it("validates strict refund inputs (NaN, Infinity, negative, array, over-balance, invalid reason)", async () => {
    const payloads = [
      { refundAmount: "not-a-number" },
      { refundAmount: -500 },
      { refundAmount: 0 },
      { refundAmount: [1000] },
      { refundAmount: 1000, penaltyAmount: -10 },
      { refundAmount: 1000, penaltyAmount: { x: 1 } },
      { refundAmount: 1000, cancelBooking: "yes" },
      { refundAmount: 1000, reason: 12345 },
      { refundAmount: 1000, reason: "x".repeat(501) },
    ];

    for (const payload of payloads) {
      const res = await adminRefundPost(
        new NextRequest("http://localhost:3000/api/v1/admin/bookings/85/refund", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
        { params: Promise.resolve({ id: "85" }) }
      );
      expect(res.status).toBe(400);
    }

    // refundAmount + penaltyAmount > refundableBalance is rejected inside tx
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({ $queryRaw: vi.fn().mockResolvedValue([]), 
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 85,
            booking_code: "PR/2627/000085",
            status: "confirmed",
            deleted_at: null,
            payments: [
              { id: 1, amount: 5000, status: "captured", payment_method: "card_online", transaction_ref: "pay_85" },
            ],
          }),
        },
      })
    );

    const comboExceedRes = await adminRefundPost(
      new NextRequest("http://localhost:3000/api/v1/admin/bookings/85/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refundAmount: 4000, penaltyAmount: 1500 }), // 5500 > 5000
      }),
      { params: Promise.resolve({ id: "85" }) }
    );
    expect(comboExceedRes.status).toBe(400);
    expect(mockPaymentsRefund).not.toHaveBeenCalled();
  });
});

describe("Step 2D — Customer Cancellation Concurrency, Multi-Payment Allocation & Accounting", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (process.env as Record<string, string | undefined>).NODE_ENV = "test";
  });

  it("serializes two simultaneous cancelBookingForCustomer calls so refund executes at most once", async () => {
    let lockCreated = false;
    let bookingCancelled = false;
    let txQueue: Promise<any> = Promise.resolve();

    mockPrisma.$transaction.mockImplementation((cb: any) => {
      const next = txQueue.then(async () => {
        const payments: any[] = [
          {
            id: 1,
            amount: 8000,
            currency: "INR",
            status: "captured",
            payment_method: "card_online",
            gateway: "razorpay",
            transaction_ref: "pay_sim_conc_cust",
            created_at: new Date(),
          },
        ];
        if (lockCreated) {
          payments.push({
            id: 2,
            amount: 8000,
            currency: "INR",
            status: "pending",
            payment_method: "refund",
            gateway: "razorpay",
            transaction_ref: "rfnd_cust_lock_1",
            metadata: { initiated_by: "customer_cancellation" },
            created_at: new Date(),
          });
        }

        return cb({
          $queryRaw: vi.fn().mockResolvedValue([{ id: 601 }]),
          booking: {
            findUnique: vi.fn().mockResolvedValue({
              id: 601,
              customer_id: 42,
              status: bookingCancelled ? "cancelled" : "confirmed",
              booking_code: "PR/2627/000601",
              full_name: "Conc Customer",
              email: "conc@example.com",
              phone: "+919900099000",
              car_name: "Audi A6",
              start_date: new Date(Date.now() + 72 * 3600 * 1000),
              total_amount: 8000,
              security_deposit: 3000,
              deleted_at: null,
              payments,
            }),
            update: vi.fn().mockImplementation(async () => {
              bookingCancelled = true;
              return { id: 601, status: "cancelled" };
            }),
          },
          payment: {
            findUnique: vi.fn().mockResolvedValue({ id: 2, status: "pending", metadata: {} }),
            create: vi.fn().mockImplementation(async () => {
              lockCreated = true;
              return { id: 2, status: "pending" };
            }),
            update: vi.fn().mockResolvedValue({ id: 2, status: "refunded" }),
          },
          cancellation: { upsert: vi.fn().mockResolvedValue({ id: 1 }) },
          bookingStatusHistory: { create: vi.fn().mockResolvedValue({ id: 1 }) },
          auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
        });
      });
      txQueue = next.catch(() => undefined);
      return next;
    });

    const [r1, r2] = await Promise.all([
      cancelBookingForCustomer(601, 42, "Plans changed"),
      cancelBookingForCustomer(601, 42, "Double tap cancel"),
    ]);

    const outcomes = [r1, r2];
    const successes = outcomes.filter((r) => "success" in r && r.success);
    const rejections = outcomes.filter((r) => "error" in r);
    expect(successes).toHaveLength(1);
    expect(rejections).toHaveLength(1);
    expect([409, 422]).toContain((rejections[0] as any).statusCode);
  });

  it("allocates refunds cleanly across multiple captured payments without exceeding any single payment cap", () => {
    const payments = [
      { id: 1, amount: 3000, currency: "INR", status: "captured", payment_method: "card_online", gateway: "razorpay", transaction_ref: "pay_1" },
      { id: 2, amount: 4000, currency: "INR", status: "captured", payment_method: "upi", gateway: "razorpay", transaction_ref: "pay_2" },
      // Prior refund on pay_1 left only 2000 available on pay_1
      { id: 3, amount: 1000, currency: "INR", status: "refunded", payment_method: "refund", transaction_ref: "rfnd_1", metadata: { original_payment_ref: "pay_1" } },
      // Failed refund must NOT consume remaining refundable balance
      { id: 4, amount: 500, currency: "INR", status: "failed", payment_method: "refund", transaction_ref: "rfnd_fail", metadata: { original_payment_ref: "pay_2" } },
    ];

    const summary = computeBookingPaymentSummary(payments, 7000);
    expect(summary.grossCaptured).toBe(7000);
    expect(summary.completedRefunds).toBe(1000);
    expect(summary.failedRefunds).toBe(500);
    expect(summary.netPaid).toBe(6000);
    expect(summary.refundableBalance).toBe(6000);
    expect(summary.outstandingBalance).toBe(1000);

    // Allocate ₹4500 -> should take remaining ₹2000 from pay_1 and ₹2500 from pay_2
    const alloc = allocateRefundAcrossCapturedPayments(payments, 4500);
    expect(alloc.ok).toBe(true);
    if (alloc.ok) {
      expect(alloc.allocations).toHaveLength(2);
      expect(alloc.allocations[0]).toMatchObject({ originalPaymentRef: "pay_1", amount: 2000 });
      expect(alloc.allocations[1]).toMatchObject({ originalPaymentRef: "pay_2", amount: 2500 });
    }

    // Requesting ₹6500 > ₹6000 available must fail safely
    const tooHigh = allocateRefundAcrossCapturedPayments(payments, 6500);
    expect(tooHigh.ok).toBe(false);

    // New ₹1000 payment reopens remaining balance back to ₹7000
    const withExtraPayment = computeBookingPaymentSummary(
      [...payments, { id: 5, amount: 1000, status: "captured", payment_method: "cash", transaction_ref: "CASH-5" }],
      7000
    );
    expect(withExtraPayment.netPaid).toBe(7000);
    expect(withExtraPayment.refundableBalance).toBe(7000);
    expect(withExtraPayment.outstandingBalance).toBe(0);
    expect(withExtraPayment.isFullyPaid).toBe(true);
  });

  it("computes customer payment lifetime totals across all payments even when paginated (limit=1)", async () => {
    mockGetCurrentCustomer.mockResolvedValue({ id: 42, full_name: "Priya", phone: "+919988001122" });

    // 1st findMany: getCustomerPayments(customer.id) (takes 50)
    // 2nd findMany: lifetime aggregate findMany (no take limit, returns full set)
    mockPrisma.payment.findMany
      .mockResolvedValueOnce([
        {
          id: 103,
          booking_id: 2,
          amount: 2000,
          status: "refunded",
          payment_method: "refund",
          transaction_ref: "rfnd_c3",
          created_at: new Date(),
          booking: { id: 2, booking_code: "PR/2627/000002", total_amount: 5000, car_name: "Creta" },
        },
      ])
      .mockResolvedValueOnce([
        { amount: 5000, status: "captured", payment_method: "card_online" },
        { amount: 3000, status: "pending_verification", payment_method: "upi" },
        { amount: 2000, status: "refunded", payment_method: "refund" },
      ]);
    mockPrisma.booking.findMany.mockResolvedValue([]);

    const res = await customerPaymentsGet();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data.payments).toHaveLength(1);
    expect(json.data.stats.totalCaptured).toBe(5000);
    expect(json.data.stats.pendingVerification).toBe(3000);
    expect(json.data.stats.totalRefunded).toBe(2000);
    expect(json.data.stats.netPaid).toBe(3000);
    expect(json.data.stats.totalTransactions).toBe(3);
  });
});

describe("Step 2D Amendment — Concurrency, Handover Atomicity, >200 Bookings & Accounting Edge Cases", () => {
  const originalKeyId = process.env.RAZORPAY_KEY_ID;
  const originalKeySecret = process.env.RAZORPAY_KEY_SECRET;
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentAdmin.mockResolvedValue({
      id: 99,
      username: "ops_lead",
      role: "Super Admin",
      permissions: ["payments.manage", "bookings.manage"],
    });
    mockHasAdminPermission.mockReturnValue(true);
    mockHasVerifiedDrivingLicense.mockResolvedValue(true);
    mockPaymentRateLimiter.mockResolvedValue(null);
  });

  afterEach(() => {
    process.env.RAZORPAY_KEY_ID = originalKeyId;
    process.env.RAZORPAY_KEY_SECRET = originalKeySecret;
    (process.env as Record<string, string | undefined>).NODE_ENV = originalNodeEnv;
  });

  it("prevents concurrent manual settlements from exceeding the booking's remaining balance", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue({ id: 520, deleted_at: null });

    const bookingPayments: any[] = [
      { id: 1, amount: 2000, status: "captured", payment_method: "card_online", transaction_ref: "pay_1" },
    ];
    let txQueue: Promise<any> = Promise.resolve();

    mockPrisma.$transaction.mockImplementation((cb: any) => {
      const next = txQueue.then(() =>
        cb({
          $queryRaw: vi.fn().mockResolvedValue([{ id: 520 }]),
          booking: {
            findUnique: vi.fn().mockResolvedValue({
              id: 520,
              booking_code: "PR/2627/000520",
              status: "confirmed",
              deleted_at: null,
              total_amount: 5000,
              payments: [...bookingPayments],
            }),
            updateMany: vi.fn().mockResolvedValue({ count: 0 }),
          },
          payment: {
            findFirst: vi.fn().mockResolvedValue(null),
            create: vi.fn().mockImplementation(async ({ data }: any) => {
              bookingPayments.push({ id: 2, ...data });
              return { id: 2, ...data };
            }),
          },
          bookingStatusHistory: { create: vi.fn() },
          auditLog: { create: vi.fn() },
        })
      );
      txQueue = next.catch(() => undefined);
      return next;
    });

    const makeReq = (ref: string) =>
      new NextRequest("http://localhost:3000/api/v1/admin/payments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: "PR/2627/000520",
          amount: 3000,
          paymentMethod: "cash",
          transactionRef: ref,
        }),
      });

    const [r1, r2] = await Promise.all([
      adminManualPaymentPost(makeReq("CASH-CONC-1")),
      adminManualPaymentPost(makeReq("CASH-CONC-2")),
    ]);

    expect([r1.status, r2.status].sort()).toEqual([200, 400]);
    expect(bookingPayments.filter((p) => p.status === "captured")).toHaveLength(2); // original ₹2k + one ₹3k
  });

  it("serializes concurrent handover activations so booking activates once with at most one handover payment", async () => {
    let bookingStatus = "confirmed";
    const bookingPayments: any[] = [];
    let txQueue: Promise<any> = Promise.resolve();
    const txPaymentCreate = vi.fn().mockImplementation(async ({ data }: any) => {
      bookingPayments.push({ id: 301, ...data });
      return { id: 301, ...data };
    });

    mockPrisma.$transaction.mockImplementation((cb: any) => {
      const next = txQueue.then(() =>
        cb({
          $queryRaw: vi.fn().mockResolvedValue([{ id: 701 }]),
          booking: {
            findUnique: vi.fn().mockResolvedValue({
              id: 701,
              booking_code: "PR/2627/000701",
              customer_id: 42,
              status: bookingStatus,
              deleted_at: null,
              total_amount: 6000,
              payments: [...bookingPayments],
            }),
            updateMany: vi.fn().mockImplementation(async () => {
              if (bookingStatus !== "confirmed") return { count: 0 };
              bookingStatus = "active";
              return { count: 1 };
            }),
          },
          payment: {
            findFirst: vi.fn().mockResolvedValue(null),
            create: txPaymentCreate,
          },
          trip: { upsert: vi.fn().mockResolvedValue({ id: 1 }) },
          bookingStatusHistory: { create: vi.fn().mockResolvedValue({ id: 1 }) },
          auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
        })
      );
      txQueue = next.catch(() => undefined);
      return next;
    });

    const makeHandoverReq = (ref: string) =>
      new NextRequest("http://localhost:3000/api/v1/admin/bookings/701/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "active", notes: "Handover verified at desk",
          startOdometer: 12450,
          startFuelLevel: "Full",
          paymentAmount: 6000,
          paymentMethod: "cash",
          paymentRef: ref,
        }),
      });

    const [h1, h2] = await Promise.all([
      adminBookingStatusPatch(makeHandoverReq("HANDOVER-CASH-1"), {
        params: Promise.resolve({ id: "701" }),
      }),
      adminBookingStatusPatch(makeHandoverReq("HANDOVER-CASH-2"), {
        params: Promise.resolve({ id: "701" }),
      }),
    ]);

    // WS4-S4/D3: second activation is matrix-denied (active->active) with 400;
    // exactly one handover payment is still created (core invariant).
    expect([h1.status, h2.status].sort()).toEqual([200, 400]);
    expect(txPaymentCreate).toHaveBeenCalledTimes(1);
    expect(bookingStatus).toBe("active");
  });

  it("blocks handover activation when payment validation fails (unsupported method, bad amount, underpayment, duplicate ref)", async () => {
    const setupHandoverTx = (dupRef = false) => {
      mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
        cb({
          $queryRaw: vi.fn().mockResolvedValue([{ id: 702 }]),
          booking: {
            findUnique: vi.fn().mockResolvedValue({
              id: 702,
              booking_code: "PR/2627/000702",
              customer_id: 42,
              status: "confirmed",
              deleted_at: null,
              total_amount: 6000,
              payments: [],
            }),
            updateMany: vi.fn(),
          },
          payment: {
            findFirst: vi.fn().mockResolvedValue(dupRef ? { id: 99 } : null),
            create: vi.fn(),
          },
          trip: { upsert: vi.fn() },
          bookingStatusHistory: { create: vi.fn() },
          auditLog: { create: vi.fn() },
        })
      );
    };

    const invalidCases = [
      { paymentAmount: true, paymentMethod: "cash", paymentRef: "REC-01", expected: 400, needTx: true },
      { paymentAmount: 6000, paymentMethod: "crypto", paymentRef: "REC-02", expected: 400, needTx: true },
      { paymentAmount: 3000, paymentMethod: "cash", paymentRef: "REC-03", expected: 400, needTx: true }, // underpays 6000
      { paymentAmount: 6000, paymentMethod: "upi_pos", paymentRef: 12345, expected: 400, needTx: true }, // non-string ref
    ];

    for (const c of invalidCases) {
      if (c.needTx) setupHandoverTx(false);
      const res = await adminBookingStatusPatch(
        new NextRequest("http://localhost:3000/api/v1/admin/bookings/702/status", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "active", notes: "Handover verified at desk",
            startOdometer: 5000,
            startFuelLevel: "Full",
            paymentAmount: c.paymentAmount,
            paymentMethod: c.paymentMethod,
            paymentRef: c.paymentRef,
          }),
        }),
        { params: Promise.resolve({ id: "702" }) }
      );
      expect(res.status).toBe(c.expected);
    }

    setupHandoverTx(true);
    const dupRes = await adminBookingStatusPatch(
      new NextRequest("http://localhost:3000/api/v1/admin/bookings/702/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "active", notes: "Handover verified at desk",
          startOdometer: 5000,
          startFuelLevel: "Full",
          paymentAmount: 6000,
          paymentMethod: "upi_pos",
          paymentRef: "DUP-REF-99",
        }),
      }),
      { params: Promise.resolve({ id: "702" }) }
    );
    expect(dupRes.status).toBe(409);
  });

  it("computes customer outstanding balance across >200 bookings without 200-booking truncation", async () => {
    const bookings205 = Array.from({ length: 205 }, (_, i) => ({
      id: i + 1,
      total_amount: 1000,
      payments: [],
    }));
    mockPrisma.booking.findMany.mockResolvedValueOnce(bookings205);

    const summary = await getCustomerOutstandingSummary(42);
    expect(summary.unpaidCount).toBe(205);
    expect(summary.totalOutstandingBalance).toBe(205000);
  });

  it("reuses open pending Razorpay order idempotently, allows retry after failure, and blocks old order double-capture", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "test";
    mockGetCurrentCustomer.mockResolvedValue({ id: 42, fullName: "Aarav" });
    mockGetCurrentAdmin.mockResolvedValue(null);

    // 1. Existing matching pending order is reused without creating a second Razorpay order
    const txUpdate = vi.fn().mockResolvedValue({ id: 400 });
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 880 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 880,
            customer_id: 42,
            booking_code: "PR/2627/000880",
            status: "pending",
            deleted_at: null,
            total_amount: 5000,
            payments: [
              {
                id: 400,
                transaction_ref: "order_sim_open_880",
                gateway: "razorpay",
                payment_method: "online_gateway",
                amount: 5000,
                currency: "INR",
                status: "pending",
                metadata: { isMock: true },
              },
            ],
          }),
        },
        payment: { update: txUpdate, create: vi.fn() },
      })
    );

    const reuseRes = await createOrderPost(
      new NextRequest("http://localhost:3000/api/v1/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: 880 }),
      })
    );
    const reuseJson = await reuseRes.json();
    expect(reuseRes.status).toBe(200);
    expect(reuseJson.data.orderId).toBe("order_sim_open_880");
    expect(reuseJson.data.reused).toBe(true);
    expect(mockOrdersCreate).not.toHaveBeenCalled();

    // 2. Retry after a failed payment MUST create a fresh order (never blocked by failed record)
    mockOrdersCreate.mockResolvedValueOnce({
      id: "order_retry_881",
      amount: 500000,
      currency: "INR",
      receipt: "rcpt_881",
    });
    const txCreateLock = vi.fn().mockResolvedValue({ id: 405, transaction_ref: "order_lock_1" });
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 881 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 881,
            customer_id: 42,
            booking_code: "PR/2627/000881",
            status: "pending",
            deleted_at: null,
            total_amount: 5000,
            payments: [
              {
                id: 404,
                transaction_ref: "order_failed_881",
                gateway: "razorpay",
                payment_method: "online_gateway",
                amount: 5000,
                currency: "INR",
                status: "failed",
                metadata: {},
              },
            ],
          }),
        },
        payment: { create: txCreateLock, update: vi.fn() },
      })
    );
    mockPrisma.payment.update.mockResolvedValueOnce({ id: 405 });

    const retryRes = await createOrderPost(
      new NextRequest("http://localhost:3000/api/v1/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: 881 }),
      })
    );
    expect(retryRes.status).toBe(200);
    expect(txCreateLock).toHaveBeenCalledTimes(1);

    // 2b. Concurrent duplicate create-order calls serialize under FOR UPDATE: 1 creates, 2nd reuses/blocks
    let createdOrderRow: any = null;
    let orderTxQueue: Promise<any> = Promise.resolve();
    mockOrdersCreate.mockResolvedValueOnce({
      id: "order_conc_883",
      amount: 500000,
      currency: "INR",
      receipt: "rcpt_883",
    });
    mockPrisma.$transaction.mockImplementation((cb: any) => {
      const next = orderTxQueue.then(() =>
        cb({
          $queryRaw: vi.fn().mockResolvedValue([{ id: 883 }]),
          booking: {
            findUnique: vi.fn().mockResolvedValue({
              id: 883,
              customer_id: 42,
              booking_code: "PR/2627/000883",
              status: "pending",
              deleted_at: null,
              total_amount: 5000,
              payments: createdOrderRow ? [createdOrderRow] : [],
            }),
          },
          payment: {
            create: vi.fn().mockImplementation(async ({ data }: any) => {
              createdOrderRow = { id: 406, ...data, created_at: new Date() };
              return createdOrderRow;
            }),
            update: vi.fn(),
          },
        })
      );
      orderTxQueue = next.catch(() => undefined);
      return next;
    });
    mockPrisma.payment.update.mockImplementation(async ({ data }: any) => {
      if (createdOrderRow) {
        createdOrderRow = { ...createdOrderRow, ...data };
      }
      return createdOrderRow;
    });

    const [c1, c2] = await Promise.all([
      createOrderPost(
        new NextRequest("http://localhost:3000/api/v1/payments/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bookingId: 883 }),
        })
      ),
      createOrderPost(
        new NextRequest("http://localhost:3000/api/v1/payments/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bookingId: 883 }),
        })
      ),
    ]);
    expect([c1.status, c2.status].sort()).toEqual([200, 409]);

    // 3. Old payment order arriving at /verify after booking was already paid is blocked with 409 Conflict
    const secret = "test_verify_block_secret";
    process.env.RAZORPAY_KEY_ID = "rzp_live_mock_verify";
    process.env.RAZORPAY_KEY_SECRET = secret;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";

    const oldOrderId = "order_old_882";
    const oldPayId = "pay_old_882";
    const sig = crypto.createHmac("sha256", secret).update(`${oldOrderId}|${oldPayId}`).digest("hex");

    mockPrisma.booking.findUnique.mockResolvedValueOnce({
      id: 882,
      customer_id: 42,
      booking_code: "PR/2627/000882",
      status: "confirmed",
      deleted_at: null,
      total_amount: 5000,
    });
    mockPrisma.payment.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 501,
        booking_id: 882,
        transaction_ref: oldOrderId,
        amount: 5000,
        currency: "INR",
        status: "pending",
        metadata: {},
      });
    mockPaymentsFetch.mockResolvedValueOnce({
      id: oldPayId,
      order_id: oldOrderId,
      amount: 500000,
      currency: "INR",
      status: "captured",
      method: "card",
    });

    const txOldClaim = vi.fn().mockResolvedValue({ count: 1 });
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 882 }]),
        payment: {
          findMany: vi.fn().mockResolvedValue([
            { id: 501, transaction_ref: oldOrderId, amount: 5000, status: "pending", payment_method: "online_gateway" },
            { id: 502, transaction_ref: "pay_newer_882", amount: 5000, status: "successful", payment_method: "upi" },
          ]),
          updateMany: txOldClaim,
        },
        auditLog: { create: vi.fn() },
      })
    );

    const dupVerifyRes = await verifyPaymentPost(
      new NextRequest("http://localhost:3000/api/v1/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: 882,
          razorpay_order_id: oldOrderId,
          razorpay_payment_id: oldPayId,
          razorpay_signature: sig,
        }),
      })
    );
    expect(dupVerifyRes.status).toBe(409);
  });

  it("escalates ambiguous unattributed historical refunds across multiple payments and handles accounting edge cases", () => {
    // 1. Multiple captured payments + unattributed refund -> must escalate for manual reconciliation
    const ambiguous = allocateRefundAcrossCapturedPayments(
      [
        { id: 1, amount: 3000, status: "captured", payment_method: "card_online", transaction_ref: "pay_a" },
        { id: 2, amount: 3000, status: "captured", payment_method: "upi", transaction_ref: "pay_b" },
        { id: 3, amount: 1500, status: "refunded", payment_method: "refund", transaction_ref: "rfnd_legacy", metadata: {} },
      ],
      2000
    );
    expect(ambiguous.ok).toBe(false);
    if (!ambiguous.ok) {
      expect(ambiguous.requiresReconciliation).toBe(true);
    }

    // 2. Multiple refunds against a single captured payment still allocate remainder safely without exceeding cap
    const multiOnOne = allocateRefundAcrossCapturedPayments(
      [
        { id: 1, amount: 5000.55, status: "captured", payment_method: "card_online", transaction_ref: "pay_one" },
        { id: 2, amount: 1000.1, status: "refunded", payment_method: "refund", transaction_ref: "r1", metadata: { original_payment_ref: "pay_one" } },
        { id: 3, amount: 1500.2, status: "pending", payment_method: "refund", transaction_ref: "r2", metadata: { original_payment_ref: "pay_one" } },
      ],
      2500.25
    );
    expect(multiOnOne.ok).toBe(true);
    if (multiOnOne.ok) {
      expect(multiOnOne.allocations[0].amount).toBe(2500.25);
    }

    // 3. Invalid amounts and 2-decimal rounding in computeBookingPaymentSummary
    const summary = computeBookingPaymentSummary(
      [
        { id: 1, amount: true as any, status: "captured", payment_method: "cash" },
        { id: 2, amount: -500, status: "captured", payment_method: "cash" },
        { id: 3, amount: "100.335", status: "captured", payment_method: "card_online" },
        { id: 4, amount: 50.11, status: "refunded", payment_method: "refund" },
        { id: 5, amount: 25, status: "failed", payment_method: "refund" },
      ],
      100.34
    );
    expect(summary.grossCaptured).toBe(100.34);
    expect(summary.completedRefunds).toBe(50.11);
    expect(summary.failedRefunds).toBe(25);
    expect(summary.netPaid).toBe(50.23);
    expect(summary.outstandingBalance).toBe(50.11);
  });
});
