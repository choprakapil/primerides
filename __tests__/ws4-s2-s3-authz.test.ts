import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

/**
 * WS4 S2+S3 — admin API authorization (D1/D2/D3-gate/M01).
 * Fully mocked: Prisma, session resolution, filesystem, and Razorpay are
 * stubbed; the real hasAdminPermission + permission registry are exercised
 * via partial mock of @/server/auth/rbac. No DB/network/filesystem writes.
 */
const mocks = vi.hoisted(() => ({
  getCurrentAdmin: vi.fn(),
  auditCount: vi.fn(async () => 0),
  auditFindMany: vi.fn(async () => []),
  leadFindMany: vi.fn(async () => []),
  leadCount: vi.fn(async () => 0),
  leadUpdate: vi.fn(async () => ({ id: 1, status: "contacted" })),
  paymentFindMany: vi.fn(async () => []),
  bookingFindMany: vi.fn(async () => []),
  mkdir: vi.fn(async () => undefined),
  writeFile: vi.fn(async () => undefined),
  createRazorpayRefund: vi.fn(async () => ({})),
}));

vi.mock("@/server/db/client", () => ({
  prisma: {
    auditLog: { count: mocks.auditCount, findMany: mocks.auditFindMany, groupBy: vi.fn(async () => []) },
    contactLead: { findMany: mocks.leadFindMany, count: mocks.leadCount, update: mocks.leadUpdate },
    payment: { findMany: mocks.paymentFindMany },
    booking: { findMany: mocks.bookingFindMany, findUnique: vi.fn(async () => null) },
  },
}));

vi.mock("@/server/auth/rbac", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return { ...actual, getCurrentAdmin: mocks.getCurrentAdmin };
});

vi.mock("@/server/payments/razorpay", () => ({
  createRazorpayRefund: mocks.createRazorpayRefund,
}));

vi.mock("fs/promises", () => ({
  default: { mkdir: mocks.mkdir, writeFile: mocks.writeFile },
  mkdir: mocks.mkdir,
  writeFile: mocks.writeFile,
}));

import { GET as auditGET } from "@/app/api/v1/admin/audit/route";
import { GET as leadsGET, PATCH as leadsPATCH } from "@/app/api/v1/admin/leads/route";
import { GET as revenueGET } from "@/app/api/v1/admin/dashboard/revenue/route";
import { POST as uploadPOST } from "@/app/api/v1/admin/upload/route";
import { POST as refundPOST } from "@/app/api/v1/admin/bookings/[id]/refund/route";

const asAdmin = (permissions: string[], role = "staff") => ({
  id: 7,
  username: "tester",
  email: "tester@example.com",
  name: "Tester",
  role,
  permissions,
  isActive: true,
});
const superadmin = () => asAdmin([], "superadmin");

const req = (path: string, init?: any) =>
  new NextRequest(`http://localhost:3000${path}`, init);

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07]);
function uploadReq(folder?: string) {
  const fd = new FormData();
  if (folder !== undefined) fd.append("folder", folder);
  fd.append("file", new File([PNG_BYTES], "test.png", { type: "image/png" }));
  return req("/api/v1/admin/upload", { method: "POST", body: fd });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auditCount.mockResolvedValue(0);
  mocks.auditFindMany.mockResolvedValue([]);
  mocks.leadFindMany.mockResolvedValue([]);
  mocks.leadCount.mockResolvedValue(0);
  mocks.leadUpdate.mockResolvedValue({ id: 1, status: "contacted" });
  mocks.paymentFindMany.mockResolvedValue([]);
  mocks.bookingFindMany.mockResolvedValue([]);
  mocks.mkdir.mockResolvedValue(undefined);
  mocks.writeFile.mockResolvedValue(undefined);
});

describe("S2: audit API requires audit.view (D1)", () => {
  it("unauthenticated → 401", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(null);
    expect((await auditGET(req("/api/v1/admin/audit"))).status).toBe(401);
  });
  it("staff without audit.view → 403, no data query", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["fleet.manage"]));
    expect((await auditGET(req("/api/v1/admin/audit"))).status).toBe(403);
    expect(mocks.auditFindMany).not.toHaveBeenCalled();
  });
  it("staff with audit.view → 200; superadmin bypass → 200", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["audit.view"]));
    expect((await auditGET(req("/api/v1/admin/audit"))).status).toBe(200);
    mocks.getCurrentAdmin.mockResolvedValue(superadmin());
    expect((await auditGET(req("/api/v1/admin/audit"))).status).toBe(200);
  });
});

describe("S2: leads API requires leads.manage", () => {
  it("GET: staff without leads.manage → 403; with it → 200; superadmin → 200; anon → 401", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(null);
    expect((await leadsGET(req("/api/v1/admin/leads"))).status).toBe(401);
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["fleet.manage"]));
    expect((await leadsGET(req("/api/v1/admin/leads"))).status).toBe(403);
    expect(mocks.leadFindMany).not.toHaveBeenCalled();
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["leads.manage"]));
    expect((await leadsGET(req("/api/v1/admin/leads"))).status).toBe(200);
    mocks.getCurrentAdmin.mockResolvedValue(superadmin());
    expect((await leadsGET(req("/api/v1/admin/leads"))).status).toBe(200);
  });
  it("PATCH: staff without leads.manage → 403 and no update; with it → 200", async () => {
    const patchReq = () =>
      req("/api/v1/admin/leads", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: 1, status: "contacted" }),
      });
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["bookings.manage"]));
    expect((await leadsPATCH(patchReq())).status).toBe(403);
    expect(mocks.leadUpdate).not.toHaveBeenCalled();
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["leads.manage"]));
    expect((await leadsPATCH(patchReq())).status).toBe(200);
    expect(mocks.leadUpdate).toHaveBeenCalledTimes(1);
  });
});

describe("S2: revenue API requires payments.view", () => {
  it("anon → 401; staff without payments.view → 403; with it → 200; superadmin → 200", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(null);
    expect((await revenueGET(req("/api/v1/admin/dashboard/revenue"))).status).toBe(401);
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["fleet.manage"]));
    expect((await revenueGET(req("/api/v1/admin/dashboard/revenue"))).status).toBe(403);
    expect(mocks.paymentFindMany).not.toHaveBeenCalled();
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["payments.view"]));
    expect((await revenueGET(req("/api/v1/admin/dashboard/revenue"))).status).toBe(200);
    mocks.getCurrentAdmin.mockResolvedValue(superadmin());
    expect((await revenueGET(req("/api/v1/admin/dashboard/revenue"))).status).toBe(200);
  });
});

describe("S2: upload folder mapping (D2)", () => {
  it("unauthenticated → 401 and zero filesystem writes", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(null);
    expect((await uploadPOST(uploadReq("cars"))).status).toBe(401);
    expect(mocks.mkdir).not.toHaveBeenCalled();
    expect(mocks.writeFile).not.toHaveBeenCalled();
  });
  it("unknown folder → 400 and zero filesystem writes (even with both permissions)", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["fleet.manage", "content.manage"]));
    expect((await uploadPOST(uploadReq("secrets"))).status).toBe(400);
    expect(mocks.mkdir).not.toHaveBeenCalled();
    expect(mocks.writeFile).not.toHaveBeenCalled();
  });
  it("cars requires fleet.manage: content-only → 403 no writes; fleet → 201 writes once", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["content.manage"]));
    expect((await uploadPOST(uploadReq("cars"))).status).toBe(403);
    expect(mocks.writeFile).not.toHaveBeenCalled();
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["fleet.manage"]));
    expect((await uploadPOST(uploadReq("cars"))).status).toBe(201);
    expect(mocks.writeFile).toHaveBeenCalledTimes(1);
  });
  it("blogs/banner folders require content.manage: fleet-only → 403; content → 201", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["fleet.manage"]));
    expect((await uploadPOST(uploadReq("blogs"))).status).toBe(403);
    expect(mocks.writeFile).not.toHaveBeenCalled();
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["content.manage"]));
    expect((await uploadPOST(uploadReq("banners"))).status).toBe(201);
    expect(mocks.writeFile).toHaveBeenCalledTimes(1);
  });
  it("superadmin bypass: any approved folder → 201", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(superadmin());
    expect((await uploadPOST(uploadReq("hero"))).status).toBe(201);
    expect(mocks.writeFile).toHaveBeenCalledTimes(1);
  });
  it("default folder (omitted) resolves to cars → fleet.manage required", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["content.manage"]));
    expect((await uploadPOST(uploadReq(undefined))).status).toBe(403);
    expect(mocks.writeFile).not.toHaveBeenCalled();
  });
});

describe("S3: refund endpoint requires PAYMENTS_MANAGE (authz only)", () => {
  const refundReq = () =>
    refundPOST(req("/api/v1/admin/bookings/not-a-number/refund", { method: "POST" }), {
      params: Promise.resolve({ id: "not-a-number" }),
    });

  it("unauthenticated → 401", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(null);
    expect((await refundReq()).status).toBe(401);
  });
  it("staff with only BOOKINGS_MANAGE → 403 (old key no longer sufficient)", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["bookings.manage"]));
    expect((await refundReq()).status).toBe(403);
    expect(mocks.createRazorpayRefund).not.toHaveBeenCalled();
  });
  it("staff with PAYMENTS_MANAGE passes the gate (400 on invalid id proves past authz, no gateway call)", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["payments.manage"]));
    expect((await refundReq()).status).toBe(400);
    expect(mocks.createRazorpayRefund).not.toHaveBeenCalled();
  });
  it("superadmin bypass → passes gate (400 on invalid id, not 403)", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(superadmin());
    expect((await refundReq()).status).toBe(400);
  });
});
