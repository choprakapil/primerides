import { describe, it, expect, vi, beforeEach } from "vitest";
import { createHash } from "node:crypto";
import { NextRequest } from "next/server";

/**
 * WS6 — Slice 6.1 reset-token security + Slice 6.2 blog XSS sanitization.
 * Mocked Prisma/notifications/cookies; real password-reset hashing +
 * sanitizer exercised. No DB/network.
 */
const RAW_TOKEN = "a".repeat(64);
const RAW_HASH = createHash("sha256").update(RAW_TOKEN).digest("hex");

const mocks = vi.hoisted(() => ({
  customerFindFirst: vi.fn(),
  customerUpdate: vi.fn(async () => ({})),
  tokenUpdateMany: vi.fn(async () => ({ count: 0 })),
  tokenCreate: vi.fn(async () => ({})),
  tokenFindUnique: vi.fn(),
  sessionUpdateMany: vi.fn(async () => ({ count: 0 })),
  notify: vi.fn(async () => undefined),
  hashPassword: vi.fn(async () => "argon2id-hash"),
  verifyAccessToken: vi.fn(async () => null),
}));

vi.mock("@/server/db/client", () => {
  const tx = {
    passwordResetToken: { updateMany: mocks.tokenUpdateMany },
    customerUser: { update: mocks.customerUpdate },
    session: { updateMany: mocks.sessionUpdateMany },
  };
  return {
    prisma: {
      customerUser: { findFirst: mocks.customerFindFirst, update: mocks.customerUpdate },
      passwordResetToken: {
        updateMany: mocks.tokenUpdateMany,
        create: mocks.tokenCreate,
        findUnique: mocks.tokenFindUnique,
      },
      session: { updateMany: mocks.sessionUpdateMany },
      $transaction: async (cb: any) => cb(tx),
    },
  };
});

vi.mock("@/server/notifications", () => ({ notifyPasswordReset: mocks.notify }));
vi.mock("@/server/auth/passwords", () => ({ hashPassword: mocks.hashPassword }));
vi.mock("@/server/auth/jwt", () => ({
  verifyAccessToken: mocks.verifyAccessToken,
  createAccessToken: vi.fn(async () => "tok"),
  getJwtSecret: () => "test-secret",
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: vi.fn(), delete: vi.fn() }),
  headers: async () => ({ get: () => null }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));

import {
  customerRequestPasswordResetAction,
  customerResetPasswordAction,
} from "@/server/actions/customer-auth";
import { sanitizeBlogHtml } from "@/server/utils/sanitize-html";
import { middleware } from "@/middleware";

const validRecord = (overrides: Record<string, any> = {}) => ({
  id: 5,
  user_id: 9,
  token_hash: RAW_HASH,
  used_at: null,
  expires_at: new Date(Date.now() + 30 * 60 * 1000),
  user: {
    id: 9, full_name: "Test User", email: "t@x.io", phone: "9999999999", deleted_at: null,
  },
  ...overrides,
});

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.hashPassword.mockResolvedValue("argon2id-hash");
  mocks.tokenUpdateMany.mockResolvedValue({ count: 1 });
  mocks.sessionUpdateMany.mockResolvedValue({ count: 0 });
  mocks.notify.mockResolvedValue(undefined);
});

describe("WS6.1: request reset — token only via notification channel, never redirect", () => {
  it("found customer: redirect has no token; notify receives the reset URL", async () => {
    mocks.customerFindFirst.mockResolvedValue({ id: 9, full_name: "Test", email: "t@x.io", phone: "9999999999" });
    mocks.tokenCreate.mockResolvedValue({});
    await expect(
      customerRequestPasswordResetAction(form({ identifier: "t@x.io" }))
    ).rejects.toThrow("NEXT_REDIRECT:/account/forgot-password?sent=true&identifier=t%40x.io");
    expect(mocks.notify).toHaveBeenCalledTimes(1);
    const notifyArg = (mocks.notify.mock.calls as any[])[0][0];
    expect(notifyArg.resetUrl).toContain("/account/reset-password?token=");
    expect(notifyArg.resetUrl).not.toContain("sent=true");
  });

  it("unknown identifier: identical sent redirect (no enumeration), no notify, no token", async () => {
    mocks.customerFindFirst.mockResolvedValue(null);
    await expect(
      customerRequestPasswordResetAction(form({ identifier: "nobody@x.io" }))
    ).rejects.toThrow("NEXT_REDIRECT:/account/forgot-password?sent=true&identifier=nobody%40x.io");
    expect(mocks.notify).not.toHaveBeenCalled();
    expect(mocks.tokenCreate).not.toHaveBeenCalled();
  });
});

describe("WS6.1: consume reset — single-use, atomic, race-safe", () => {
  const resetForm = (over: Record<string, string> = {}) =>
    form({ token: RAW_TOKEN, password: "new-password-1", confirmPassword: "new-password-1", ...over });

  it("valid token: consumed in tx, password updated, sessions revoked → login redirect", async () => {
    mocks.tokenFindUnique.mockResolvedValue(validRecord());
    await expect(customerResetPasswordAction(resetForm())).rejects.toThrow(
      "NEXT_REDIRECT:/account/login?success="
    );
    expect(mocks.tokenUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id: 5, used_at: null }) })
    );
    expect(mocks.customerUpdate).toHaveBeenCalledWith({
      where: { id: 9 },
      data: { password: "argon2id-hash" },
    });
    expect(mocks.sessionUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ user_id: 9, is_revoked: false }) })
    );
  });

  it("reused token: rejected before any password write", async () => {
    mocks.tokenFindUnique.mockResolvedValue(validRecord({ used_at: new Date() }));
    const err = await customerResetPasswordAction(resetForm()).catch((e: any) => e);
    expect(String(err?.message ?? err)).toContain("NEXT_REDIRECT:/account/forgot-password?error=");
    expect(String(err?.message ?? err)).not.toContain(RAW_TOKEN);
    expect(mocks.customerUpdate).not.toHaveBeenCalled();
  });

  it("expired token: rejected, no writes", async () => {
    mocks.tokenFindUnique.mockResolvedValue(
      validRecord({ expires_at: new Date(Date.now() - 1000) })
    );
    const err = await customerResetPasswordAction(resetForm()).catch((e: any) => e);
    expect(String(err?.message ?? err)).toContain("NEXT_REDIRECT:/account/forgot-password?error=");
    expect(mocks.customerUpdate).not.toHaveBeenCalled();
  });

  it("concurrent consumption (claim count 0): second request loses, password NOT updated", async () => {
    mocks.tokenFindUnique.mockResolvedValue(validRecord());
    mocks.tokenUpdateMany.mockResolvedValue({ count: 0 });
    const err = await customerResetPasswordAction(resetForm()).catch((e: any) => e);
    expect(String(err?.message ?? err)).toContain("already+been+used");
    expect(mocks.customerUpdate).not.toHaveBeenCalled();
  });

  it("password mismatch → 400 redirect WITHOUT token reflection", async () => {
    const err = await customerResetPasswordAction(
      resetForm({ confirmPassword: "different-1" })
    ).catch((e: any) => e);
    const msg = String(err?.message ?? err);
    expect(msg).toContain("NEXT_REDIRECT:/account/forgot-password?error=");
    expect(msg).not.toContain(RAW_TOKEN);
  });

  it("invalid-format token → generic failure, no token reflection", async () => {
    const err = await customerResetPasswordAction(resetForm({ token: "short" })).catch((e: any) => e);
    const msg = String(err?.message ?? err);
    expect(msg).toContain("NEXT_REDIRECT:/account/forgot-password?error=");
    expect(msg).not.toContain("short");
  });
});

describe("WS6.1: middleware allows recovery routes logged-out, still guards other /account pages", () => {
  it("forgot/reset-password pass through without a session cookie", async () => {
    for (const path of ["/account/forgot-password", "/account/reset-password?token=abc"]) {
      const res: any = await middleware(new NextRequest(`http://localhost:3000${path}`));
      expect(res.headers.get("location"), path).toBeNull();
    }
  });

  it("protected /account pages still redirect to login", async () => {
    const res: any = await middleware(new NextRequest("http://localhost:3000/account/bookings"));
    expect(res.headers.get("location")).toContain("/account/login");
  });
});

describe("WS6.2: blog HTML sanitizer", () => {
  it("strips script elements with their content", () => {
    expect(sanitizeBlogHtml("<p>Hi</p><script>alert(1)</script><p>Bye</p>")).toBe(
      "<p>Hi</p><p>Bye</p>"
    );
  });

  it("strips event handlers and javascript: URLs", () => {
    expect(sanitizeBlogHtml('<img src="x.png" onerror="alert(1)">')).toBe('<img src="x.png">');
    expect(sanitizeBlogHtml('<a href="javascript:alert(1)">click</a>')).toBe("<a>click</a>");
    expect(sanitizeBlogHtml('<p onclick="evil()">text</p>')).toBe("<p>text</p>");
  });

  it("drops SVG payloads entirely", () => {
    expect(sanitizeBlogHtml('<svg onload="alert(1)"><circle></circle></svg>ok')).toBe("ok");
  });

  it("preserves legitimate formatting and safe links", () => {
    const out = sanitizeBlogHtml(
      '<p>Text <strong class="x">bold</strong> <a href="https://example.com/page">link</a></p>'
    );
    expect(out).toContain("<strong class=\"x\">bold</strong>");
    expect(out).toContain('<a href="https://example.com/page">link</a>');
  });

  it("escapes raw text and auto-closes unclosed tags", () => {
    expect(sanitizeBlogHtml("1 < 2 & 3 > 2")).toBe("1 &lt; 2 &amp; 3 &gt; 2");
    expect(sanitizeBlogHtml("<strong>unclosed")).toBe("<strong>unclosed</strong>");
  });

  it("drops comments and unknown tags but keeps inner text", () => {
    expect(sanitizeBlogHtml("a<!--x-->b<custom-tag>kept</custom-tag>")).toBe("abkept");
  });
});
