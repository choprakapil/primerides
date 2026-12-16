import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

/**
 * WS4 S1 (D1/D6) — permission registry + staff whitelist.
 * Fully mocked: Prisma and current-admin resolution are stubbed; the real
 * ADMIN_PERMISSIONS / ALL_PERMISSIONS / hasAdminPermission / whitelist helper
 * from rbac.ts are exercised via partial mock. No database connection.
 */
const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  create: vi.fn(),
  auditCreate: vi.fn(),
  getCurrentAdmin: vi.fn(),
}));

vi.mock("@/server/db/client", () => ({
  prisma: {
    adminUser: { findFirst: mocks.findFirst, create: mocks.create },
    auditLog: { create: mocks.auditCreate },
    $transaction: async (cb: any) =>
      cb({ adminUser: { create: mocks.create }, auditLog: { create: mocks.auditCreate } }),
  },
}));

vi.mock("@/server/auth/rbac", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return { ...actual, getCurrentAdmin: mocks.getCurrentAdmin };
});

vi.mock("@/server/auth/passwords", () => ({
  hashPassword: vi.fn(async () => "hashed-test-password"),
}));

import { POST } from "@/app/api/v1/admin/staff/route";
import {
  ADMIN_PERMISSIONS,
  ALL_PERMISSIONS,
  findUnknownPermissions,
  hasAdminPermission,
} from "@/server/auth/rbac";

const EXISTING_13 = [
  "fleet.manage",
  "bookings.manage",
  "bookings.view",
  "documents.manage",
  "leads.manage",
  "content.manage",
  "pricing.manage",
  "admins.manage",
  "customers.view",
  "payments.view",
  "payments.manage",
  "coupons.view",
  "coupons.manage",
];

function staffRequest(body: Record<string, unknown>) {
  return new NextRequest("http://localhost:3000/api/v1/admin/staff", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const baseBody = {
  name: "Test Staff",
  email: "staff@example.com",
  username: "teststaff",
  password: "temporary-password-123",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentAdmin.mockResolvedValue({
    id: 1,
    username: "root",
    email: "root@example.com",
    name: "Root",
    role: "superadmin",
    permissions: [],
    isActive: true,
  });
  mocks.findFirst.mockResolvedValue(null);
  mocks.create.mockImplementation(async ({ data }: any) => ({ id: 99, ...data }));
  mocks.auditCreate.mockResolvedValue({});
});

describe("WS4 S1-A: permission registry (D1)", () => {
  it("registers audit.view and preserves all 13 existing keys unchanged", () => {
    expect(ADMIN_PERMISSIONS.AUDIT_VIEW).toBe("audit.view");
    for (const key of EXISTING_13) {
      expect(Object.values(ADMIN_PERMISSIONS)).toContain(key);
    }
    expect(Object.values(ADMIN_PERMISSIONS)).toHaveLength(14);
  });

  it("ALL_PERMISSIONS catalog covers every registered key exactly once", () => {
    const catalogKeys = ALL_PERMISSIONS.map((p) => p.key).sort();
    expect(catalogKeys).toEqual([...Object.values(ADMIN_PERMISSIONS)].sort());
    expect(ALL_PERMISSIONS.find((p) => p.key === "audit.view")?.label).toBeTruthy();
  });

  it("findUnknownPermissions accepts every recognized permission", () => {
    expect(findUnknownPermissions(Object.values(ADMIN_PERMISSIONS))).toEqual([]);
    expect(findUnknownPermissions([])).toEqual([]);
  });

  it("findUnknownPermissions flags unknown and non-string entries", () => {
    expect(findUnknownPermissions(["fleet.manage", "bogus.key"])).toEqual(["bogus.key"]);
    expect(findUnknownPermissions([123, null])).toEqual(["123", "null"]);
  });

  it("hasAdminPermission: superadmin bypass unchanged; staff checks exact membership", () => {
    expect(hasAdminPermission({ role: "superadmin", permissions: [] }, ADMIN_PERMISSIONS.AUDIT_VIEW)).toBe(true);
    expect(hasAdminPermission({ role: "staff", permissions: ["audit.view"] }, ADMIN_PERMISSIONS.AUDIT_VIEW)).toBe(true);
    expect(hasAdminPermission({ role: "staff", permissions: ["fleet.manage"] }, ADMIN_PERMISSIONS.AUDIT_VIEW)).toBe(false);
    // Pre-existing wildcard behavior preserved (out of S1 scope to change).
    expect(hasAdminPermission({ role: "staff", permissions: ["*"] }, ADMIN_PERMISSIONS.AUDIT_VIEW)).toBe(true);
  });
});

describe("WS4 S1-B: staff create whitelist (D6)", () => {
  it("accepts every recognized permission including audit.view", async () => {
    const res = await POST(
      staffRequest({ ...baseBody, permissions: Object.values(ADMIN_PERMISSIONS) })
    );
    expect(res.status).toBe(201);
    expect(mocks.create).toHaveBeenCalledTimes(1);
    const arg = mocks.create.mock.calls[0][0];
    expect(arg.data.permissions).toContain("audit.view");
    expect(arg.data.permissions).toHaveLength(14);
  });

  it("rejects an unknown permission with HTTP 400 and persists nothing", async () => {
    const res = await POST(staffRequest({ ...baseBody, permissions: ["bogus.key"] }));
    expect(res.status).toBe(400);
    expect(await res.text()).toContain("Unknown permission");
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects mixed valid/invalid arrays with HTTP 400 and persists nothing", async () => {
    const res = await POST(
      staffRequest({ ...baseBody, permissions: ["fleet.manage", "audit.view", "bogus.key"] })
    );
    expect(res.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("preserves existing behavior: omitted permissions → staff created with []", async () => {
    const res = await POST(staffRequest({ ...baseBody }));
    expect(res.status).toBe(201);
    expect(mocks.create.mock.calls[0][0].data.permissions).toEqual([]);
  });

  it("preserves existing fallback: non-array permissions → [] (no rejection)", async () => {
    const res = await POST(staffRequest({ ...baseBody, permissions: "fleet.manage" }));
    expect(res.status).toBe(201);
    expect(mocks.create.mock.calls[0][0].data.permissions).toEqual([]);
  });

  it("unauthenticated caller is still rejected before any write", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(null);
    const res = await POST(staffRequest({ ...baseBody, permissions: ["fleet.manage"] }));
    expect(res.status).toBe(401);
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
