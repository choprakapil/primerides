import { describe, it, expect, beforeEach, vi } from "vitest";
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

import { GET as customerPaymentsGet, POST as customerPaymentsPost } from "@/app/api/v1/customer/payments/route";
import { POST as adminVerifyUtrPost } from "@/app/api/v1/admin/payments/[id]/verify/route";
import { POST as adminManualPost } from "@/app/api/v1/admin/payments/manual/route";
import {
  computeBookingPaymentSummary,
  allocateRefundAcrossCapturedPayments,
} from "@/server/payments/accounting";
import PaymentsLedgerClient from "@/components/account/PaymentsLedgerClient";

describe("Step 2E — Customer UPI Concurrency, Admin Locking, Manual UPI UI & Pagination", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentCustomer.mockResolvedValue({
      id: 42,
      fullName: "Neha Kapoor",
      phone: "+919911223344",
      email: "neha@example.com",
    });
    mockGetCurrentAdmin.mockResolvedValue({
      id: 7,
      username: "finance_lead",
      role: "Finance Manager",
      permissions: ["payments.manage", "bookings.manage"],
    });
    mockHasAdminPermission.mockReturnValue(true);
  });

  it("1. serializes two simultaneous UPI submissions with different UTRs via mandatory FOR UPDATE (409 on 2nd)", async () => {
    const bookingPayments: any[] = [];
    const queryRawCalls: string[] = [];
    let txQueue: Promise<any> = Promise.resolve();

    mockPrisma.$transaction.mockImplementation((cb: any) => {
      const run = txQueue.then(() =>
        cb({
          $queryRaw: vi.fn().mockImplementation(async (strings: TemplateStringsArray) => {
            queryRawCalls.push(strings.join("?"));
            return [{ id: 101 }];
          }),
          booking: {
            findUnique: vi.fn().mockResolvedValue({
              id: 101,
              booking_code: "PR/2627/000101",
              customer_id: 42,
              status: "pending",
              deleted_at: null,
              total_amount: 5000,
              payments: [...bookingPayments],
            }),
          },
          payment: {
            findFirst: vi.fn().mockResolvedValue(null),
            create: vi.fn().mockImplementation(async ({ data }: any) => {
              const row = { id: 901, ...data };
              bookingPayments.push(row);
              return row;
            }),
          },
          auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
        })
      );
      txQueue = run.catch(() => undefined);
      return run;
    });

    const makeUpiReq = (utr: string) =>
      new NextRequest("http://localhost:3000/api/v1/customer/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: 101, paymentMethod: "upi", transactionRef: utr }),
      });

    const [r1, r2] = await Promise.all([
      customerPaymentsPost(makeUpiReq("UTRDIFFFIRST01")),
      customerPaymentsPost(makeUpiReq("UTRDIFFSECOND02")),
    ]);

    expect([r1.status, r2.status].sort()).toEqual([200, 409]);
    expect(bookingPayments).toHaveLength(1);
    expect(bookingPayments[0].status).toBe("pending_verification");
    expect(queryRawCalls).toHaveLength(2);
    expect(queryRawCalls[0]).toContain("tbl_bookings");
    expect(queryRawCalls[0]).toContain("FOR UPDATE");
  });

  it("2. rejects repeated UTR submission safely with 409 Conflict (inside-tx + P2002)", async () => {
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 102 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 102,
            booking_code: "PR/2627/000102",
            customer_id: 42,
            status: "pending",
            deleted_at: null,
            total_amount: 4500,
            payments: [],
          }),
        },
        payment: {
          findFirst: vi.fn().mockResolvedValue({ id: 77, transaction_ref: "UTRDUPLICATE99" }),
          create: vi.fn(),
        },
        auditLog: { create: vi.fn() },
      })
    );

    const dupRes = await customerPaymentsPost(
      new NextRequest("http://localhost:3000/api/v1/customer/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: 102, paymentMethod: "upi", transactionRef: "utrduplicate99" }),
      })
    );
    expect(dupRes.status).toBe(409);

    // DB P2002 fallback also yields 409
    mockPrisma.$transaction.mockImplementationOnce(async () => {
      const p2002: any = new Error("Unique constraint failed on transaction_ref");
      p2002.code = "P2002";
      throw p2002;
    });
    const p2002Res = await customerPaymentsPost(
      new NextRequest("http://localhost:3000/api/v1/customer/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: 102, paymentMethod: "upi", transactionRef: "UTRP2002UNIQUE" }),
      })
    );
    expect(p2002Res.status).toBe(409);
  });

  it("3. rejects UPI submission against a cancelled booking cleanly", async () => {
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 103 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 103,
            booking_code: "PR/2627/000103",
            customer_id: 42,
            status: "cancelled",
            deleted_at: null,
            total_amount: 5000,
            payments: [],
          }),
        },
        payment: { findFirst: vi.fn(), create: vi.fn() },
        auditLog: { create: vi.fn() },
      })
    );

    const res = await customerPaymentsPost(
      new NextRequest("http://localhost:3000/api/v1/customer/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: 103, paymentMethod: "upi", transactionRef: "UTRCANCELLED01" }),
      })
    );
    expect(res.status).toBe(400);
  });

  it("4. rejects UPI submission after booking is already fully settled", async () => {
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 104 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 104,
            booking_code: "PR/2627/000104",
            customer_id: 42,
            status: "confirmed",
            deleted_at: null,
            total_amount: 5000,
            payments: [
              { id: 1, amount: 5000, status: "captured", payment_method: "card_online", transaction_ref: "pay_full_104" },
            ],
          }),
        },
        payment: { findFirst: vi.fn(), create: vi.fn() },
        auditLog: { create: vi.fn() },
      })
    );

    const res = await customerPaymentsPost(
      new NextRequest("http://localhost:3000/api/v1/customer/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: 104, paymentMethod: "upi", transactionRef: "UTRPAIDBOOKING1" }),
      })
    );
    expect(res.status).toBe(400);
  });

  it("5. serializes two simultaneous admin UTR approvals via mandatory FOR UPDATE & rejects malformed metadata", async () => {
    const basePending = {
      id: 310,
      booking_id: 210,
      transaction_ref: "UTRVERIFYRACE01",
      amount: 4500,
      status: "pending_verification",
      metadata: "corrupted-non-object-metadata", // verifies malformed metadata does not break merge
    };
    const baseBooking = {
      id: 210,
      status: "pending",
      deleted_at: null,
      total_amount: 4500,
      payments: [basePending],
    };

    mockPrisma.payment.findUnique.mockResolvedValue({
      ...basePending,
      booking: baseBooking,
    });
    mockPrisma.payment.findFirst.mockResolvedValue(null);

    let currentStatus = "pending_verification";
    const lockCalls: string[] = [];
    let txQueue: Promise<any> = Promise.resolve();

    mockPrisma.$transaction.mockImplementation((cb: any) => {
      const run = txQueue.then(() =>
        cb({
          $queryRaw: vi.fn().mockImplementation(async (s: TemplateStringsArray) => {
            lockCalls.push(s.join("?"));
            return [{ id: 210 }];
          }),
          payment: {
            findUnique: vi.fn().mockImplementation(async () => ({
              ...basePending,
              status: currentStatus,
            })),
            findFirst: vi.fn().mockResolvedValue(null),
            updateMany: vi.fn().mockImplementation(async () => {
              if (currentStatus !== "pending_verification") return { count: 0 };
              currentStatus = "captured";
              return { count: 1 };
            }),
          },
          booking: {
            findUnique: vi.fn().mockResolvedValue(baseBooking),
            updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          },
          bookingStatusHistory: { create: vi.fn().mockResolvedValue({ id: 1 }) },
          auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
        })
      );
      txQueue = run.catch(() => undefined);
      return run;
    });

    const makeApproveReq = () =>
      new NextRequest("http://localhost:3000/api/v1/admin/payments/310/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "approve",
          evidenceRef: "HDFC-CR-88190",
          notes: "Matched HDFC NEFT/UPI credit ₹4,500 on corporate statement",
        }),
      });

    const [v1, v2] = await Promise.all([
      adminVerifyUtrPost(makeApproveReq(), { params: Promise.resolve({ id: "310" }) }),
      adminVerifyUtrPost(makeApproveReq(), { params: Promise.resolve({ id: "310" }) }),
    ]);

    expect([v1.status, v2.status].sort()).toEqual([200, 409]);
    expect(lockCalls).toHaveLength(2);
    expect(lockCalls[0]).toContain("tbl_bookings");
    expect(lockCalls[0]).toContain("FOR UPDATE");

    // Non-string metadata field rejected cleanly with 400
    const badMetaRes = await adminVerifyUtrPost(
      new NextRequest("http://localhost:3000/api/v1/admin/payments/310/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "approve",
          evidenceRef: { malicious: true },
          notes: "Valid looking note text here",
        }),
      }),
      { params: Promise.resolve({ id: "310" }) }
    );
    expect(badMetaRes.status).toBe(400);
  });

  it("6 & 7. enforces mandatory FOR UPDATE lock on concurrent manual settlements and rejects duplicate refs (409)", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue({ id: 601, deleted_at: null });
    const bookingPayments: any[] = [
      { id: 1, amount: 2000, status: "captured", payment_method: "card_online", transaction_ref: "pay_base_601" },
    ];
    const lockQueries: string[] = [];
    let txQueue: Promise<any> = Promise.resolve();

    mockPrisma.$transaction.mockImplementation((cb: any) => {
      const run = txQueue.then(() =>
        cb({
          $queryRaw: vi.fn().mockImplementation(async (s: TemplateStringsArray) => {
            lockQueries.push(s.join("?"));
            return [{ id: 601 }];
          }),
          booking: {
            findUnique: vi.fn().mockResolvedValue({
              id: 601,
              booking_code: "PR/2627/000601",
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
      txQueue = run.catch(() => undefined);
      return run;
    });

    const makeManualReq = (ref: string) =>
      new NextRequest("http://localhost:3000/api/v1/admin/payments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: "PR/2627/000601",
          amount: 3000,
          paymentMethod: "cash",
          transactionRef: ref,
        }),
      });

    const [m1, m2] = await Promise.all([
      adminManualPost(makeManualReq("DESK-SLIP-1")),
      adminManualPost(makeManualReq("DESK-SLIP-2")),
    ]);

    expect([m1.status, m2.status].sort()).toEqual([200, 400]);
    expect(lockQueries[0]).toContain("tbl_bookings");
    expect(lockQueries[0]).toContain("FOR UPDATE");

    // 7. Duplicate transaction ref rejected via inside-tx check + P2002 (409)
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 601 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 601,
            booking_code: "PR/2627/000601",
            status: "confirmed",
            deleted_at: null,
            total_amount: 5000,
            payments: [],
          }),
        },
        payment: {
          findFirst: vi.fn().mockResolvedValue({ id: 9, transaction_ref: "DESK-DUP-1" }),
          create: vi.fn(),
        },
      })
    );
    const dupRes = await adminManualPost(makeManualReq("DESK-DUP-1"));
    expect(dupRes.status).toBe(409);
  });

  it("8. blocks COD scheduling against cancelled or already settled bookings", async () => {
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 108 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 108,
            booking_code: "PR/2627/000108",
            customer_id: 42,
            status: "cancelled",
            deleted_at: null,
            total_amount: 5000,
            payments: [],
          }),
          update: vi.fn(),
        },
        auditLog: { create: vi.fn() },
      })
    );

    const cancelledCodRes = await customerPaymentsPost(
      new NextRequest("http://localhost:3000/api/v1/customer/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: 108, paymentMethod: "handover_cod" }),
      })
    );
    expect(cancelledCodRes.status).toBe(400);

    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 109 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 109,
            booking_code: "PR/2627/000109",
            customer_id: 42,
            status: "confirmed",
            deleted_at: null,
            total_amount: 5000,
            payments: [{ id: 1, amount: 5000, status: "captured", payment_method: "card_online" }],
          }),
          update: vi.fn(),
        },
        auditLog: { create: vi.fn() },
      })
    );
    const paidCodRes = await customerPaymentsPost(
      new NextRequest("http://localhost:3000/api/v1/customer/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: 109, paymentMethod: "handover_cod" }),
      })
    );
    expect(paidCodRes.status).toBe(400);
  });

  it("9. renders Manual UPI option, UTR validation, non-instant disclaimer, pending badge, and no invented UPI ID", () => {
    const html = renderToStaticMarkup(
      React.createElement(PaymentsLedgerClient, {
        initialPayments: [],
        initialPaymentsPagination: { page: 1, limit: 20, totalCount: 0, totalPages: 1 },
        initialUnpaidBookings: [
          {
            id: 777,
            booking_code: "PR/2627/000777",
            car_name: "Audi Q7",
            total_amount: 15000,
            totalPaid: 0,
            hasPendingUtrVerification: true,
            pendingUtrRef: "UTRPENDING777",
            status: "pending",
            start_date: new Date().toISOString(),
            end_date: new Date().toISOString(),
          },
        ],
        initialUnpaidPagination: { page: 1, limit: 10, totalCount: 1, totalPages: 1 },
      })
    );

    expect(html).toContain("Pending Admin Verification (UTRPENDING777)");

    const source = fs.readFileSync(
      path.join(process.cwd(), "src/components/account/PaymentsLedgerClient.tsx"),
      "utf-8"
    );
    expect(source).toContain("Manual UPI Transfer (UTR Verification)");
    expect(source).toContain('id="manual-upi-utr-input"');
    expect(source).toContain("Manual UTR submission is not instant payment confirmation");
    expect(source).toContain("validatedUpiConfig.upiId || validatedUpiConfig.qrImageUrl");
    expect(source).not.toMatch(/primerides@ok|upi:\/\/pay\?pa=/i); // never invents a UPI ID
    expect(source).toContain("if (!selectedBooking || isProcessing) return;");
  });

  it("10, 11 & 12. paginates transaction history & unpaid bookings independently while keeping lifetime totals complete", async () => {
    // Prepare 15 customer candidate unpaid bookings & 30 full transactions across lifetime dataset
    const allTransactionsForTotals = [
      { id: 1, amount: 10000, status: "captured", payment_method: "card_online", transaction_ref: "p1" },
      { id: 2, amount: 8000, status: "captured", payment_method: "cash", transaction_ref: "p2" },
      { id: 3, amount: 3000, status: "refunded", payment_method: "refund", transaction_ref: "r1" },
      { id: 4, amount: 2500, status: "pending_verification", payment_method: "upi", transaction_ref: "u1" },
    ];
    const candidateBookings = Array.from({ length: 15 }, (_, idx) => ({
      id: 2000 + idx,
      total_amount: 2000,
      created_at: new Date(),
      payments: [],
    }));
    const page2UnpaidRows = [
      {
        id: 2010,
        booking_code: "PR/2627/002010",
        total_amount: 2000,
        status: "pending",
        start_date: new Date(),
        end_date: new Date(),
        car: { name: "Baleno" },
        payments: [],
      },
    ];
    const page2PaymentRows = [
      {
        id: 2,
        booking_id: 2001,
        amount: 8000,
        status: "captured",
        payment_method: "cash",
        gateway: "cash",
        transaction_ref: "p2",
        created_at: new Date(),
        booking: { booking_code: "PR/2627/002001", car_name: "Baleno" },
      },
    ];

    mockPrisma.payment.findMany
      .mockResolvedValueOnce(page2PaymentRows)
      .mockResolvedValueOnce(allTransactionsForTotals);
    mockPrisma.payment.count.mockResolvedValueOnce(4);
    mockPrisma.booking.findMany
      .mockResolvedValueOnce(candidateBookings)
      .mockResolvedValueOnce(page2UnpaidRows);

    const res = await customerPaymentsGet(
      new NextRequest(
        "http://localhost:3000/api/v1/customer/payments?paymentsPage=2&paymentsLimit=1&unpaidPage=2&unpaidLimit=1"
      )
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    // Transaction pagination reflects page 2 slice (1 row out of 4)
    expect(json.data.payments).toHaveLength(1);
    expect(json.data.paymentsPagination).toEqual({
      page: 2,
      limit: 1,
      totalCount: 4,
      totalPages: 4,
    });
    // Unpaid booking pagination reflects page 2 slice (1 row out of 15)
    expect(json.data.unpaidBookings).toHaveLength(1);
    expect(json.data.unpaidPagination).toEqual({
      page: 2,
      limit: 1,
      totalCount: 15,
      totalPages: 15,
    });
    // Lifetime totals remain complete regardless of page/limit
    expect(json.data.stats.totalCaptured).toBe(18000);
    expect(json.data.stats.totalRefunded).toBe(3000);
    expect(json.data.stats.netPaid).toBe(15000);
    expect(json.data.stats.pendingVerification).toBe(2500);
    expect(json.data.stats.outstandingBalance).toBe(30000); // 15 * 2000 full dataset
    expect(json.data.stats.unpaidBookingsCount).toBe(15);
    expect(json.data.stats.totalTransactions).toBe(4);

    // Verify rendered client shows explicit pagination indicators & controls
    const clientHtml = renderToStaticMarkup(
      React.createElement(PaymentsLedgerClient, {
        initialPayments: page2PaymentRows as any,
        initialPaymentsPagination: json.data.paymentsPagination,
        initialUnpaidBookings: page2UnpaidRows as any,
        initialUnpaidPagination: json.data.unpaidPagination,
      })
    );
    expect(clientHtml).toContain("Page 2 of 4");
    expect(clientHtml).toContain("15 Pending (Page 2 of 15)");
    expect(clientHtml).toContain("Previous");
    expect(clientHtml).toContain("Next");
  });

  it("13. enforces refund allocation across multiple captured payments and deduplicates identical refund rows", () => {
    const ledger = [
      { id: 1, amount: 3000, status: "captured", payment_method: "card_online", transaction_ref: "pay_m1" },
      { id: 2, amount: 4000, status: "captured", payment_method: "upi", transaction_ref: "pay_m2" },
      // Duplicate completed refund rows pointing to same gateway refund ID must NOT be counted twice
      {
        id: 3,
        amount: 1500,
        status: "refunded",
        payment_method: "refund",
        transaction_ref: "rfnd_same_1",
        metadata: { original_payment_ref: "pay_m1", gatewayRefundId: "rfnd_same_1" },
      },
      {
        id: 4,
        amount: 1500,
        status: "pending",
        payment_method: "refund",
        transaction_ref: "rfnd_same_lock",
        metadata: { original_payment_ref: "pay_m1", gatewayRefundId: "rfnd_same_1" },
      },
      // Failed refund must not reduce available balance
      {
        id: 5,
        amount: 1000,
        status: "failed",
        payment_method: "refund",
        transaction_ref: "rfnd_fail_1",
        metadata: { original_payment_ref: "pay_m2" },
      },
    ];

    const summary = computeBookingPaymentSummary(ledger, 7000);
    expect(summary.grossCaptured).toBe(7000);
    expect(summary.completedRefunds).toBe(1500);
    expect(summary.pendingRefunds).toBe(0);
    expect(summary.failedRefunds).toBe(1000);
    expect(summary.netPaid).toBe(5500);
    expect(summary.refundableBalance).toBe(5500);

    // Remaining: ₹1500 on pay_m1, ₹4000 on pay_m2 -> request ₹4000 allocates 1500 from pay_m1 and 2500 from pay_m2
    const alloc = allocateRefundAcrossCapturedPayments(ledger, 4000);
    expect(alloc.ok).toBe(true);
    if (alloc.ok) {
      expect(alloc.allocations).toHaveLength(2);
      expect(alloc.allocations[0]).toMatchObject({ originalPaymentRef: "pay_m1", amount: 1500 });
      expect(alloc.allocations[1]).toMatchObject({ originalPaymentRef: "pay_m2", amount: 2500 });
    }
  });
});
