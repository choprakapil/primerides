import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * WS4 S5-A — trusted request-context policy (P1-SUP-003).
 * Real resolvers (rbac.getCurrentAdmin / customer.getCurrentCustomer) with
 * mocked JWT verification + Prisma. All cases run OUTSIDE any Next.js
 * AsyncLocalStorage context, proving explicit-req resolution works.
 * Forwarded headers (X-Forwarded-* and Host) must never yield an identity.
 */
const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  adminFindUnique: vi.fn(),
  customerFindUnique: vi.fn(),
}));

vi.mock("@/server/auth/jwt", () => ({ verifyAccessToken: mocks.verifyAccessToken }));

vi.mock("@/server/db/client", () => ({
  prisma: {
    adminUser: { findUnique: mocks.adminFindUnique },
    customerUser: { findUnique: mocks.customerFindUnique },
  },
}));

import { getCurrentAdmin } from "@/server/auth/rbac";
import { getCurrentCustomer } from "@/server/auth/customer";
import { extractBearerToken, extractCookieToken } from "@/server/auth/request-context";

function fakeReq(headersMap: Record<string, string> = {}, cookiesMap: Record<string, string> = {}) {
  return {
    headers: {
      get: (name: string) => headersMap[name.toLowerCase()] ?? null,
    },
    cookies: {
      get: (name: string) => (cookiesMap[name] ? { value: cookiesMap[name] } : undefined),
    },
  } as any;
}

const SPOOFED = {
  "x-forwarded-for": "203.0.113.99",
  "x-forwarded-proto": "https",
  "x-forwarded-host": "evil.example.com",
  host: "evil.example.com",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.verifyAccessToken.mockImplementation(async (token: string) => {
    if (token === "good-admin-token") return { id: 7, type: "admin" };
    if (token === "good-customer-token") return { id: 9, type: "customer" };
    return null;
  });
  mocks.adminFindUnique.mockResolvedValue({
    id: 7, username: "root", email: "r@x.io", name: "Root",
    role: "superadmin", permissions: [], is_active: true,
  });
  mocks.customerFindUnique.mockResolvedValue({
    id: 9, full_name: "Test User", phone: "9999999999", email: null,
    avatar_url: null, is_verified: true, created_at: new Date(),
  });
});

describe("S5-A: admin resolver trusted-context policy", () => {
  it("resolves from Bearer even with spoofed forwarded headers present", async () => {
    const req = fakeReq({ authorization: "Bearer good-admin-token", ...SPOOFED });
    const admin = await getCurrentAdmin(req);
    expect(admin?.id).toBe(7);
    expect(mocks.verifyAccessToken).toHaveBeenCalledWith("good-admin-token");
  });

  it("forwarded headers alone never authenticate (no Bearer, no cookie)", async () => {
    const req = fakeReq({ ...SPOOFED, "x-forwarded-for": "1.1.1.1, 2.2.2.2, 3.3.3.3" });
    expect(await getCurrentAdmin(req)).toBeNull();
  });

  it("resolves from cookie with spoofed proto/host present", async () => {
    const req = fakeReq({ ...SPOOFED }, { primerides_admin_token: "good-admin-token" });
    expect((await getCurrentAdmin(req))?.id).toBe(7);
  });

  it("malformed Authorization (non-Bearer scheme) fails safely to null", async () => {
    const req = fakeReq({ authorization: "Token good-admin-token", ...SPOOFED });
    expect(await getCurrentAdmin(req)).toBeNull();
  });
});

describe("S5-A: customer resolver trusted-context policy", () => {
  it("resolves from Bearer even with spoofed forwarded headers present", async () => {
    const req = fakeReq({ authorization: "Bearer good-customer-token", ...SPOOFED });
    expect((await getCurrentCustomer(req))?.id).toBe(9);
  });

  it("forwarded headers alone never authenticate (incl. multi-value XFF chain)", async () => {
    const req = fakeReq({ ...SPOOFED, "x-forwarded-for": "1.1.1.1, 2.2.2.2" });
    expect(await getCurrentCustomer(req)).toBeNull();
  });

  it("resolves from cookie; missing headers object handled safely", async () => {
    const req = fakeReq({}, { primerides_customer_token: "good-customer-token" });
    expect((await getCurrentCustomer(req))?.id).toBe(9);
    expect(await getCurrentCustomer({} as any)).toBeNull();
    expect(await getCurrentCustomer({ headers: {} } as any)).toBeNull();
  });
});

describe("S5-A: shared extraction helpers", () => {
  it("extractBearerToken ignores forwarded headers entirely", () => {
    expect(extractBearerToken(fakeReq({ ...SPOOFED }))).toBeUndefined();
    expect(extractBearerToken(fakeReq({ authorization: "Bearer abc" }))).toBe("abc");
    expect(extractBearerToken(fakeReq({ authorization: "Bearer " }))).toBeUndefined();
    expect(extractBearerToken(undefined)).toBeUndefined();
  });

  it("extractCookieToken reads only the named cookie", () => {
    const req = fakeReq({}, { primerides_admin_token: "tok", other: "nope" });
    expect(extractCookieToken(req, "primerides_admin_token")).toBe("tok");
    expect(extractCookieToken(req, "primerides_customer_token")).toBeUndefined();
    expect(extractCookieToken(undefined, "primerides_admin_token")).toBeUndefined();
  });
});
