import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import fs from "node:fs";
import path from "node:path";

const mocks = vi.hoisted(() => ({
  getCurrentAdmin: vi.fn(),
  customerFindMany: vi.fn(),
  customerCount: vi.fn(),
}));

vi.mock("@/server/db/client", () => ({
  prisma: {
    customerUser: {
      findMany: mocks.customerFindMany,
      count: mocks.customerCount,
    },
  },
}));

vi.mock("@/server/auth/rbac", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    getCurrentAdmin: mocks.getCurrentAdmin,
  };
});

import { GET as getAdminCustomers } from "@/app/api/v1/admin/customers/route";
import { ADMIN_PERMISSIONS } from "@/server/auth/rbac";

describe("Customer Total Spend accounting & Seating Capacity input guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentAdmin.mockResolvedValue({
      id: 1,
      role: "superadmin",
      permissions: [ADMIN_PERMISSIONS.CUSTOMERS_VIEW],
    });
  });

  it("excludes cancelled/expired and unpaid bookings from customer totalSpend", async () => {
    const now = new Date("2026-12-16T08:00:00Z");
    mocks.customerFindMany.mockResolvedValueOnce([
      {
        id: 101,
        phone: "9876543210",
        email: "kapil@example.com",
        full_name: "Kapil Chopra",
        avatar_url: null,
        is_verified: true,
        created_at: now,
        updated_at: now,
        documents: [],
        bookings: [
          {
            id: 1,
            booking_code: "PR/2627/000101",
            status: "cancelled",
            start_date: now,
            end_date: now,
            total_amount: 15000,
            created_at: now,
            car: null,
            payments: [
              { id: 11, booking_id: 1, amount: 15000, status: "captured", payment_method: "razorpay", transaction_ref: "pay_canc", gateway: "razorpay", metadata: {}, created_at: now },
            ],
          },
          {
            id: 2,
            booking_code: "PR/2627/000102",
            status: "pending",
            start_date: now,
            end_date: now,
            total_amount: 9000,
            created_at: now,
            car: null,
            payments: [
              { id: 12, booking_id: 2, amount: 9000, status: "pending", payment_method: "razorpay", transaction_ref: "ord_pend", gateway: "razorpay", metadata: {}, created_at: now },
            ],
          },
          {
            id: 3,
            booking_code: "PR/2627/000103",
            status: "confirmed",
            start_date: now,
            end_date: now,
            total_amount: 7500,
            created_at: now,
            car: null,
            payments: [
              { id: 13, booking_id: 3, amount: 7500, status: "captured", payment_method: "razorpay", transaction_ref: "pay_ok", gateway: "razorpay", metadata: {}, created_at: now },
              { id: 14, booking_id: 3, amount: 1500, status: "refunded", payment_method: "refund", transaction_ref: "rfnd_ok", gateway: "razorpay", metadata: { original_payment_ref: "pay_ok" }, created_at: now },
            ],
          },
        ],
      },
    ]);
    mocks.customerCount.mockResolvedValueOnce(1);

    const res = await getAdminCustomers(new NextRequest("http://localhost:3000/api/v1/admin/customers"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.customers[0].totalSpend).toBe(6000);
  });

  it("ensures AdminInput uses min-w-0 flex-1 and FleetManager Seating Capacity uses numeric text input with generous width", () => {
    const adminInputSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/admin/ui/AdminInput.tsx"),
      "utf-8"
    );
    expect(adminInputSrc).toContain("min-w-0 flex-1");

    const fleetManagerSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/admin/FleetManager.tsx"),
      "utf-8"
    );
    expect(fleetManagerSrc).toContain('label="Seating Capacity"');
    expect(fleetManagerSrc).toContain('inputMode="numeric"');
    expect(fleetManagerSrc).toContain("Math.max(1, parseInt(formSeats, 10) || 5)");
    expect(fleetManagerSrc).toContain('aria-label="300 KM Package Extra KM Rate"');
    expect(fleetManagerSrc).toContain("extra_km_rate: parseExtraKmValue(plan300ExtraKm)");
    expect(fleetManagerSrc).toContain("extra_km_rate: parseExtraKmValue(planMonthlyExtraKm)");
    expect(fleetManagerSrc).toContain('label="Car Model / Year Label (Optional)"');

    const carCardSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/fleet/CarCard.tsx"),
      "utf-8"
    );
    expect(carCardSrc).toContain("car.model_year");
  });
});
