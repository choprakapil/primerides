import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Phase 3F.2 remediation tests — R-01 GST data flow, R-02/R-04 sanitizer
 * hardening, R-05 middleware segment matching, R-09 behavioral CSV/invoice.
 * Mocked Prisma/session/settings persistence; real tariff, sanitizer,
 * middleware, settings route and invoice-data logic exercised.
 */
const mocks = vi.hoisted(() => ({
  getCurrentAdmin: vi.fn(),
  verifyAccessToken: vi.fn(async () => null),
  saveSettings: vi.fn(async (body: any) => ({ ...body })),
  bookingFindUnique: vi.fn(),
}));

vi.mock("@/server/db/client", () => ({
  prisma: {
    booking: { findUnique: mocks.bookingFindUnique },
  },
}));

vi.mock("@/server/auth/jwt", () => ({
  verifyAccessToken: mocks.verifyAccessToken,
  createAccessToken: vi.fn(async () => "tok"),
  getJwtSecret: () => "test-secret",
}));

vi.mock("@/server/auth/rbac", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return { ...actual, getCurrentAdmin: mocks.getCurrentAdmin };
});

vi.mock("@/server/settings", () => ({
  getSiteSettings: () => ({ gstRatePercentage: 18 }),
  getSiteSettingsAsync: async () => ({ gstRatePercentage: 18, gstNumber: "", addresses: { delhi: "Delhi" } }),
  saveSiteSettings: vi.fn(),
  saveSiteSettingsAsync: mocks.saveSettings,
  DEFAULT_SITE_SETTINGS: {
    brandName: "PrimeRides",
    tagline: "Luxury",
    phone: "+91 00000 00000",
    phoneRaw: "+9100000",
    whatsapp: "+91 00000 00000",
    whatsappRaw: "9100000",
    email: "a@b.c",
    supportEmail: "a@b.c",
    gstNumber: "",
    gstRatePercentage: 18,
    cgstRatePercentage: 9,
    sgstRatePercentage: 9,
    igstRatePercentage: 18,
    securityDepositDefault: 3000,
    addresses: { delhi: "", lucknow: "", gurgaon: "" },
    socialLinks: { instagram: "", facebook: "", youtube: "", twitter: "", linkedin: "" },
    stats: { happyExplorers: "", fleetSize: "", citiesCovered: "", googleRating: "", verifiedReviews: "" },
  },
}));

import { calculateBookingTariff } from "@/lib/pricing";
import { sanitizeBlogHtml } from "@/server/utils/sanitize-html";
import { middleware } from "@/middleware";
import { PUT as settingsPUT } from "@/app/api/v1/admin/settings/route";
import { getInvoiceDataForBooking } from "@/server/invoicing/pdf";
import { escapeCsvCell } from "@/components/admin/AccountsManager";

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), "utf8");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentAdmin.mockResolvedValue({
    id: 1, username: "root", email: "r@x.io", name: "Root",
    role: "superadmin", permissions: [], isActive: true,
  });
  mocks.saveSettings.mockImplementation(async (body: any) => ({ ...body }));
  mocks.verifyAccessToken.mockResolvedValue(null);
});

/* ---------------- R-01 GST rate data flow ---------------- */

describe("R-01: configured GST rate drives the customer-facing total", () => {
  const base = {
    startDate: "2026-01-01T10:00:00Z",
    endDate: "2026-01-02T10:00:00Z",
    planPrice: 10000,
    securityDeposit: 5000,
    withChauffeur: false,
    discountAmount: 0,
  };

  it("5% configured rate produces the 5% total (not the 18% default)", () => {
    const t = calculateBookingTariff({ ...base, gstRatePercentage: 5 });
    expect(t.gstAmount).toBe(500);
    expect(t.grandTotal).toBe(10000 + 500 + 5000);
  });

  it("28% configured rate produces the 28% total", () => {
    const t = calculateBookingTariff({ ...base, gstRatePercentage: 28 });
    expect(t.gstAmount).toBe(2800);
    expect(t.grandTotal).toBe(10000 + 2800 + 5000);
  });

  it("missing/invalid configuration falls back exactly like the server (18% default)", () => {
    // Server: typeof rate === "number" ? rate : 18 (booking/index.ts).
    // Card receives undefined in that case; lib default mirrors server.
    const t = calculateBookingTariff({ ...base, gstRatePercentage: undefined });
    expect(t.gstAmount).toBe(1800);
    expect(t.grandTotal).toBe(10000 + 1800 + 5000);
  });

  it("page sources the rate from site settings and passes it to the card; no hardcoded 18% label", () => {
    const page = read("src/app/cars/[slug]/page.tsx");
    expect(page).toContain("getSiteSettingsAsync()");
    expect(page).toContain("gstRatePercentage={configuredGstRate}");
    const card = read("src/components/CarBookingCard.tsx");
    expect(card).toContain("gstRatePercentage: gstRatePercentageProp");
    expect(card).not.toContain("GST (18% on taxable amount)");
    expect(card).toContain("{resolvedGstRate}% on taxable amount");
  });
});

/* ---------------- R-02/R-04 sanitizer hardening ---------------- */

describe("R-02/R-04: sanitizer adversarial cases", () => {
  it("entity-encoded javascript: scheme is decoded, detected and dropped", () => {
    expect(sanitizeBlogHtml('<a href="&#106;avascript:alert(1)">x</a>')).toBe("<a>x</a>");
    expect(sanitizeBlogHtml('<a href="java&colon;script&colon;alert(1)">x</a>')).toBe("<a>x</a>");
  });

  it("protocol-relative and backslash URLs are rejected", () => {
    expect(sanitizeBlogHtml('<a href="//evil.example.com">x</a>')).toBe("<a>x</a>");
    expect(sanitizeBlogHtml('<a href="/\\evil.example.com">x</a>')).toBe("<a>x</a>");
  });

  it("duplicate attributes: first wins (browser semantics), unsafe first drops href entirely", () => {
    expect(sanitizeBlogHtml('<a href="javascript:alert(1)" href="https://ok.example">x</a>')).toBe("<a>x</a>");
    const safeFirst = sanitizeBlogHtml('<a href="https://ok.example" href="javascript:alert(1)">x</a>');
    expect(safeFirst).toBe('<a href="https://ok.example">x</a>');
  });

  it("nested svg/script and math payloads drop with content", () => {
    expect(sanitizeBlogHtml('<svg><script>alert(1)</script></svg>after')).toBe("after");
    expect(sanitizeBlogHtml('<math><annotation-xml encoding="text/html"><script>alert(1)</script></annotation-xml></math>ok')).toBe("ok");
  });

  it("self-closing script syntax cannot smuggle following markup as live HTML", () => {
    const out = sanitizeBlogHtml('<script/>alert(1)<p>still dropped</p><script>alert(2)</script>visible');
    expect(out).not.toContain("alert(1)");
    expect(out).not.toContain("<p>");
    expect(out).toContain("visible");
  });

  it("obfuscated schemes (tabs/newlines inside scheme) are rejected", () => {
    expect(sanitizeBlogHtml('<a href="java\tscript:alert(1)">x</a>')).toBe("<a>x</a>");
    expect(sanitizeBlogHtml('<a href=" data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">x</a>')).toBe("<a>x</a>");
  });

  it("legitimate content preserved: https with query, relative path, mailto, img", () => {
    expect(sanitizeBlogHtml('<a href="https://example.com/a?x=1&amp;y=2">l</a>')).toContain(
      '<a href="https://example.com/a?x=1&amp;y=2">l</a>'
    );
    expect(sanitizeBlogHtml('<a href="/cars">c</a>')).toBe('<a href="/cars">c</a>');
    expect(sanitizeBlogHtml('<a href="mailto:a@b.c">m</a>')).toBe('<a href="mailto:a@b.c">m</a>');
    expect(sanitizeBlogHtml('<img src="/uploads/car.png" alt="Car">')).toBe('<img src="/uploads/car.png" alt="Car">');
  });

  it("unclosed quote attribute fails closed (rest escaped, no live tag)", () => {
    const out = sanitizeBlogHtml('<a href="https://ok.example>click');
    expect(out).not.toContain("<a ");
  });
});

/* ---------------- R-05 middleware segment matching ---------------- */

describe("R-05: recovery exemptions are segment-aware", () => {
  it("exact + subpath recovery routes pass without a session", async () => {
    for (const path of ["/account/forgot-password", "/account/forgot-password/extra", "/account/reset-password", "/account/reset-password/extra"]) {
      const res: any = await middleware(new NextRequest(`http://localhost:3000${path}`));
      expect(res.headers.get("location"), path).toBeNull();
    }
  });

  it("sibling lookalikes do NOT inherit exemptions", async () => {
    for (const path of ["/account/forgot-password-evil", "/account/reset-passwordXYZ", "/account/register-now"]) {
      const res: any = await middleware(new NextRequest(`http://localhost:3000${path}`));
      expect(res.headers.get("location"), path).toContain("/account/login");
    }
  });
});

/* ---------------- R-09 behavioral: settings roundtrip ---------------- */

describe("R-09: settings full-object roundtrip through the route", () => {
  const put = (body: any) =>
    settingsPUT(
      new NextRequest("http://localhost:3000/api/v1/admin/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      })
    );

  it("complete legitimate settings object persists unchanged in shape", async () => {
    const full = {
      brandName: "PrimeRides",
      phone: "+91 99999 99999",
      gstNumber: "07ABCDE1234F1Z5",
      gstRatePercentage: 18,
      cgstRatePercentage: 9,
      sgstRatePercentage: 9,
      igstRatePercentage: 18,
      securityDepositDefault: 5000,
      addresses: { delhi: "Delhi", lucknow: "Lucknow", gurgaon: "Gurugram" },
      socialLinks: { instagram: "https://insta.example", facebook: "", youtube: "", twitter: "", linkedin: "" },
      stats: { happyExplorers: "10k", fleetSize: "50", citiesCovered: "3", googleRating: "4.9", verifiedReviews: "900" },
      siteName: "PrimeRides Legacy Name",
    };
    const res = await put(full);
    expect(res.status).toBe(200);
    const saved = mocks.saveSettings.mock.calls[0][0];
    expect(saved.phone).toBe("+91 99999 99999");
    expect(saved.gstNumber).toBe("07ABCDE1234F1Z5");
    expect(saved.addresses).toEqual(full.addresses);
    expect(saved.stats.googleRating).toBe("4.9");
  });
});

/* ---------------- R-09 behavioral: CSV + invoice ---------------- */

describe("R-09: CSV cell neutralization (behavioral)", () => {
  it("formula-leading values are prefixed; normal values unchanged; quotes escaped", () => {
    expect(escapeCsvCell("=2+5+cmd")).toBe('"\'=2+5+cmd"');
    expect(escapeCsvCell("+91 99999 99999")).toBe('"\' +91 99999 99999"'.replace(" ", ""));
    expect(escapeCsvCell("-2+3")).toBe('"\'-2+3"');
    expect(escapeCsvCell("@SUM(A1:A9)")).toBe('"\'@SUM(A1:A9)"');
    expect(escapeCsvCell("  =cmd")).toBe('"\'  =cmd"');
    expect(escapeCsvCell("Normal Name")).toBe('"Normal Name"');
    expect(escapeCsvCell('He said "hi"')).toBe('"He said ""hi"""');
    expect(escapeCsvCell(null)).toBe('""');
    expect(escapeCsvCell(1234)).toBe('"1234"');
  });
});

describe("R-09: invoice captured-payment eligibility (behavioral)", () => {
  it("queries settled statuses and builds data from a captured payment", async () => {
    mocks.bookingFindUnique.mockResolvedValue({
      id: 5,
      booking_code: "PR-TEST-1",
      total_amount: 1200,
      security_deposit: 200,
      discount_amount: 0,
      created_at: new Date(),
      car: { name: "Test SUV", brand: "TestBrand", category: { name: "SUV" } },
      rental_plan: { name: "300 km Package", duration_days: 1, free_km: 300 },
      price_snapshot: { snapshot_data: { grandTotal: 1200 } },
      customer: { full_name: "Test User", email: "t@x.io", phone: "9999999999" },
      payments: [],
    });
    const data: any = await getInvoiceDataForBooking(5);
    const arg = mocks.bookingFindUnique.mock.calls[0][0];
    expect(arg.include.payments.where.status.in).toEqual(["successful", "captured"]);
    expect(data).toBeTruthy();
  });
});
