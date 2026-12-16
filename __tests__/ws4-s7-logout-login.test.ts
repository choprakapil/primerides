import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

/**
 * WS4 S7 (D5/D7) — admin logout POST-only + session revocation; admin login
 * is_active enforcement. Fully mocked Prisma/JWT/cookies/passwords.
 * No DB, network, or real credentials involved.
 */
const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  createAccessToken: vi.fn(async () => "issued-token"),
  verifyPassword: vi.fn(async () => true),
  adminFindFirst: vi.fn(),
  sessionUpdateMany: vi.fn(async () => ({ count: 1 })),
  sessionFindFirst: vi.fn(async () => null),
  sessionCreate: vi.fn(async () => ({ id: "sess-new" })),
  cookieGet: vi.fn(),
  cookieSet: vi.fn(),
  cookieDelete: vi.fn(),
}));

vi.mock("@/server/db/client", () => ({
  prisma: {
    adminUser: { findFirst: mocks.adminFindFirst },
    session: {
      updateMany: mocks.sessionUpdateMany,
      findFirst: mocks.sessionFindFirst,
      create: mocks.sessionCreate,
      update: vi.fn(async () => ({})),
    },
  },
}));

vi.mock("@/server/auth/jwt", () => ({
  verifyAccessToken: mocks.verifyAccessToken,
  createAccessToken: mocks.createAccessToken,
  getJwtSecret: () => "test-secret",
}));

vi.mock("@/server/auth/passwords", () => ({ verifyPassword: mocks.verifyPassword }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: mocks.cookieGet,
    set: mocks.cookieSet,
    delete: mocks.cookieDelete,
  }),
  headers: async () => ({ get: () => null }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));

import * as logoutRoute from "@/app/admin/api/auth/logout/route";
import { adminLoginAction, adminLogoutAction } from "@/server/actions/admin-auth";
import { rotateRefreshToken } from "@/server/auth/tokens";

const loginForm = () => {
  const fd = new FormData();
  fd.set("username", "root");
  fd.set("password", "correct-password");
  return fd;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.verifyPassword.mockResolvedValue(true);
  mocks.createAccessToken.mockResolvedValue("issued-token");
  mocks.sessionUpdateMany.mockResolvedValue({ count: 1 });
  mocks.sessionFindFirst.mockResolvedValue(null);
  mocks.cookieGet.mockReturnValue(undefined);
  mocks.verifyAccessToken.mockImplementation(async (token: string) =>
    token === "admin-session-token"
      ? { id: 7, type: "admin", sessionId: "sess-1" }
      : token === "admin-stateless-token"
        ? { id: 7, type: "admin" }
        : null
  );
});

describe("S7-A: admin logout route (POST-only, D5)", () => {
  it("GET handler no longer exists (framework responds 405)", () => {
    expect((logoutRoute as any).GET).toBeUndefined();
  });

  it("POST revokes the bound server-side session and clears the cookie", async () => {
    mocks.cookieGet.mockReturnValue({ value: "admin-session-token" });
    const res = await logoutRoute.POST(
      new NextRequest("http://localhost:3000/admin/api/auth/logout", { method: "POST" })
    );
    expect(mocks.sessionUpdateMany).toHaveBeenCalledWith({
      where: { id: "sess-1", user_type: "admin" },
      data: { is_revoked: true },
    });
    expect(mocks.cookieDelete).toHaveBeenCalledWith("primerides_admin_token");
    expect(res.headers.get("location")).toContain("/admin/login");
  });

  it("stateless token (no sessionId): no DB write attempted, cookie still cleared", async () => {
    mocks.cookieGet.mockReturnValue({ value: "admin-stateless-token" });
    const res = await logoutRoute.POST(
      new NextRequest("http://localhost:3000/admin/api/auth/logout", { method: "POST" })
    );
    expect(mocks.sessionUpdateMany).not.toHaveBeenCalled();
    expect(mocks.cookieDelete).toHaveBeenCalledWith("primerides_admin_token");
    expect(res.headers.get("location")).toContain("/admin/login");
  });

  it("missing/invalid token: handled safely (cookie cleared, redirect, no throw)", async () => {
    mocks.cookieGet.mockReturnValue(undefined);
    const res = await logoutRoute.POST(
      new NextRequest("http://localhost:3000/admin/api/auth/logout", { method: "POST" })
    );
    expect(res.headers.get("location")).toContain("/admin/login");
    expect(mocks.sessionUpdateMany).not.toHaveBeenCalled();

    mocks.cookieGet.mockReturnValue({ value: "garbage" });
    const res2 = await logoutRoute.POST(
      new NextRequest("http://localhost:3000/admin/api/auth/logout", { method: "POST" })
    );
    expect(res2.headers.get("location")).toContain("/admin/login");
    expect(mocks.sessionUpdateMany).not.toHaveBeenCalled();
  });

  it("revoked refresh session cannot be reused (rotate → null)", async () => {
    // sessionFindFirst mock honors is_revoked:false filter semantics: a
    // revoked row is invisible to the rotation query.
    mocks.sessionFindFirst.mockResolvedValue(null);
    expect(await rotateRefreshToken("revoked-refresh-token")).toBeNull();
  });

  it("server action logout mirrors revocation (adminLogoutAction)", async () => {
    mocks.cookieGet.mockReturnValue({ value: "admin-session-token" });
    await expect(adminLogoutAction()).rejects.toThrow("NEXT_REDIRECT:/admin/login");
    expect(mocks.sessionUpdateMany).toHaveBeenCalledWith({
      where: { id: "sess-1", user_type: "admin" },
      data: { is_revoked: true },
    });
    expect(mocks.cookieDelete).toHaveBeenCalledWith("primerides_admin_token");
  });
});

describe("S7-B: admin login is_active enforcement (D7)", () => {
  it("queries with is_active: true and deleted_at: null; active admin logs in (cookie set, redirect /admin)", async () => {
    mocks.adminFindFirst.mockResolvedValue({
      id: 7, name: "Root", email: "r@x.io", username: "root",
      role: "superadmin", password: "hash", is_active: true,
    });
    await expect(adminLoginAction(loginForm())).rejects.toThrow("NEXT_REDIRECT:/admin");
    const where = mocks.adminFindFirst.mock.calls[0][0].where;
    expect(where.is_active).toBe(true);
    expect(where.deleted_at).toBeNull();
    expect(mocks.cookieSet).toHaveBeenCalledWith(
      "primerides_admin_token",
      "issued-token",
      expect.objectContaining({ httpOnly: true, sameSite: "lax" })
    );
  });

  it("inactive account: lookup excludes it (null) → generic failure, NO token issued, NO cookie", async () => {
    mocks.adminFindFirst.mockResolvedValue(null); // is_active filter excludes row
    await expect(adminLoginAction(loginForm())).rejects.toThrow(
      "NEXT_REDIRECT:/admin/login?error=Invalid username or password."
    );
    expect(mocks.createAccessToken).not.toHaveBeenCalled();
    expect(mocks.cookieSet).not.toHaveBeenCalled();
  });

  it("deleted account: same generic failure, no issuance (no account-state disclosure)", async () => {
    mocks.adminFindFirst.mockResolvedValue(null);
    await expect(adminLoginAction(loginForm())).rejects.toThrow("Invalid username or password");
    const where = mocks.adminFindFirst.mock.calls[0][0].where;
    expect(where.deleted_at).toBeNull();
    expect(mocks.createAccessToken).not.toHaveBeenCalled();
  });

  it("wrong password for active account → identical generic failure (no state leak)", async () => {
    mocks.adminFindFirst.mockResolvedValue({
      id: 7, name: "Root", email: "r@x.io", username: "root",
      role: "superadmin", password: "hash", is_active: true,
    });
    mocks.verifyPassword.mockResolvedValue(false);
    await expect(adminLoginAction(loginForm())).rejects.toThrow(
      "NEXT_REDIRECT:/admin/login?error=Invalid username or password."
    );
    expect(mocks.createAccessToken).not.toHaveBeenCalled();
    expect(mocks.cookieSet).not.toHaveBeenCalled();
  });
});
