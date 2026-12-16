import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const mocks = vi.hoisted(() => ({
  getCurrentAdmin: vi.fn(),
  siteSettingsAsync: vi.fn(),
  carFindUnique: vi.fn(),
  carCreate: vi.fn(),
  carUpdate: vi.fn(),
  rentalPlanCreate: vi.fn(),
  rentalPlanDeleteMany: vi.fn(),
  driverFindMany: vi.fn(),
  driverFindUnique: vi.fn(),
  driverCreate: vi.fn(),
  driverUpdate: vi.fn(),
  bookingFindUnique: vi.fn(),
  bookingFindFirst: vi.fn(),
  bookingCount: vi.fn(),
  bookingCreate: vi.fn(),
  bookingUpdate: vi.fn(),
  priceSnapshotCreate: vi.fn(),
  bookingStatusHistoryCreate: vi.fn(),
  auditLogCreate: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/server/db/client", () => {
  const tx = {
    car: { create: mocks.carCreate, update: mocks.carUpdate },
    rentalPlan: { create: mocks.rentalPlanCreate, deleteMany: mocks.rentalPlanDeleteMany },
    driver: { findUnique: mocks.driverFindUnique, create: mocks.driverCreate, update: mocks.driverUpdate },
    booking: {
      findUnique: mocks.bookingFindUnique,
      findFirst: mocks.bookingFindFirst,
      count: mocks.bookingCount,
      create: mocks.bookingCreate,
      update: mocks.bookingUpdate,
    },
    priceSnapshot: { create: mocks.priceSnapshotCreate },
    bookingStatusHistory: { create: mocks.bookingStatusHistoryCreate },
    auditLog: { create: mocks.auditLogCreate },
    $queryRaw: mocks.queryRaw,
  };
  return {
    prisma: {
      ...tx,
      car: { findUnique: mocks.carFindUnique, create: mocks.carCreate, update: mocks.carUpdate },
      driver: { findMany: mocks.driverFindMany, findUnique: mocks.driverFindUnique },
      booking: {
        findUnique: mocks.bookingFindUnique,
        findFirst: mocks.bookingFindFirst,
        count: mocks.bookingCount,
      },
      $transaction: vi.fn(async (cb: any) => cb(tx)),
    },
  };
});

vi.mock("@/server/auth/rbac", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return { ...actual, getCurrentAdmin: mocks.getCurrentAdmin };
});

vi.mock("@/server/settings", () => ({
  getSiteSettingsAsync: mocks.siteSettingsAsync,
  getSiteSettings: () => ({ defaultChauffeurRatePerDay: 1500, gstRatePercentage: 18 }),
}));

vi.mock("@/server/notifications", () => ({
  notifyBookingConfirmed: vi.fn(async () => {}),
  notifyBookingCancelled: vi.fn(async () => {}),
}));

vi.mock("@/server/invoicing/sequence", () => ({
  generateSequentialBookingCode: vi.fn(async () => "PR/2627/000999"),
}));

import {
  calculateBookingTariff,
  normalizeRentalMode,
  resolveEffectiveChauffeurRate,
} from "@/lib/pricing";
import { createBookingSafe } from "@/server/booking";
import { POST as carPOST } from "@/app/api/v1/admin/cars/route";
import { PUT as carPUT } from "@/app/api/v1/admin/cars/[id]/route";
import { GET as driversGET, POST as driversPOST } from "@/app/api/v1/admin/drivers/route";
import { PUT as driverPUT, DELETE as driverDELETE } from "@/app/api/v1/admin/drivers/[id]/route";
import { PATCH as assignDriverPATCH } from "@/app/api/v1/admin/bookings/[id]/driver/route";

const superadmin = {
  id: 1,
  username: "root",
  email: "admin@primerides.in",
  name: "Super Admin",
  role: "superadmin",
  permissions: [],
  isActive: true,
};

const bookingsAdmin = {
  id: 2,
  username: "ops",
  email: "ops@primerides.in",
  name: "Ops Manager",
  role: "staff",
  permissions: ["bookings.manage"],
  isActive: true,
};

const viewOnlyAdmin = {
  id: 3,
  username: "viewer",
  email: "view@primerides.in",
  name: "Read Only",
  role: "staff",
  permissions: ["bookings.view"],
  isActive: true,
};

const makeReq = (url: string, method: string, body?: unknown) =>
  new NextRequest(url, {
    method,
    ...(body !== undefined
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentAdmin.mockResolvedValue(superadmin);
  mocks.siteSettingsAsync.mockResolvedValue({
    defaultChauffeurRatePerDay: 2000,
    gstRatePercentage: 18,
  });
  mocks.queryRaw.mockResolvedValue([
    { id: 10, fleet_count: 2, name: "Fortuner 4x4", is_available: true, deleted_at: null },
  ]);
  mocks.bookingCount.mockResolvedValue(0);
});

describe("Pricing & Rental Mode Helpers", () => {
  it("normalizes unknown rental_mode safely to both", () => {
    expect(normalizeRentalMode("self_drive")).toBe("self_drive");
    expect(normalizeRentalMode("CHAUFFEUR")).toBe("chauffeur");
    expect(normalizeRentalMode("both")).toBe("both");
    expect(normalizeRentalMode("invalid")).toBe("both");
    expect(normalizeRentalMode(null)).toBe("both");
  });

  it("resolves chauffeur rate precedence: car override -> global default -> 1500", () => {
    expect(resolveEffectiveChauffeurRate(2500, 1800)).toBe(2500);
    expect(resolveEffectiveChauffeurRate(0, 1800)).toBe(0);
    expect(resolveEffectiveChauffeurRate(null, 1800)).toBe(1800);
    expect(resolveEffectiveChauffeurRate(undefined, undefined)).toBe(1500);

    const tariff = calculateBookingTariff({
      startDate: "2027-01-10T10:00:00Z",
      endDate: "2027-01-12T10:00:00Z", // 2 days
      planPrice: 5000,
      securityDeposit: 5000,
      withChauffeur: true,
      chauffeurRatePerDay: 2500,
    });
    expect(tariff.chauffeurRatePerDay).toBe(2500);
    expect(tariff.chauffeurFee).toBe(5000);
    expect(tariff.gstAmount).toBe(1800);
    expect(tariff.grandTotal).toBe(16800);
  });
});

describe("Server Booking Rental Mode Enforcement", () => {
  const nowMs = Date.now();
  const futureStart = new Date(nowMs + 2 * 24 * 60 * 60 * 1000).toISOString();
  const futureEnd = new Date(nowMs + 4 * 24 * 60 * 60 * 1000).toISOString();

  const baseCar = {
    id: 10,
    name: "Fortuner 4x4",
    brand: "Toyota",
    location_id: 1,
    location: { id: 1, name: "Delhi NCR Hub", city: "Delhi NCR" },
    category: { name: "7-Seater SUVs" },
    is_available: true,
    deleted_at: null,
    security_deposit: 5000,
    rental_mode: "both",
    chauffeur_rate_per_day: null as number | null,
    rental_plans: [
      { id: 31, name: "300 km Package", plan_type: "km_package", free_km: 300, price: 6000, security_deposit: 5000, extra_km_rate: 7 },
    ],
  };

  it("blocks chauffeur option when car is self_drive only", async () => {
    mocks.carFindUnique.mockResolvedValue({ ...baseCar, rental_mode: "self_drive" });
    const res = await createBookingSafe({
      fullName: "Test User",
      phone: "9876543210",
      carId: 10,
      rentalPlanId: 31,
      startDate: futureStart,
      endDate: futureEnd,
      withChauffeur: true,
    });
    expect(res.success).toBe(false);
    expect(res.statusCode).toBe(400);
    expect(res.error).toContain("Self-Drive");
  });

  it("blocks self-drive attempt when car is chauffeur only", async () => {
    mocks.carFindUnique.mockResolvedValue({ ...baseCar, rental_mode: "chauffeur" });
    const res = await createBookingSafe({
      fullName: "Test User",
      phone: "9876543210",
      carId: 10,
      rentalPlanId: 31,
      startDate: futureStart,
      endDate: futureEnd,
      withChauffeur: false,
    });
    expect(res.success).toBe(false);
    expect(res.statusCode).toBe(400);
    expect(res.error).toContain("Chauffeur-Driven");
  });

  it("uses car override rate over global setting and stores snapshot rate", async () => {
    mocks.carFindUnique.mockResolvedValue({
      ...baseCar,
      rental_mode: "chauffeur",
      chauffeur_rate_per_day: 2500,
    });
    mocks.bookingCreate.mockImplementation(async ({ data }: any) => ({
      id: 77,
      ...data,
    }));
    mocks.priceSnapshotCreate.mockResolvedValue({});
    mocks.bookingStatusHistoryCreate.mockResolvedValue({});

    const res = await createBookingSafe({
      fullName: "Test User",
      phone: "9876543210",
      carId: 10,
      rentalPlanId: 31,
      startDate: futureStart,
      endDate: futureEnd,
      withChauffeur: true,
    });

    expect(res.success).toBe(true);
    expect(mocks.bookingCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          with_chauffeur: true,
          chauffeur_fee: 5000, // 2 days * 2500
        }),
      })
    );
    expect(mocks.priceSnapshotCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          chauffeur_rate_per_day: 2500,
        }),
      })
    );
  });
});

describe("Admin Cars Rental Mode & Chauffeur Rate Validation", () => {
  it("rejects invalid rental_mode and negative chauffeur_rate_per_day", async () => {
    const badModeReq = makeReq("http://localhost/api/v1/admin/cars", "POST", {
      name: "Test Car",
      slug: "test-car",
      brand: "Toyota",
      category_id: 1,
      location_id: 1,
      primary_image: "/img.jpg",
      rental_mode: "flying_car",
    });
    const res1 = await carPOST(badModeReq);
    expect(res1.status).toBe(400);

    mocks.carFindUnique.mockResolvedValue({
      id: 10,
      name: "Fortuner",
      slug: "fortuner",
      deleted_at: null,
      rental_plans: [],
    });
    const badRateReq = makeReq("http://localhost/api/v1/admin/cars/10", "PUT", {
      chauffeur_rate_per_day: -200,
    });
    const res2 = await carPUT(badRateReq, { params: Promise.resolve({ id: "10" }) });
    expect(res2.status).toBe(400);
  });
});

describe("Admin Drivers CRUD & Booking Driver Assignment", () => {
  it("enforces RBAC on driver endpoints and creates/assigns drivers cleanly", async () => {
    mocks.getCurrentAdmin.mockResolvedValueOnce(viewOnlyAdmin);
    const forbiddenRes = await driversPOST(
      makeReq("http://localhost/api/v1/admin/drivers", "POST", {
        name: "Rajesh",
        phone: "9811112222",
        license_number: "DL0420200012345",
      })
    );
    expect(forbiddenRes.status).toBe(403);

    mocks.getCurrentAdmin.mockResolvedValue(bookingsAdmin);
    mocks.driverFindUnique.mockResolvedValueOnce(null);
    mocks.driverCreate.mockResolvedValueOnce({
      id: 5,
      name: "Rajesh Kumar",
      phone: "9811112222",
      email: null,
      license_number: "DL0420200012345",
      is_available: true,
      is_active: true,
      rating: 5.0,
      created_at: new Date(),
      updated_at: new Date(),
    });
    const createdRes = await driversPOST(
      makeReq("http://localhost/api/v1/admin/drivers", "POST", {
        name: "Rajesh Kumar",
        phone: "9811112222",
        license_number: "dl0420200012345",
      })
    );
    expect(createdRes.status).toBe(201);
    expect(mocks.auditLogCreate).toHaveBeenCalled();

    // Prevent deleting driver with active bookings
    mocks.driverFindUnique.mockResolvedValueOnce({
      id: 5,
      name: "Rajesh Kumar",
      phone: "9811112222",
      deleted_at: null,
    });
    mocks.bookingCount.mockResolvedValueOnce(1);
    const delConflict = await driverDELETE(
      makeReq("http://localhost/api/v1/admin/drivers/5", "DELETE"),
      { params: Promise.resolve({ id: "5" }) }
    );
    expect(delConflict.status).toBe(409);

    // Reject assigning driver to self-drive booking
    mocks.bookingFindUnique.mockResolvedValueOnce({
      id: 100,
      with_chauffeur: false,
      status: "confirmed",
      deleted_at: null,
    });
    const assignSelfDrive = await assignDriverPATCH(
      makeReq("http://localhost/api/v1/admin/bookings/100/driver", "PATCH", { driverId: 5 }),
      { params: Promise.resolve({ id: "100" }) }
    );
    expect(assignSelfDrive.status).toBe(400);

    // Block double-booked driver on overlapping confirmed booking
    mocks.bookingFindUnique.mockResolvedValueOnce({
      id: 101,
      with_chauffeur: true,
      status: "confirmed",
      deleted_at: null,
      driver_id: null,
      start_date: new Date("2027-02-01T10:00:00Z"),
      end_date: new Date("2027-02-03T10:00:00Z"),
    });
    mocks.driverFindUnique.mockResolvedValueOnce({
      id: 5,
      name: "Rajesh Kumar",
      is_active: true,
      is_available: true,
      deleted_at: null,
    });
    mocks.bookingFindFirst.mockResolvedValueOnce({ booking_code: "PR/2627/000088" });
    const overlapRes = await assignDriverPATCH(
      makeReq("http://localhost/api/v1/admin/bookings/101/driver", "PATCH", { driverId: 5 }),
      { params: Promise.resolve({ id: "101" }) }
    );
    expect(overlapRes.status).toBe(409);
  });

  it("keeps BookingsManager and CarBookingCard free of hardcoded rate mismatch", () => {
    const bookingsSrc = readFileSync(resolve(process.cwd(), "src/components/admin/BookingsManager.tsx"), "utf8");
    const cardSrc = readFileSync(resolve(process.cwd(), "src/components/CarBookingCard.tsx"), "utf8");
    expect(bookingsSrc).not.toContain("+₹1,000/day");
    expect(cardSrc).toContain("resolvedChauffeurRate");
    expect(cardSrc).not.toContain("+₹1,500/day");
  });
});
