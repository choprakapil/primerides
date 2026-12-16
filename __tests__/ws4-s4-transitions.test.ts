import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

/**
 * WS4 S4 (D3/D4) — Q19 transition matrix + Superadmin override, route level.
 * Fully mocked: Prisma tx, session resolution, DL helper. Real accounting
 * summary + real transition evaluator exercised. No DB/network/Razorpay.
 */
const mocks = vi.hoisted(() => ({
  getCurrentAdmin: vi.fn(),
  hasDL: vi.fn(async () => true),
  findUnique: vi.fn(),
  update: vi.fn(async () => ({})),
  updateMany: vi.fn(async () => ({ count: 1 })),
  paymentCreate: vi.fn(async () => ({})),
  paymentFindFirst: vi.fn(async () => null),
  tripUpsert: vi.fn(async () => ({})),
  historyCreate: vi.fn(async () => ({})),
  auditCreate: vi.fn(async () => ({})),
  cancellationUpsert: vi.fn(async () => ({})),
  queryRaw: vi.fn(async () => []),
}));

vi.mock("@/server/db/client", () => ({
  prisma: {
    $transaction: async (cb: any) =>
      cb({
        $queryRaw: mocks.queryRaw,
        booking: { findUnique: mocks.findUnique, update: mocks.update, updateMany: mocks.updateMany },
        payment: { findFirst: mocks.paymentFindFirst, create: mocks.paymentCreate },
        trip: { upsert: mocks.tripUpsert },
        bookingStatusHistory: { create: mocks.historyCreate },
        auditLog: { create: mocks.auditCreate },
        cancellation: { upsert: mocks.cancellationUpsert },
      }),
  },
}));

vi.mock("@/server/auth/rbac", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return { ...actual, getCurrentAdmin: mocks.getCurrentAdmin };
});

vi.mock("@/server/kyc", () => ({ hasVerifiedDrivingLicense: mocks.hasDL }));

import { PATCH } from "@/app/api/v1/admin/bookings/[id]/status/route";

const STATUSES = ["pending", "confirmed", "active", "completed", "cancelled", "expired"] as const;
const VALID_REASON = "Transition reviewed and approved";
const staffActor = { id: 7, username: "mgr", email: "m@x.io", name: "Mgr", role: "staff", permissions: ["bookings.manage"], isActive: true };
const superActor = { id: 1, username: "root", email: "r@x.io", name: "Root", role: "superadmin", permissions: [], isActive: true };

const paidPayment = { amount: 1000, status: "successful", payment_method: "razorpay", gateway: "razorpay", metadata: {} };

function bookingFixture(status: string, overrides: Record<string, any> = {}) {
  return {
    id: 5,
    status,
    customer_id: 42,
    deleted_at: null,
    total_amount: 1000,
    payments: [paidPayment],
    ...overrides,
  };
}

function patchReq(target: string, extra: Record<string, any> = {}) {
  return new NextRequest("http://localhost:3000/api/v1/admin/bookings/5/status", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      status: target,
      notes: VALID_REASON,
      startOdometer: 10,
      startFuelLevel: "Full",
      ...extra,
    }),
  });
}

const ctx = { params: Promise.resolve({ id: "5" }) };

function auditCreates(action?: string) {
  return mocks.auditCreate.mock.calls
    .map((c: any[]) => c[0]?.data)
    .filter((d: any) => d && (!action || d.action === action));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentAdmin.mockResolvedValue(staffActor);
  mocks.hasDL.mockResolvedValue(true);
  mocks.updateMany.mockResolvedValue({ count: 1 });
  mocks.paymentFindFirst.mockResolvedValue(null);
});

describe("S4: complete 36-pair matrix (ordinary bookings.manage holder)", () => {
  const allowedStaff = new Set([
    "pending->confirmed",
    "pending->cancelled",
    "confirmed->active",
    "confirmed->cancelled",
    "active->completed",
  ]);

  it("enforces every pair: legal transitions succeed, all others 400 with rejected-audit evidence", async () => {
    for (const from of STATUSES) {
      for (const to of STATUSES) {
        vi.clearAllMocks();
        mocks.getCurrentAdmin.mockResolvedValue(staffActor);
        mocks.hasDL.mockResolvedValue(true);
        mocks.updateMany.mockResolvedValue({ count: 1 });
        mocks.paymentFindFirst.mockResolvedValue(null);
        mocks.findUnique.mockResolvedValue(bookingFixture(from));

        const res = await PATCH(patchReq(to), ctx);
        const key = `${from}->${to}`;
        if (allowedStaff.has(key)) {
          expect(res.status, key).toBe(200);
        } else {
          expect(res.status, key).toBe(400);
          expect(mocks.update, key).not.toHaveBeenCalled();
          expect(mocks.updateMany, key).not.toHaveBeenCalled();
          const rejected = auditCreates("BOOKING_TRANSITION_REJECTED");
          expect(rejected.length, key).toBe(1);
          expect(rejected[0].after_state.requestedStatus, key).toBe(to);
          expect(rejected[0].before_state.status, key).toBe(from);
        }
      }
    }
  });
});

describe("S4: Superadmin override (D4)", () => {
  it("active -> cancelled: ordinary holder rejected+audit-logged; Superadmin accepted", async () => {
    mocks.findUnique.mockResolvedValue(bookingFixture("active"));
    expect((await PATCH(patchReq("cancelled"), ctx)).status).toBe(400);
    expect(auditCreates("BOOKING_TRANSITION_REJECTED")).toHaveLength(1);
    expect(mocks.cancellationUpsert).not.toHaveBeenCalled();

    vi.clearAllMocks();
    mocks.getCurrentAdmin.mockResolvedValue(superActor);
    mocks.findUnique.mockResolvedValue(bookingFixture("active"));
    expect((await PATCH(patchReq("cancelled"), ctx)).status).toBe(200);
    expect(mocks.cancellationUpsert).toHaveBeenCalledTimes(1);
  });

  it("pending -> completed via Superadmin override succeeds with override marker in AuditLog", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(superActor);
    mocks.findUnique.mockResolvedValue(bookingFixture("pending"));
    expect((await PATCH(patchReq("completed"), ctx)).status).toBe(200);
    const changed = auditCreates("BOOKING_STATUS_CHANGED");
    expect(changed).toHaveLength(1);
    expect(changed[0].after_state.override).toBe(true);
  });

  it("terminal origins can never be overridden (Superadmin still rejected + audit-logged)", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(superActor);
    for (const from of ["completed", "cancelled", "expired"]) {
      vi.clearAllMocks();
      mocks.getCurrentAdmin.mockResolvedValue(superActor);
      mocks.findUnique.mockResolvedValue(bookingFixture(from));
      expect((await PATCH(patchReq("confirmed"), ctx)).status, from).toBe(400);
      const rejected = auditCreates("BOOKING_TRANSITION_REJECTED");
      expect(rejected, from).toHaveLength(1);
      expect(rejected[0].after_state.overrideAttempted, from).toBe(true);
      expect(mocks.update, from).not.toHaveBeenCalled();
    }
  });

  it("backwards, pending->active, and any ->expired are rejected even for Superadmin", async () => {
    const cases: Array<[string, string]> = [
      ["active", "confirmed"],
      ["pending", "active"],
      ["pending", "expired"],
      ["confirmed", "expired"],
    ];
    for (const [from, to] of cases) {
      vi.clearAllMocks();
      mocks.getCurrentAdmin.mockResolvedValue(superActor);
      mocks.hasDL.mockResolvedValue(true);
      mocks.findUnique.mockResolvedValue(bookingFixture(from));
      expect((await PATCH(patchReq(to), ctx)).status, `${from}->${to}`).toBe(400);
      expect(auditCreates("BOOKING_TRANSITION_REJECTED"), `${from}->${to}`).toHaveLength(1);
    }
    // pending -> active must be rejected at the matrix gate, before KYC.
    expect(mocks.hasDL).not.toHaveBeenCalled();
  });
});

describe("S4: reason requirement (Q19 boundary)", () => {
  it("9-character reason → 400, no transaction writes", async () => {
    mocks.findUnique.mockResolvedValue(bookingFixture("pending"));
    const res = await PATCH(patchReq("confirmed", { notes: "123456789" }), ctx);
    expect(res.status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("exactly 10-character reason → accepted", async () => {
    mocks.findUnique.mockResolvedValue(bookingFixture("pending"));
    const res = await PATCH(patchReq("confirmed", { notes: "1234567890" }), ctx);
    expect(res.status).toBe(200);
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });
  it("missing reason → 400", async () => {
    mocks.findUnique.mockResolvedValue(bookingFixture("pending"));
    const res = await PATCH(patchReq("confirmed", { notes: undefined }), ctx);
    expect(res.status).toBe(400);
  });
});

describe("S4: handover KYC/payment gates (never bypassed)", () => {
  it("DL verification failure blocks handover with zero trip/payment/status writes", async () => {
    mocks.hasDL.mockResolvedValue(false);
    mocks.findUnique.mockResolvedValue(bookingFixture("confirmed"));
    expect((await PATCH(patchReq("active"), ctx)).status).toBe(400);
    // DL helper receives the transaction client (in-tx check).
    expect(mocks.hasDL).toHaveBeenCalledTimes(1);
    const dlCalls = mocks.hasDL.mock.calls as any[];
    expect(dlCalls[0][0]).toBe(42);
    expect(dlCalls[0][1]?.booking?.updateMany).toBeTypeOf("function");
    expect(mocks.tripUpsert).not.toHaveBeenCalled();
    expect(mocks.paymentCreate).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("customer_id=null is blocked explicitly (DL check not skipped, helper not called)", async () => {
    mocks.findUnique.mockResolvedValue(bookingFixture("confirmed", { customer_id: null }));
    expect((await PATCH(patchReq("active"), ctx)).status).toBe(400);
    expect(mocks.hasDL).not.toHaveBeenCalled();
    expect(mocks.tripUpsert).not.toHaveBeenCalled();
  });

  it("payment failure blocks handover: unpaid booking without payment payload → 400, no trip write", async () => {
    mocks.hasDL.mockResolvedValue(true);
    mocks.findUnique.mockResolvedValue(bookingFixture("confirmed", { payments: [] }));
    const res = await PATCH(
      patchReq("active", { paymentAmount: undefined, paymentMethod: undefined, paymentRef: undefined }),
      ctx
    );
    expect(res.status).toBe(400);
    expect(mocks.tripUpsert).not.toHaveBeenCalled();
    expect(mocks.paymentCreate).not.toHaveBeenCalled();
  });

  it("handover with exact payment collection succeeds and records payment in-tx", async () => {
    mocks.hasDL.mockResolvedValue(true);
    mocks.findUnique.mockResolvedValue(bookingFixture("confirmed", { payments: [] }));
    const res = await PATCH(
      patchReq("active", { paymentAmount: 1000, paymentMethod: "cash", paymentRef: "REF123" }),
      ctx
    );
    expect(res.status).toBe(200);
    expect(mocks.paymentCreate).toHaveBeenCalledTimes(1);
    expect(mocks.tripUpsert).toHaveBeenCalledTimes(1);
  });

  it("concurrent claim failure (updateMany count 0) → 409, state unchanged by this request", async () => {
    mocks.hasDL.mockResolvedValue(true);
    mocks.updateMany.mockResolvedValue({ count: 0 });
    mocks.findUnique.mockResolvedValue(bookingFixture("confirmed"));
    expect((await PATCH(patchReq("active"), ctx)).status).toBe(409);
  });

  it("lock is mandatory: $queryRaw FOR UPDATE invoked inside the transaction", async () => {
    mocks.findUnique.mockResolvedValue(bookingFixture("pending"));
    await PATCH(patchReq("confirmed"), ctx);
    expect(mocks.queryRaw).toHaveBeenCalledTimes(1);
  });
});
