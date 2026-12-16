import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * WS1 Slice 1 — C01 actor attribution, fail-closed locks (static proof),
 * six-bucket settlement summary. Mocked Prisma/session; real accounting.
 */
const mocks = vi.hoisted(() => ({
  getCurrentCustomer: vi.fn(),
  bookingFindUnique: vi.fn(),
  bookingUpdate: vi.fn(async () => ({})),
  paymentCreate: vi.fn(async ({ data }: any) => ({ id: 501, ...data })),
  paymentFindFirst: vi.fn(async () => null),
  auditCreate: vi.fn(async () => ({})),
  queryRaw: vi.fn(async () => []),
}));

vi.mock("@/server/db/client", () => {
  const tx = {
    $queryRaw: mocks.queryRaw,
    booking: { findUnique: mocks.bookingFindUnique, update: mocks.bookingUpdate },
    payment: { create: mocks.paymentCreate, findFirst: mocks.paymentFindFirst },
    auditLog: { create: mocks.auditCreate },
  };
  return { prisma: { $transaction: async (cb: any) => cb(tx) } };
});

vi.mock("@/server/auth/customer", () => ({
  getCurrentCustomer: mocks.getCurrentCustomer,
}));

import { POST as customerPaymentsPOST } from "@/app/api/v1/customer/payments/route";
import { classifyRefundGateway, computeBookingPaymentSummary } from "@/server/payments/accounting";

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), "utf8");
const customer = { id: 42, fullName: "Test User", phone: "9999999999", email: null, avatarUrl: null, isVerified: true, createdAt: new Date() };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentCustomer.mockResolvedValue(customer);
  mocks.bookingUpdate.mockResolvedValue({});
  mocks.paymentCreate.mockImplementation(async ({ data }: any) => ({ id: 501, ...data }));
  mocks.paymentFindFirst.mockResolvedValue(null);
  mocks.auditCreate.mockResolvedValue({});
  mocks.queryRaw.mockResolvedValue([]);
  mocks.bookingFindUnique.mockResolvedValue({
    id: 5,
    booking_code: "PR-WS1-1",
    customer_id: 42,
    status: "confirmed",
    total_amount: 1000,
    deleted_at: null,
    payments: [],
    price_snapshot: null,
    car: null,
  });
});

function payReq(body: any) {
  return new NextRequest("http://localhost:3000/api/v1/customer/payments", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("WS1 C01: customer payment audit attribution", () => {
  it("UPI submission: actor_id null (FK-safe), actor_type customer, customerId preserved in after_state", async () => {
    const res = await customerPaymentsPOST(
      payReq({ bookingId: 5, paymentMethod: "upi", transactionRef: "UTR123456" })
    );
    expect(res.status).toBe(200);
    const audit = (mocks.auditCreate.mock.calls as any[]).map((c) => c[0]).find((d: any) => d?.data?.action === "UPI_UTR_SUBMITTED");
    expect(audit).toBeTruthy();
    expect(audit.data.actor_id).toBeNull();
    expect(audit.data.actor_type).toBe("customer");
    expect(audit.data.after_state.customerId).toBe(42);
  });

  it("COD scheduling: actor_id null, customerId preserved", async () => {
    const res = await customerPaymentsPOST(
      payReq({ bookingId: 5, paymentMethod: "handover_cod" })
    );
    expect(res.status).toBe(200);
    const audit = (mocks.auditCreate.mock.calls as any[]).map((c) => c[0]).find((d: any) => d?.data?.action === "CUSTOMER_COD_SCHEDULED");
    expect(audit).toBeTruthy();
    expect(audit.data.actor_id).toBeNull();
    expect(audit.data.after_state.customerId).toBe(42);
  });

  it("no fabricated 0/customer-id actor remains in payment audit paths (static)", () => {
    const verify = read("src/app/api/v1/payments/verify/route.ts");
    expect(verify).not.toContain("booking.customer_id || 0");
    expect(verify).toContain("actor_id: admin ? admin.id : null");
    const cust = read("src/app/api/v1/customer/payments/route.ts");
    expect(cust).not.toContain("actor_id: customer.id");
    expect(cust).toContain("actor_id: null");
  });
});

describe("WS1: fail-closed lock guards removed", () => {
  it("no typeof-$queryRaw guards remain in payment/booking transaction paths", () => {
    for (const rel of [
      "src/app/api/v1/payments/verify/route.ts",
      "src/app/api/v1/payments/create-order/route.ts",
      "src/app/api/v1/admin/bookings/[id]/refund/route.ts",
      "src/server/booking/index.ts",
      "src/app/api/v1/admin/bookings/[id]/status/route.ts",
    ]) {
      expect(read(rel), rel).not.toContain("typeof (tx as any).$queryRaw");
    }
    expect(read("src/app/api/v1/payments/verify/route.ts")).not.toContain(
      'typeof (tx.payment as any).findMany === "function"'
    );
  });

  it("customer payment flow executes the mandatory FOR UPDATE lock inside its transaction", async () => {
    await customerPaymentsPOST(payReq({ bookingId: 5, paymentMethod: "handover_cod" }));
    expect(mocks.queryRaw).toHaveBeenCalled();
  });
});

describe("WS1 settlement parity: six-bucket summary derivation", () => {
  const payments = [
    { id: 1, booking_id: 5, transaction_ref: "pay_1", gateway: "razorpay", amount: 10000, status: "captured", payment_method: "razorpay", metadata: {} },
    { id: 2, booking_id: 5, transaction_ref: "rfnd_done", gateway: "razorpay", amount: 2000, status: "refunded", payment_method: "refund", metadata: { original_payment_id: 1 } },
    { id: 3, booking_id: 5, transaction_ref: "rfnd_pend_gw", gateway: "razorpay", amount: 1000, status: "pending", payment_method: "refund", metadata: { original_payment_id: 1 } },
    { id: 4, booking_id: 5, transaction_ref: "rfnd_pend_off", gateway: "cash", amount: 500, status: "pending", payment_method: "refund", metadata: { original_payment_id: 1 } },
    { id: 5, booking_id: 5, transaction_ref: "rfnd_failed", gateway: "razorpay", amount: 300, status: "failed", payment_method: "refund", metadata: { original_payment_id: 1 } },
  ] as any[];

  it("derives the six buckets without altering legacy fields", () => {
    const s = computeBookingPaymentSummary(payments, 10000);
    // Legacy fields unchanged:
    expect(s.grossCaptured).toBe(10000);
    expect(s.completedRefunds).toBe(2000);
    expect(s.pendingRefunds).toBe(1500);
    expect(s.failedRefunds).toBe(300);
    expect(s.netPaid).toBe(8000);
    expect(s.refundableBalance).toBe(6500);
    // Six buckets:
    expect(s.actualRefunded).toBe(2000);
    expect(s.pendingGatewayRefunds).toBe(1000);
    expect(s.pendingOfflineFinancePayouts).toBe(500);
    expect(s.outstandingFinanceLiability).toBe(800); // 500 offline pending + 300 failed recovery
    expect(s.reservedAllocations).toBe(1800); // 1000 gateway pending + 800 liability (once each, deduped)
    expect(s.remainingRefundableBalance).toBe(6200); // 10000 - 2000 - 1800
  });

  it("no double-count: duplicate refund rows dedupe to one obligation", () => {
    const dup = [...payments, { ...payments[2] }];
    const s = computeBookingPaymentSummary(dup, 10000);
    expect(s.pendingGatewayRefunds).toBe(1000);
    expect(s.reservedAllocations).toBe(1800);
  });

  it("empty payments → all buckets zero", () => {
    const s = computeBookingPaymentSummary([], 5000);
    expect(s.actualRefunded).toBe(0);
    expect(s.pendingGatewayRefunds).toBe(0);
    expect(s.pendingOfflineFinancePayouts).toBe(0);
    expect(s.reservedAllocations).toBe(0);
    expect(s.remainingRefundableBalance).toBe(0);
    expect(s.outstandingFinanceLiability).toBe(0);
  });

  it("deduplicates pending + failed rows globally by gateway refund identity", () => {
    const s = computeBookingPaymentSummary(
      [
        { id: 1, amount: 10000, status: "captured", payment_method: "card", gateway: "razorpay", transaction_ref: "pay_1" },
        { id: 2, amount: 1000, status: "pending", payment_method: "refund", gateway: "razorpay", transaction_ref: "lock_1", metadata: { gatewayRefundId: "rfnd_same" } },
        { id: 3, amount: 1000, status: "failed", payment_method: "refund", gateway: "razorpay", transaction_ref: "rfnd_same", metadata: { gatewayRefundId: "rfnd_same" } },
      ] as any[],
      10000
    );
    expect(s.actualRefunded).toBe(0);
    expect(s.pendingGatewayRefunds).toBe(0);
    expect(s.pendingOfflineFinancePayouts).toBe(0);
    expect(s.outstandingFinanceLiability).toBe(1000);
    expect(s.reservedAllocations).toBe(1000);
    expect(s.remainingRefundableBalance).toBe(9000);
    expect(s.pendingRefunds).toBe(0);
    expect(s.failedRefunds).toBe(1000);
    expect(s.failedRefundCount).toBe(1);
  });

  it("uses one authoritative row for pending/refunded and failed/refunded duplicates", () => {
    const makeSummary = (rows: any[]) =>
      computeBookingPaymentSummary(
        [
          { id: 1, amount: 10000, status: "captured", payment_method: "card", gateway: "razorpay", transaction_ref: "pay_1" },
          ...rows,
        ] as any[],
        10000
      );

    const pendingThenRefunded = makeSummary([
      { id: 2, amount: 1000, status: "pending", payment_method: "refund", gateway: "razorpay", transaction_ref: "lock_2", metadata: { gatewayRefundId: "rfnd_2" } },
      { id: 3, amount: 1000, status: "refunded", payment_method: "refund", gateway: "razorpay", transaction_ref: "rfnd_2", metadata: { gatewayRefundId: "rfnd_2" } },
    ]);
    expect(pendingThenRefunded.actualRefunded).toBe(1000);
    expect(pendingThenRefunded.pendingGatewayRefunds).toBe(0);
    expect(pendingThenRefunded.outstandingFinanceLiability).toBe(0);
    expect(pendingThenRefunded.reservedAllocations).toBe(0);
    expect(pendingThenRefunded.remainingRefundableBalance).toBe(9000);

    const failedThenRefunded = makeSummary([
      { id: 4, amount: 700, status: "failed", payment_method: "refund", gateway: "razorpay", transaction_ref: "rfnd_3", metadata: { gatewayRefundId: "rfnd_3" } },
      { id: 5, amount: 700, status: "refunded", payment_method: "refund", gateway: "razorpay", transaction_ref: "rfnd_3_retry", metadata: { gatewayRefundId: "rfnd_3" } },
    ]);
    expect(failedThenRefunded.actualRefunded).toBe(700);
    expect(failedThenRefunded.pendingGatewayRefunds).toBe(0);
    expect(failedThenRefunded.outstandingFinanceLiability).toBe(0);
    expect(failedThenRefunded.reservedAllocations).toBe(0);
  });

  it("links a pre-gateway internal lock to its post-gateway state using internalRefundRef", () => {
    const s = computeBookingPaymentSummary(
      [
        { id: 1, amount: 10000, status: "captured", payment_method: "card", gateway: "razorpay", transaction_ref: "pay_1" },
        { id: 2, amount: 800, status: "pending", payment_method: "refund", gateway: "razorpay", transaction_ref: "rfnd_lock", metadata: { internalRefundRef: "stable-obligation-1" } },
        { id: 3, amount: 800, status: "refunded", payment_method: "refund", gateway: "razorpay", transaction_ref: "rfnd_gateway", metadata: { internalRefundRef: "stable-obligation-1", gatewayRefundId: "rfnd_gateway" } },
      ] as any[],
      10000
    );
    expect(s.actualRefunded).toBe(800);
    expect(s.pendingGatewayRefunds).toBe(0);
    expect(s.reservedAllocations).toBe(0);
    expect(s.remainingRefundableBalance).toBe(9200);
  });

  it("keeps legitimate partial obligations distinct, regardless of conflicting timestamps", () => {
    const s = computeBookingPaymentSummary(
      [
        { id: 1, amount: 10000, status: "captured", payment_method: "card", gateway: "razorpay", transaction_ref: "pay_1" },
        { id: 2, amount: 600, status: "pending", payment_method: "refund", gateway: "razorpay", transaction_ref: "lock_a", created_at: "2030-01-01", metadata: { gatewayRefundId: "rfnd_a" } },
        { id: 3, amount: 400, status: "failed", payment_method: "refund", gateway: "cash", transaction_ref: "rfnd_b", created_at: "2020-01-01", metadata: { gatewayRefundId: "rfnd_b" } },
      ] as any[],
      10000
    );
    expect(s.actualRefunded).toBe(0);
    expect(s.pendingGatewayRefunds).toBe(600);
    expect(s.pendingOfflineFinancePayouts).toBe(0);
    expect(s.outstandingFinanceLiability).toBe(400);
    expect(s.reservedAllocations).toBe(1000);
    expect(s.remainingRefundableBalance).toBe(9000);
    expect(s.pendingRefunds).toBe(600);
    expect(s.failedRefunds).toBe(400);
  });

  it("resolves proven internal/gateway aliases and case variants once", () => {
    const s = computeBookingPaymentSummary(
      [
        { id: 1, amount: 10000, status: "captured", payment_method: "card", gateway: "razorpay", transaction_ref: "pay_1" },
        { id: 2, amount: 1000, status: "failed", payment_method: "refund", gateway: "razorpay", transaction_ref: "attempt_a", metadata: { internalRefundRef: "OBL-1", gatewayRefundId: "RFND-1" } },
        { id: 3, amount: 1000, status: "pending", payment_method: "refund", gateway: "razorpay", transaction_ref: "RFND-1", metadata: {} },
        { id: 4, amount: 1000, status: "refunded", payment_method: "refund", gateway: "razorpay", transaction_ref: "attempt_b", metadata: { internalRefundRef: "obl-1", gatewayRefundId: "rfnd-2" } },
      ] as any[],
      10000
    );
    expect(s.actualRefunded).toBe(1000);
    expect(s.pendingGatewayRefunds).toBe(0);
    expect(s.failedRefunds).toBe(0);
    expect(s.reservedAllocations).toBe(0);
    expect(s.requiresReconciliation).toBe(false);
  });

  it("fails closed for conflicting aliases rather than merging separate obligations", () => {
    const s = computeBookingPaymentSummary(
      [
        { id: 1, amount: 10000, status: "captured", payment_method: "card", gateway: "razorpay", transaction_ref: "pay_1" },
        { id: 2, amount: 600, status: "pending", payment_method: "refund", gateway: "razorpay", transaction_ref: "attempt_a", metadata: { internalRefundRef: "obl-a", gatewayRefundId: "rfnd-shared" } },
        { id: 3, amount: 400, status: "pending", payment_method: "refund", gateway: "razorpay", transaction_ref: "attempt_b", metadata: { internalRefundRef: "obl-b", gatewayRefundId: "rfnd-shared" } },
      ] as any[],
      10000
    );
    expect(s.pendingGatewayRefunds).toBe(1000);
    expect(s.reservedAllocations).toBe(1000);
    expect(s.requiresReconciliation).toBe(true);
    expect(s.hasConflictingDuplicateRefunds).toBe(true);
  });

  it("counts one obligation across failed and retried attempts", () => {
    const s = computeBookingPaymentSummary(
      [
        { id: 1, amount: 10000, status: "captured", payment_method: "card", gateway: "razorpay", transaction_ref: "pay_1" },
        { id: 2, amount: 700, status: "failed", payment_method: "refund", gateway: "razorpay", transaction_ref: "attempt_1", metadata: { internalRefundRef: "obl-retry", refundAttemptRef: "attempt_1", refundRetryCount: 0 } },
        { id: 3, amount: 700, status: "pending", payment_method: "refund", gateway: "razorpay", transaction_ref: "attempt_2", metadata: { internalRefundRef: "obl-retry", refundAttemptRef: "attempt_2", refundRetryCount: 1 } },
      ] as any[],
      10000
    );
    expect(s.failedRefunds).toBe(0);
    expect(s.pendingRefunds).toBe(700);
    expect(s.pendingGatewayRefunds).toBe(700);
    expect(s.outstandingFinanceLiability).toBe(0);
    expect(s.reservedAllocations).toBe(700);
  });

  it("fails closed for missing and unknown gateway classification", () => {
    expect(classifyRefundGateway({ id: 1, amount: 1, status: "pending", payment_method: "refund", gateway: "stripe" })).toBe("unknown");
    expect(classifyRefundGateway({ id: 2, amount: 1, status: "pending", payment_method: "refund", gateway: null })).toBe("unknown");

    const s = computeBookingPaymentSummary(
      [
        { id: 1, amount: 10000, status: "captured", payment_method: "card", gateway: "razorpay", transaction_ref: "pay_1" },
        { id: 2, amount: 500, status: "pending", payment_method: "refund", gateway: "stripe", transaction_ref: "rfnd_unknown" },
        { id: 3, amount: 300, status: "pending", payment_method: "refund", gateway: null, transaction_ref: "rfnd_missing" },
      ] as any[],
      10000
    );
    expect(s.pendingGatewayRefunds).toBe(0);
    expect(s.pendingOfflineFinancePayouts).toBe(0);
    expect(s.outstandingFinanceLiability).toBe(800);
    expect(s.reservedAllocations).toBe(800);
    expect(s.remainingRefundableBalance).toBe(9200);
    expect(s.requiresReconciliation).toBe(true);
  });
});
