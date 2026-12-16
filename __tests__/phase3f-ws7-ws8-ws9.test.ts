import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Phase 3F — WS7 pricing/settings, WS8 revenue/CSV/invoice, WS9 functional.
 * Mocked Prisma/session/settings persistence; real pricing lib + category
 * builder exercised. No DB/network/filesystem writes.
 */
const mocks = vi.hoisted(() => ({
  getCurrentAdmin: vi.fn(),
  paymentFindMany: vi.fn(),
  bookingFindMany: vi.fn(),
  saveSettings: vi.fn(async (body: any) => ({ ...body })),
}));

vi.mock("@/server/db/client", () => ({
  prisma: {
    payment: { findMany: mocks.paymentFindMany },
    booking: { findMany: mocks.bookingFindMany },
    car: { findMany: vi.fn(async () => []) },
  },
}));

vi.mock("@/server/auth/rbac", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return { ...actual, getCurrentAdmin: mocks.getCurrentAdmin };
});

vi.mock("@/server/settings", () => ({
  getSiteSettings: () => ({ phone: "+91 00000 00000" }),
  saveSiteSettings: vi.fn(),
  saveSiteSettingsAsync: mocks.saveSettings,
  DEFAULT_SITE_SETTINGS: {
    brandName: "PrimeRides",
    phone: "+91 00000 00000",
    gstNumber: "",
    gstRatePercentage: 18,
    securityDepositDefault: 3000,
    addresses: { delhi: "", lucknow: "", gurgaon: "" },
  },
}));

import { calculateBookingTariff } from "@/lib/pricing";
import { buildCategoryWhere } from "@/server/fleet";
import { PUT as settingsPUT } from "@/app/api/v1/admin/settings/route";
import { GET as revenueGET } from "@/app/api/v1/admin/dashboard/revenue/route";

const superadmin = { id: 1, username: "root", email: "r@x.io", name: "Root", role: "superadmin", permissions: [], isActive: true };
const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), "utf8");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentAdmin.mockResolvedValue(superadmin);
  mocks.saveSettings.mockImplementation(async (body: any) => ({ ...body }));
});

/* ---------------- WS7.1 pricing ---------------- */

describe("WS7.1: canonical tariff math (mirrors server booking formula)", () => {
  it("chauffeur + discount + GST + deposit compose to the server grand total", () => {
    const t = calculateBookingTariff({
      startDate: "2026-01-01T10:00:00Z",
      endDate: "2026-01-03T10:00:00Z", // 48h -> 2 days
      planPrice: 10000,
      securityDeposit: 5000,
      withChauffeur: true,
      discountAmount: 1000,
    });
    expect(t.diffDays).toBe(2);
    expect(t.chauffeurFee).toBe(3000);
    expect(t.grossAmount).toBe(13000);
    expect(t.taxableAmount).toBe(12000);
    expect(t.gstAmount).toBe(2160); // 18% of taxable
    expect(t.grandTotal).toBe(12000 + 2160 + 5000);
  });

  it("discount larger than gross floors taxable/GST at zero (deposit still due)", () => {
    const t = calculateBookingTariff({
      startDate: "2026-01-01T10:00:00Z",
      endDate: "2026-01-02T10:00:00Z",
      planPrice: 1000,
      securityDeposit: 2000,
      discountAmount: 99999,
    });
    expect(t.taxableAmount).toBe(0);
    expect(t.gstAmount).toBe(0);
    expect(t.grandTotal).toBe(2000);
  });

  it("booking card displays grand total with no double-subtraction", () => {
    const src = read("src/components/CarBookingCard.tsx");
    expect(src).toContain("tariff.grandTotal");
    expect(src).not.toContain("netTotalAmount - discountAmount");
    expect(src).not.toContain("netTotalAmount - (appliedCoupon");
    expect(src).toContain("{resolvedGstRate}% on taxable amount");
    expect(src).not.toContain("GST (18% on taxable amount)");
  });
});

/* ---------------- WS7.2 settings allowlist ---------------- */

describe("WS7.2: settings PUT allowlist", () => {
  const put = (body: any) =>
    settingsPUT(
      new NextRequest("http://localhost:3000/api/v1/admin/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      })
    );

  it("unknown key → 400, nothing persisted", async () => {
    const res = await put({ phone: "+91 12345", evilKey: true });
    expect(res.status).toBe(400);
    expect(mocks.saveSettings).not.toHaveBeenCalled();
  });

  it("valid known keys persist; numeric GST string coerced as before", async () => {
    const res = await put({ phone: "+91 99999 99999", gstRatePercentage: "18" });
    expect(res.status).toBe(200);
    expect(mocks.saveSettings).toHaveBeenCalledTimes(1);
    expect(mocks.saveSettings.mock.calls[0][0].gstRatePercentage).toBe(18);
  });

  it("wrong primitive types → 400 (string field given number; negative number field)", async () => {
    expect((await put({ phone: 12345 })).status).toBe(400);
    expect((await put({ securityDepositDefault: -5 })).status).toBe(400);
    expect(mocks.saveSettings).not.toHaveBeenCalled();
  });

  it("nested object with non-string values → 400; valid nested object accepted", async () => {
    expect((await put({ addresses: { delhi: 123 } })).status).toBe(400);
    const ok = await put({ addresses: { delhi: "New Delhi", lucknow: "Lucknow", gurgaon: "Gurugram" } });
    expect(ok.status).toBe(200);
  });

  it("legacy siteName alias remains accepted (existing contract)", async () => {
    const res = await put({ siteName: "PrimeRides" });
    expect(res.status).toBe(200);
  });

  it("unauthenticated → 401, nothing persisted", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(null);
    expect((await put({ phone: "+91 1" })).status).toBe(401);
    expect(mocks.saveSettings).not.toHaveBeenCalled();
  });

  it("safe-live-patch writes the canonical site_settings key", () => {
    const src = read("scripts/safe-live-patch.ts");
    expect(src).toContain('key: "site_settings"');
    expect(src).not.toContain('"site_config"');
  });
});

/* ---------------- WS8.1 revenue ---------------- */

describe("WS8.1: revenue reporting uses real settled figures only", () => {
  const now = new Date();
  const allPayments = [
    { amount: 1000, status: "successful", created_at: now },
    { amount: 500, status: "captured", created_at: now },
    { amount: 9999, status: "pending", created_at: now },
    { amount: 8888, status: "failed", created_at: now },
    { amount: 7777, status: "refunded", created_at: now },
  ];
  const allBookings = [{ id: 1, total_amount: 1000, status: "completed", created_at: now }];

  beforeEach(() => {
    mocks.paymentFindMany.mockImplementation(async ({ where }: any) => {
      const allowed = where.status.in as string[];
      return allPayments.filter((p) => allowed.includes(p.status));
    });
    mocks.bookingFindMany.mockResolvedValue(allBookings);
  });

  it("queries only settled statuses and counts captured+successful (1500, not pending/failed/refunded)", async () => {
    const res = await revenueGET(new NextRequest("http://localhost:3000/api/v1/admin/dashboard/revenue"));
    expect(res.status).toBe(200);
    const body: any = await res.json();
    const data = body.data ?? body;
    expect(data.summary.totalRevenue).toBe(1500);
    const today = data.data7D[data.data7D.length - 1];
    expect(today.revenue).toBe(1500);
    expect(today.trips).toBe(1);
    // No fabricated floors anywhere:
    for (const row of [...data.data7D, ...data.data30D, ...data.data12M]) {
      expect(row.revenue).toBeGreaterThanOrEqual(0);
    }
    expect(data.data30D.some((w: any) => w.revenue === 980000)).toBe(false);
    expect(data.data12M.some((m: any) => m.revenue === 3200000)).toBe(false);
  });

  it("zero records → zero revenue and zero trips everywhere (no floors)", async () => {
    mocks.paymentFindMany.mockResolvedValue([]);
    mocks.bookingFindMany.mockResolvedValue([]);
    const res = await revenueGET(new NextRequest("http://localhost:3000/api/v1/admin/dashboard/revenue"));
    const body: any = await res.json();
    const data = body.data ?? body;
    expect(data.summary.totalRevenue).toBe(0);
    expect(data.summary.totalTrips).toBe(0);
    expect(data.data7D.every((d: any) => d.revenue === 0 && d.trips === 0)).toBe(true);
    expect(data.data30D.every((d: any) => d.revenue === 0 && d.trips === 0)).toBe(true);
    expect(data.data12M.every((d: any) => d.revenue === 0 && d.trips === 0)).toBe(true);
  });
});

/* ---------------- WS8.2 CSV + WS8.3 invoice (static guards) ---------------- */

describe("WS8.2/8.3: CSV neutralization + invoice captured-status (source guards)", () => {
  it("AccountsManager export neutralizes formula-leading cells and escapes quotes", () => {
    const src = read("src/components/admin/AccountsManager.tsx");
    expect(src).toContain("csvCell");
    expect(src).toContain("[=+\\-@]");
    expect(src).toContain("replace(/\"/g, '\"\"')");
    expect(src).toContain("csvCell(p.transaction_ref)");
  });

  it("invoice PDF includes captured payments alongside successful", () => {
    const src = read("src/server/invoicing/pdf.ts");
    expect(src).toContain('status: { in: ["successful", "captured"] }');
    expect(src).toContain('["successful", "captured"].includes(data.payment?.status');
  });
});

/* ---------------- WS9 functional ---------------- */

describe("WS9: functional fixes", () => {
  it("category alias: '4x4' resolves to the same clause as 'adventure'", () => {
    expect(buildCategoryWhere(undefined, "4x4")).toEqual(buildCategoryWhere(undefined, "adventure"));
  });

  it("fleet filter uses the canonical adventure value", () => {
    expect(read("src/components/fleet/FleetSearchFilter.tsx")).toContain('value: "adventure"');
    expect(read("src/components/fleet/FleetSearchFilter.tsx")).not.toContain('value: "4x4"');
    expect(read("src/components/fleet/FleetSearchResults.tsx")).not.toContain('value: "4x4"');
  });

  it("CarCard no longer fabricates scarcity from an unknown count", () => {
    const src = read("src/components/fleet/CarCard.tsx");
    expect(src).not.toContain("?? 1;");
    expect(src).toContain("availableUnits !== undefined");
  });

  it("car detail never hardcodes isAvailable={true}", () => {
    const src = read("src/app/cars/[slug]/page.tsx");
    expect(src).not.toContain("isAvailable={true}");
  });

  it("hero pickup/drop-off offer Lucknow locations", () => {
    const src = read("src/components/HeroSection.tsx");
    expect(src).toContain("Lucknow - Chaudhary Charan Singh Airport");
    expect(src).toContain("Lucknow - Gomti Nagar Hub");
  });
});
