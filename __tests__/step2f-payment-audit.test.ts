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
  mockPrisma,
} = vi.hoisted(() => ({
  mockGetCurrentCustomer: vi.fn(),
  mockGetCurrentAdmin: vi.fn(),
  mockHasAdminPermission: vi.fn().mockReturnValue(true),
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
      count: vi.fn().mockResolvedValue(0),
      update: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
    },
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

vi.mock("@/server/auth/customer", () => ({
  getCurrentCustomer: mockGetCurrentCustomer,
}));

vi.mock("@/server/auth/rbac", () => ({
  getCurrentAdmin: mockGetCurrentAdmin,
  hasAdminPermission: mockHasAdminPermission,
  ADMIN_PERMISSIONS: {
    BOOKINGS_MANAGE: "bookings.manage",
    PAYMENTS_MANAGE: "payments.manage",
  },
}));

vi.mock("@/server/db/client", () => ({
  prisma: mockPrisma,
}));

import { POST as adminManualPost } from "@/app/api/v1/admin/payments/manual/route";
import {
  GET as customerPaymentsGet,
  POST as customerPaymentsPost,
} from "@/app/api/v1/customer/payments/route";
import { POST as webhookPost } from "@/app/api/v1/payments/webhook/route";
import {
  computeBookingPaymentSummary,
  allocateRefundAcrossCapturedPayments,
  getDeduplicatedRefundDataset,
} from "@/server/payments/accounting";
import PaymentsLedgerClient from "@/components/account/PaymentsLedgerClient";

describe("Step 2F — Manual Settlement Edge Cases, Refund Consistency, Config Validation & Audit", () => {
  const webhookSecret = "step2f_webhook_secret_key";
  const originalWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RAZORPAY_WEBHOOK_SECRET = webhookSecret;
    mockGetCurrentAdmin.mockResolvedValue({
      id: 7,
      username: "finance_audit",
      role: "Finance Manager",
      permissions: ["payments.manage", "bookings.manage"],
    });
    mockHasAdminPermission.mockReturnValue(true);
    mockGetCurrentCustomer.mockResolvedValue({
      id: 42,
      fullName: "Meera Nair",
      phone: "+919800011223",
      email: "meera@example.com",
    });
  });

  afterEach(() => {
    process.env.RAZORPAY_WEBHOOK_SECRET = originalWebhookSecret;
  });

  it("Section 3: rejects zero, negative, and invalid booking totals + over-balance, and handles exact/partial/concurrent/duplicate manual settlements", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue({ id: 901, deleted_at: null });

    const setupBookingTotal = (totalAmount: unknown, payments: any[] = []) => {
      mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
        cb({
          $queryRaw: vi.fn().mockResolvedValue([{ id: 901 }]),
          booking: {
            findUnique: vi.fn().mockResolvedValue({
              id: 901,
              booking_code: "PR/2627/000901",
              status: "confirmed",
              deleted_at: null,
              total_amount: totalAmount,
              payments,
            }),
            updateMany: vi.fn().mockResolvedValue({ count: 0 }),
          },
          payment: {
            findFirst: vi.fn().mockResolvedValue(null),
            create: vi.fn(),
          },
          bookingStatusHistory: { create: vi.fn() },
          auditLog: { create: vi.fn() },
        })
      );
    };

    // 1. Zero booking total MUST be rejected
    setupBookingTotal(0);
    const zeroTotalRes = await adminManualPost(
      new NextRequest("http://localhost:3000/api/v1/admin/payments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: "PR/2627/000901",
          amount: 1000,
          paymentMethod: "cash",
          transactionRef: "CASH-ZERO-1",
        }),
      })
    );
    expect(zeroTotalRes.status).toBe(400);

    // 2. Negative booking total MUST be rejected
    setupBookingTotal(-2500);
    const negTotalRes = await adminManualPost(
      new NextRequest("http://localhost:3000/api/v1/admin/payments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: "PR/2627/000901",
          amount: 1000,
          paymentMethod: "cash",
          transactionRef: "CASH-NEG-1",
        }),
      })
    );
    expect(negTotalRes.status).toBe(400);

    // 3. Invalid/non-finite booking total MUST be rejected
    for (const badTotal of [null, undefined, "NaN", "Infinity", "abc"]) {
      setupBookingTotal(badTotal);
      const badTotalRes = await adminManualPost(
        new NextRequest("http://localhost:3000/api/v1/admin/payments/manual", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookingCode: "PR/2627/000901",
            amount: 500,
            paymentMethod: "cash",
            transactionRef: "CASH-BAD-1",
          }),
        })
      );
      expect(badTotalRes.status).toBe(400);
    }

    // 4. Rejects settlement with 3 decimal places & settlement exceeding remaining balance by even ₹0.01
    const threeDecRes = await adminManualPost(
      new NextRequest("http://localhost:3000/api/v1/admin/payments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: "PR/2627/000901",
          amount: 100.123,
          paymentMethod: "cash",
          transactionRef: "CASH-3DEC",
        }),
      })
    );
    expect(threeDecRes.status).toBe(400);

    setupBookingTotal(5000, [{ id: 1, amount: 2000, status: "captured", payment_method: "card_online" }]);
    const overCentRes = await adminManualPost(
      new NextRequest("http://localhost:3000/api/v1/admin/payments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: "PR/2627/000901",
          amount: 3000.01,
          paymentMethod: "cash",
          transactionRef: "CASH-OVER-CENT",
        }),
      })
    );
    expect(overCentRes.status).toBe(400);

    // 5. Partial settlement (1000 out of 3000.75) followed by exact remaining settlement (2000.75) succeeds
    const createdList: any[] = [
      { id: 1, amount: 2000, status: "captured", payment_method: "card_online" },
    ];
    mockPrisma.$transaction.mockImplementation(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 901 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 901,
            booking_code: "PR/2627/000901",
            status: "pending",
            deleted_at: null,
            total_amount: 5000.75,
            payments: [...createdList],
          }),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
        payment: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockImplementation(async ({ data }: any) => {
            const row = { id: createdList.length + 10, ...data };
            createdList.push(row);
            return row;
          }),
        },
        bookingStatusHistory: { create: vi.fn() },
        auditLog: { create: vi.fn() },
      })
    );

    const partialRes = await adminManualPost(
      new NextRequest("http://localhost:3000/api/v1/admin/payments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: "PR/2627/000901",
          amount: 1000,
          paymentMethod: "upi",
          transactionRef: "UPI-PARTIAL-901",
        }),
      })
    );
    expect(partialRes.status).toBe(200);

    const exactRemRes = await adminManualPost(
      new NextRequest("http://localhost:3000/api/v1/admin/payments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: "PR/2627/000901",
          amount: 2000.75,
          paymentMethod: "cash",
          transactionRef: "CASH-EXACT-901",
        }),
      })
    );
    expect(exactRemRes.status).toBe(200);

    // 6. Concurrent settlements against ₹1000 remaining allow only one
    const concPayments: any[] = [
      { id: 1, amount: 4000, status: "captured", payment_method: "card_online" },
    ];
    let queue: Promise<any> = Promise.resolve();
    mockPrisma.$transaction.mockImplementation((cb: any) => {
      const next = queue.then(() =>
        cb({
          $queryRaw: vi.fn().mockResolvedValue([{ id: 901 }]),
          booking: {
            findUnique: vi.fn().mockResolvedValue({
              id: 901,
              booking_code: "PR/2627/000901",
              status: "confirmed",
              deleted_at: null,
              total_amount: 5000,
              payments: [...concPayments],
            }),
            updateMany: vi.fn().mockResolvedValue({ count: 0 }),
          },
          payment: {
            findFirst: vi.fn().mockResolvedValue(null),
            create: vi.fn().mockImplementation(async ({ data }: any) => {
              concPayments.push({ id: 99, ...data });
              return { id: 99, ...data };
            }),
          },
          bookingStatusHistory: { create: vi.fn() },
          auditLog: { create: vi.fn() },
        })
      );
      queue = next.catch(() => undefined);
      return next;
    });

    const [c1, c2] = await Promise.all([
      adminManualPost(
        new NextRequest("http://localhost:3000/api/v1/admin/payments/manual", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookingCode: "PR/2627/000901",
            amount: 1000,
            paymentMethod: "cash",
            transactionRef: "CASH-RACE-A",
          }),
        })
      ),
      adminManualPost(
        new NextRequest("http://localhost:3000/api/v1/admin/payments/manual", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookingCode: "PR/2627/000901",
            amount: 1000,
            paymentMethod: "cash",
            transactionRef: "CASH-RACE-B",
          }),
        })
      ),
    ]);
    expect([c1.status, c2.status].sort()).toEqual([200, 400]);

    // 7. Duplicate ref -> 409
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 901 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 901,
            booking_code: "PR/2627/000901",
            status: "confirmed",
            deleted_at: null,
            total_amount: 5000,
            payments: [],
          }),
        },
        payment: {
          findFirst: vi.fn().mockResolvedValue({ id: 77, transaction_ref: "CASH-DUP-REF" }),
          create: vi.fn(),
        },
      })
    );
    const dupRes = await adminManualPost(
      new NextRequest("http://localhost:3000/api/v1/admin/payments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: "PR/2627/000901",
          amount: 1000,
          paymentMethod: "cash",
          transactionRef: "CASH-DUP-REF",
        }),
      })
    );
    expect(dupRes.status).toBe(409);
  });

  it("Section 4: aligns deduplicated refund totals and counts cleanly and preserves conflicting duplicate flags", () => {
    const conflictingPayments = [
      { id: 1, amount: 5000, status: "captured", payment_method: "card_online", transaction_ref: "pay_1" },
      // Identical duplicate completed/pending pair for rfnd_same (should count ONCE: 1500, count=1)
      {
        id: 2,
        amount: 1500,
        status: "refunded",
        payment_method: "refund",
        transaction_ref: "rfnd_same",
        metadata: { original_payment_ref: "pay_1", gatewayRefundId: "rfnd_same" },
      },
      {
        id: 3,
        amount: 1500,
        status: "pending",
        payment_method: "refund",
        transaction_ref: "rfnd_same_lock",
        metadata: { original_payment_ref: "pay_1", gatewayRefundId: "rfnd_same" },
      },
      // Conflicting duplicate pair for rfnd_conflict (1000 vs 2000): must NOT be counted twice AND must set reconciliation flags!
      {
        id: 4,
        amount: 1000,
        status: "refunded",
        payment_method: "refund",
        transaction_ref: "rfnd_conflict_a",
        metadata: { original_payment_ref: "pay_1", gatewayRefundId: "rfnd_conflict" },
      },
      {
        id: 5,
        amount: 2000,
        status: "refunded",
        payment_method: "refund",
        transaction_ref: "rfnd_conflict_b",
        metadata: { original_payment_ref: "pay_1", gatewayRefundId: "rfnd_conflict" },
      },
      // Duplicate failed refund under same key counts ONCE (500, count=1)
      {
        id: 6,
        amount: 500,
        status: "failed",
        payment_method: "refund",
        transaction_ref: "rfnd_fail_dup",
      },
      {
        id: 7,
        amount: 500,
        status: "failed",
        payment_method: "refund",
        transaction_ref: "rfnd_fail_dup",
      },
    ];

    const dataset = getDeduplicatedRefundDataset(conflictingPayments);
    expect(dataset.completedRefundsList).toHaveLength(2); // rfnd_same + rfnd_conflict
    expect(dataset.pendingRefundsList).toHaveLength(0);
    expect(dataset.failedRefundsList).toHaveLength(1);
    expect(dataset.hasConflictingDuplicate).toBe(true);
    expect(dataset.conflictingRefundKeys).toContain("gw:rfnd_conflict");

    const summary = computeBookingPaymentSummary(conflictingPayments, 5000);
    expect(summary.completedRefundCount).toBe(2);
    expect(summary.completedRefunds).toBe(3500); // 1500 + conservative max(1000, 2000)
    expect(summary.pendingRefundCount).toBe(0);
    expect(summary.pendingRefunds).toBe(0);
    expect(summary.failedRefundCount).toBe(1);
    expect(summary.failedRefunds).toBe(500);
    expect(summary.netPaid).toBe(1500);
    expect(summary.refundableBalance).toBe(1500);
    expect(summary.hasConflictingDuplicateRefunds).toBe(true);
    expect(summary.requiresReconciliation).toBe(true);
    expect(summary.reconciliationReasons[0]).toContain("rfnd_conflict");

    // Allocation must refuse automated refund & escalate for reconciliation
    const alloc = allocateRefundAcrossCapturedPayments(conflictingPayments, 500);
    expect(alloc.ok).toBe(false);
    if (!alloc.ok) {
      expect(alloc.requiresReconciliation).toBe(true);
    }

    // Account page must use summary.completedRefundCount rather than raw filter
    const accountPageSource = fs.readFileSync(
      path.join(process.cwd(), "src/app/account/payments/page.tsx"),
      "utf-8"
    );
    expect(accountPageSource).toContain("summary.completedRefundCount");
    expect(accountPageSource).toContain("{completedRefundCount} refund transactions returned");
  });

  it("Section 5: sanitizes configured manual UPI details safely and never renders invented or malicious UPI/QR values", () => {
    // Malicious / invalid VPA & javascript QR URI must be stripped
    const badConfigHtml = renderToStaticMarkup(
      React.createElement(PaymentsLedgerClient, {
        initialPayments: [],
        initialUnpaidBookings: [],
        manualUpiConfig: {
          upiId: "not-a-valid-vpa",
          qrImageUrl: "javascript:alert(1)",
        },
      })
    );
    expect(badConfigHtml).not.toContain("javascript:alert");
    expect(badConfigHtml).not.toContain("not-a-valid-vpa");

    // Valid trusted config renders safely in component state props check
    const componentSource = fs.readFileSync(
      path.join(process.cwd(), "src/components/account/PaymentsLedgerClient.tsx"),
      "utf-8"
    );
    expect(componentSource).toContain("sanitizeManualUpiConfig");
    expect(componentSource).toContain("Please contact our authorized concierge &amp; payment desk");
  });

  it("Section 6 & 7: keeps multi-page lifetime totals identical across pages and rejects zero-total customer UPI submissions", async () => {
    const allTransactions = [
      { id: 1, amount: 12000, status: "captured", payment_method: "card_online", transaction_ref: "p1" },
      { id: 2, amount: 3000, status: "refunded", payment_method: "refund", transaction_ref: "r1", metadata: { gatewayRefundId: "r1" } },
      { id: 3, amount: 3000, status: "pending", payment_method: "refund", transaction_ref: "r1_lock", metadata: { gatewayRefundId: "r1" } },
      { id: 4, amount: 500, status: "failed", payment_method: "refund", transaction_ref: "r_fail" },
    ];

    for (const page of [1, 2]) {
      mockPrisma.payment.findMany
        .mockResolvedValueOnce([allTransactions[page - 1]])
        .mockResolvedValueOnce(allTransactions);
      mockPrisma.payment.count.mockResolvedValueOnce(4);
      mockPrisma.booking.findMany.mockResolvedValueOnce([]);

      const res = await customerPaymentsGet(
        new NextRequest(`http://localhost:3000/api/v1/customer/payments?paymentsPage=${page}&paymentsLimit=1`)
      );
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.data.stats.totalCaptured).toBe(12000);
      expect(json.data.stats.totalRefunded).toBe(3000);
      expect(json.data.stats.completedRefundCount).toBe(1);
      expect(json.data.stats.pendingRefundCount).toBe(0);
      expect(json.data.stats.failedRefundCount).toBe(1);
      expect(json.data.stats.netPaid).toBe(9000);
    }

    // Customer UPI submission rejects zero booking total
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 305 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 305,
            booking_code: "PR/2627/000305",
            customer_id: 42,
            status: "pending",
            deleted_at: null,
            total_amount: 0,
            payments: [],
          }),
        },
        payment: { findFirst: vi.fn(), create: vi.fn() },
        auditLog: { create: vi.fn() },
      })
    );
    const zeroUpiRes = await customerPaymentsPost(
      new NextRequest("http://localhost:3000/api/v1/customer/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: 305, paymentMethod: "upi", transactionRef: "UTRZERO9911" }),
      })
    );
    expect(zeroUpiRes.status).toBe(400);

    // payment.failed webhook uses mandatory booking lock and never updates refund rows
    const failedPayload = {
      event: "payment.failed",
      payload: { payment: { entity: { order_id: "order_fail_chk" } } },
    };
    const rawBody = JSON.stringify(failedPayload);
    const sig = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
    mockPrisma.payment.findFirst.mockResolvedValueOnce({ id: 88, booking_id: 50 });
    const txFailedUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 50 }]),
        payment: {
          findUnique: vi.fn().mockResolvedValue({
            id: 88,
            booking_id: 50,
            transaction_ref: "order_fail_chk",
            status: "pending",
            payment_method: "online_gateway",
            metadata: { orderId: "order_fail_chk", isMock: true },
          }),
          updateMany: txFailedUpdateMany,
        },
      })
    );

    const whRes = await webhookPost(
      new NextRequest("http://localhost:3000/api/v1/payments/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-razorpay-signature": sig },
        body: rawBody,
      })
    );
    expect(whRes.status).toBe(200);
    expect(txFailedUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            { OR: [{ payment_method: null }, { payment_method: { not: "refund" } }] },
          ]),
        }),
      })
    );
  });
});
