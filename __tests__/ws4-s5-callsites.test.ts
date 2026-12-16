import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

/**
 * WS4 S5-B/C — migrated handlers pass the explicit `req` into the session
 * resolvers (P1-SUP-003). Spot-contract tests on one admin + one customer
 * route; full 60-site migration verified by static recount (0 remaining
 * no-argument calls in src/app/api) — see PHASE_2E/2F records.
 */
const mocks = vi.hoisted(() => ({
  getCurrentAdmin: vi.fn(),
  getCurrentCustomer: vi.fn(),
  adminFindFirst: vi.fn(async () => null),
  adminCreate: vi.fn(async ({ data }: any) => ({ id: 99, ...data })),
  auditCreate: vi.fn(async () => ({})),
  deviceFindFirst: vi.fn(async () => null),
  deviceCreate: vi.fn(async () => ({})),
  deviceUpdate: vi.fn(async () => ({})),
}));

vi.mock("@/server/db/client", () => ({
  prisma: {
    adminUser: { findFirst: mocks.adminFindFirst, create: mocks.adminCreate },
    auditLog: { create: mocks.auditCreate },
    userDevice: { findFirst: mocks.deviceFindFirst, create: mocks.deviceCreate, update: mocks.deviceUpdate },
    $transaction: async (cb: any) =>
      cb({ adminUser: { create: mocks.adminCreate }, auditLog: { create: mocks.auditCreate } }),
  },
}));

vi.mock("@/server/auth/rbac", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return { ...actual, getCurrentAdmin: mocks.getCurrentAdmin };
});

vi.mock("@/server/auth/customer", () => ({ getCurrentCustomer: mocks.getCurrentCustomer }));
vi.mock("@/server/auth/passwords", () => ({ hashPassword: vi.fn(async () => "hashed") }));

import { POST as staffPOST } from "@/app/api/v1/admin/staff/route";
import { POST as devicePOST } from "@/app/api/v1/customer/device/route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.adminFindFirst.mockResolvedValue(null);
  mocks.adminCreate.mockImplementation(async ({ data }: any) => ({ id: 99, ...data }));
  mocks.deviceFindFirst.mockResolvedValue(null);
});

describe("S5-B: admin handler forwards req", () => {
  it("staff POST passes the exact NextRequest to getCurrentAdmin", async () => {
    mocks.getCurrentAdmin.mockResolvedValue({
      id: 1, username: "root", email: "r@x.io", name: "Root",
      role: "superadmin", permissions: [], isActive: true,
    });
    const req = new NextRequest("http://localhost:3000/api/v1/admin/staff", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "S", email: "s@x.io", username: "s1", password: "password-123",
        permissions: ["fleet.manage"],
      }),
    });
    const res = await staffPOST(req);
    expect(res.status).toBe(201);
    expect(mocks.getCurrentAdmin).toHaveBeenCalledTimes(1);
    expect(mocks.getCurrentAdmin.mock.calls[0][0]).toBe(req);
  });
});

describe("S5-C: customer handler forwards req", () => {
  it("device POST passes the exact NextRequest to getCurrentCustomer", async () => {
    mocks.getCurrentCustomer.mockResolvedValue({ id: 9 });
    const req = new NextRequest("http://localhost:3000/api/v1/customer/device", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fcmToken: "device-token-1", deviceType: "android" }),
    });
    const res = await devicePOST(req);
    expect(res.status).toBe(200);
    expect(mocks.getCurrentCustomer).toHaveBeenCalledTimes(1);
    expect(mocks.getCurrentCustomer.mock.calls[0][0]).toBe(req);
  });

  it("unauthenticated customer still gets 401 (existing behavior preserved)", async () => {
    mocks.getCurrentCustomer.mockResolvedValue(null);
    const req = new NextRequest("http://localhost:3000/api/v1/customer/device", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fcmToken: "device-token-1" }),
    });
    expect((await devicePOST(req)).status).toBe(401);
    expect(mocks.deviceCreate).not.toHaveBeenCalled();
  });
});
