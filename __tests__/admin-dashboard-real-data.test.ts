import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const mocks = vi.hoisted(() => ({
  getCurrentAdmin: vi.fn(),
  carFindMany: vi.fn(),
  locationFindMany: vi.fn(),
  bookingFindMany: vi.fn(),
  paymentFindMany: vi.fn(),
  identityCount: vi.fn(),
  customerCount: vi.fn(),
  driverFindMany: vi.fn(),
}));

vi.mock("@/server/db/client", () => ({
  prisma: {
    car: { findMany: mocks.carFindMany },
    location: { findMany: mocks.locationFindMany },
    booking: { findMany: mocks.bookingFindMany },
    payment: { findMany: mocks.paymentFindMany },
    identityDocument: { count: mocks.identityCount },
    customerUser: { count: mocks.customerCount },
    driver: { findMany: mocks.driverFindMany },
  },
}));

vi.mock("@/server/auth/rbac", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return { ...actual, getCurrentAdmin: mocks.getCurrentAdmin };
});

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));

import AdminDashboardPage from "@/app/admin/page";

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), "utf8");

function findOverviewProps(node: any): any {
  if (!node || typeof node !== "object") return null;
  if (node.props?.hubMetrics && node.props?.dispatchSummary) return node.props;
  const kids = node.props?.children;
  const arr = Array.isArray(kids) ? kids : [kids];
  for (const k of arr) {
    const found = findOverviewProps(k);
    if (found) return found;
  }
  return null;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentAdmin.mockResolvedValue({
    id: 1,
    username: "root",
    email: "admin@primerides.in",
    name: "Master Operations",
    role: "superadmin",
    permissions: [],
    isActive: true,
  });
  mocks.carFindMany.mockResolvedValue([]);
  mocks.locationFindMany.mockResolvedValue([]);
  mocks.bookingFindMany.mockResolvedValue([]);
  mocks.paymentFindMany.mockResolvedValue([]);
  mocks.identityCount.mockResolvedValue(0);
  mocks.customerCount.mockResolvedValue(0);
  mocks.driverFindMany.mockResolvedValue([]);
});

describe("Admin Dashboard Real-Data Integrity", () => {
  it("contains zero hardcoded fake telemetry, FASTag wallet, or dummy trend percentages", () => {
    const files = [
      "src/components/admin/AdminDashboardOverview.tsx",
      "src/components/admin/charts/RevenueTrendAreaChart.tsx",
      "src/components/admin/charts/FleetUtilizationDonutChart.tsx",
      "src/components/admin/charts/LocationPerformanceBarChart.tsx",
      "src/components/admin/charts/LiveFleetTelemetryCard.tsx",
      "src/components/admin/AccountsManager.tsx",
      "src/components/admin/BookingsManager.tsx",
    ];
    const forbidden = [
      "+12.5%",
      "+28.4%",
      "+18.2%",
      "+24.8%",
      "+91.2%",
      "+28.1%",
      "+24.6%",
      "+18.5%",
      "84,250",
      "Geofence Status",
      "GPS Telemetry &amp; Fleet Radar",
      "GPS Telemetry & Fleet Radar",
      "Innova Crysta & Fortuner",
      "Mercedes S-Class",
      "DATA_7D",
      "DATA_30D",
      "DATA_12M",
    ];

    for (const file of files) {
      const src = read(file);
      for (const token of forbidden) {
        expect(src, `${file} should not contain ${token}`).not.toContain(token);
      }
    }
  });

  it("computes real DB metrics across hubs, categories, and dispatch without simulated floors", async () => {
    const now = new Date();
    mocks.carFindMany.mockResolvedValue([
      { id: 1, name: "Mahindra Scorpio-N", location_id: 1, fleet_count: 2, is_available: true, category: { name: "7-Seater SUVs" } },
      { id: 2, name: "Mahindra Thar ROXX 4x4", location_id: 2, fleet_count: 1, is_available: true, category: { name: "4x4 SUVs" } },
    ]);
    mocks.locationFindMany.mockResolvedValue([
      { id: 1, city: "Delhi NCR", name: "Delhi NCR Hub", address: "IGI Airport T3" },
      { id: 2, city: "Lucknow", name: "Lucknow Hub", address: "Gomti Nagar" },
    ]);
    mocks.bookingFindMany
      .mockResolvedValueOnce([
        { id: 10, car_id: 1, car_name: "Mahindra Scorpio-N", location_id: 1, status: "active", with_chauffeur: true, driver_id: null, created_at: now },
        { id: 11, car_id: 2, car_name: "Mahindra Thar ROXX 4x4", location_id: 2, status: "expired", with_chauffeur: false, driver_id: null, created_at: now },
      ])
      .mockResolvedValueOnce([
        {
          id: 10,
          booking_code: "PR/2627/000014",
          total_amount: 5000,
          status: "active",
          with_chauffeur: true,
          full_name: "Kapil",
          phone: "9999999999",
          customer: { full_name: "Kapil", phone: "9999999999" },
          car: { name: "Mahindra Scorpio-N", brand: "Mahindra", fuel_type: "Diesel" },
          location: { name: "Delhi NCR Hub", city: "Delhi NCR" },
        },
      ]);
    mocks.paymentFindMany.mockResolvedValue([
      { amount: 5000, created_at: now, booking: { location_id: 1 } },
    ]);
    mocks.identityCount.mockResolvedValue(1);
    mocks.customerCount.mockResolvedValueOnce(6).mockResolvedValueOnce(4);
    mocks.driverFindMany.mockResolvedValue([{ id: 1, is_available: true }]);

    const el = await AdminDashboardPage();
    const props = findOverviewProps(el);
    expect(props).not.toBeNull();
    expect(props.stats.totalCars).toBe(2);
    expect(props.stats.totalUnits).toBe(3);
    expect(props.stats.activeTrips).toBe(1);
    expect(props.stats.verifiedCustomers).toBe(4);
    expect(props.dispatchSummary.unassignedChauffeur).toBe(1);
    expect(props.dispatchSummary.availableDrivers).toBe(1);
    expect(props.hubMetrics[0].settledRevenue).toBe(5000);
    expect(props.hubMetrics[0].utilizationRate).toBe(50); // 1 active trip / 2 units
    expect(props.hubMetrics[0].popularModel).toBe("Mahindra Scorpio-N");
    expect(props.hubMetrics[1].settledRevenue).toBe(0);
    expect(props.hubMetrics[1].utilizationRate).toBe(0);
  });

  it("withholds payment queries when admin lacks payments.view permission", async () => {
    mocks.getCurrentAdmin.mockResolvedValue({
      id: 2,
      username: "ops",
      email: "ops@primerides.in",
      name: "Ops",
      role: "staff",
      permissions: ["bookings.view"],
      isActive: true,
    });
    await AdminDashboardPage();
    expect(mocks.paymentFindMany).not.toHaveBeenCalled();
  });

  it("wires Hero location dropdowns and Homepage SEO Guide to live DB and CMS", () => {
    const heroSrc = read("src/components/HeroSection.tsx");
    const seoSrc = read("src/components/SeoContentSection.tsx");
    const cmsRouteSrc = read("src/app/api/v1/admin/cms/homepage/route.ts");
    expect(heroSrc).toContain("hasLiveLocations");
    expect(heroSrc).toContain("locations.map");
    expect(seoSrc).toContain("seoGuide?.heading");
    expect(seoSrc).toContain("displayTariffs");
    expect(cmsRouteSrc).toContain("getHomepageConfigAsync");
  });

  it("avoids inline empty-array default props that cause infinite useEffect loops when mounted without props", () => {
    const chartFiles = [
      "src/components/admin/charts/RevenueTrendAreaChart.tsx",
      "src/components/admin/charts/LocationPerformanceBarChart.tsx",
      "src/components/admin/charts/FleetUtilizationDonutChart.tsx",
    ];
    for (const file of chartFiles) {
      const src = read(file);
      expect(src).not.toMatch(/:\s*\w+\s*=\s*\[\]\s*,|data(?:7D|30D|12M)\s*=\s*\[\]/);
    }
  });
});
