import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, getLocationScopeWhere, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import PageContainer from "@/components/admin/ui/PageContainer";
import PageHeader from "@/components/admin/ui/PageHeader";
import AdminButton from "@/components/admin/ui/AdminButton";
import AdminDashboardOverview from "@/components/admin/AdminDashboardOverview";
import { Plus, Eye } from "lucide-react";

export const dynamic = "force-dynamic";

const CATEGORY_COLORS = [
  { color: "#c59b27", pastelBg: "#fdf5dd" },
  { color: "#0ea5e9", pastelBg: "#e0f2fe" },
  { color: "#10b981", pastelBg: "#d1fae5" },
  { color: "#f59e0b", pastelBg: "#fef3c7" },
];

export default async function AdminDashboardPage() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    redirect("/admin/login");
  }
  const canViewPayments = hasAdminPermission(admin, [
    ADMIN_PERMISSIONS.PAYMENTS_VIEW,
    ADMIN_PERMISSIONS.PAYMENTS_MANAGE,
  ]);

  const now = new Date();
  const oneYearAgo = new Date(now);
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
  const locWhere = getLocationScopeWhere(admin);
  const hubIdWhere = getLocationScopeWhere(admin, "id");
  const isScoped = Object.keys(locWhere).length > 0;

  // Fetch real database records in parallel (respecting location-wise staff scope)
  const [
    cars,
    locations,
    bookingsLastYear,
    settledPaymentsLastYear,
    pendingKyc,
    totalCustomers,
    verifiedCustomers,
    recentBookings,
  ] = await Promise.all([
    prisma.car.findMany({
      where: { deleted_at: null, ...locWhere },
      select: {
        id: true,
        name: true,
        location_id: true,
        fleet_count: true,
        is_available: true,
        category: { select: { name: true } },
      },
    }),
    prisma.location.findMany({
      where: { deleted_at: null, is_active: true, ...hubIdWhere },
      select: { id: true, city: true, name: true, address: true },
      orderBy: { sort_order: "asc" },
    }),
    prisma.booking.findMany({
      where: {
        deleted_at: null,
        created_at: { gte: oneYearAgo },
        ...locWhere,
      },
      select: {
        id: true,
        car_id: true,
        car_name: true,
        location_id: true,
        status: true,
        with_chauffeur: true,
        created_at: true,
      },
    }),
    canViewPayments
      ? prisma.payment.findMany({
          where: {
            status: { in: ["successful", "captured"] },
            payment_method: { not: "refund" },
            created_at: { gte: oneYearAgo },
            ...(isScoped ? { booking: { deleted_at: null, ...locWhere } } : {}),
          },
          select: {
            amount: true,
            created_at: true,
            booking: { select: { location_id: true } },
          },
        })
      : Promise.resolve([]),
    prisma.identityDocument.count({
      where: {
        status: "pending",
        deleted_at: null,
        ...(isScoped ? { customer: { bookings: { some: { deleted_at: null, ...locWhere } } } } : {}),
      },
    }),
    prisma.customerUser.count({
      where: {
        deleted_at: null,
        ...(isScoped ? { bookings: { some: { deleted_at: null, ...locWhere } } } : {}),
      },
    }),
    prisma.customerUser.count({
      where: {
        deleted_at: null,
        is_verified: true,
        ...(isScoped ? { bookings: { some: { deleted_at: null, ...locWhere } } } : {}),
      },
    }),
    prisma.booking.findMany({
      where: { deleted_at: null, ...locWhere },
      take: 6,
      orderBy: { created_at: "desc" },
      include: {
        car: true,
        customer: true,
        location: true,
      },
    }),
  ]);

  const totalCars = cars.length;
  const availableModels = cars.filter((c) => c.is_available).length;
  const totalUnits = cars.reduce((sum, c) => sum + Number(c.fleet_count || 1), 0);
  const availableUnits = cars
    .filter((c) => c.is_available)
    .reduce((sum, c) => sum + Number(c.fleet_count || 1), 0);

  const activeTrips = bookingsLastYear.filter((b) => b.status === "active").length;
  const confirmedUpcoming = bookingsLastYear.filter((b) => b.status === "confirmed").length;
  const activeBookings = activeTrips + confirmedUpcoming;
  const pendingBookings = bookingsLastYear.filter((b) => b.status === "pending").length;

  // Build real 7D / 30D / 12M revenue & booking series (settled payments only)
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const data7D = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
    const dayEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
    const rev = settledPaymentsLastYear
      .filter((p) => p.created_at >= dayStart && p.created_at <= dayEnd)
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const trips = bookingsLastYear.filter(
      (b) => b.created_at >= dayStart && b.created_at <= dayEnd && b.status !== "cancelled"
    ).length;
    data7D.push({ label: dayNames[dayStart.getDay()], revenue: rev, trips });
  }

  const data30D = [];
  for (let w = 3; w >= 0; w--) {
    const weekEnd = new Date(now.getTime() - w * 7 * 24 * 60 * 60 * 1000);
    const weekStart = new Date(weekEnd.getTime() - 7 * 24 * 60 * 60 * 1000);
    const rev = settledPaymentsLastYear
      .filter((p) => p.created_at >= weekStart && p.created_at < weekEnd)
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const trips = bookingsLastYear.filter(
      (b) => b.created_at >= weekStart && b.created_at < weekEnd && b.status !== "cancelled"
    ).length;
    data30D.push({ label: `W${4 - w}`, revenue: rev, trips });
  }

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const data12M = [];
  for (let i = 11; i >= 0; i--) {
    const m = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthStart = new Date(m.getFullYear(), m.getMonth(), 1);
    const monthEnd = new Date(m.getFullYear(), m.getMonth() + 1, 1);
    const rev = settledPaymentsLastYear
      .filter((p) => p.created_at >= monthStart && p.created_at < monthEnd)
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const trips = bookingsLastYear.filter(
      (b) => b.created_at >= monthStart && b.created_at < monthEnd && b.status !== "cancelled"
    ).length;
    data12M.push({ label: monthNames[m.getMonth()], revenue: rev, trips });
  }

  // Real Fleet Category Breakdown (unit-weighted from tbl_cars + tbl_car_categories)
  const catMap = new Map<string, number>();
  for (const c of cars) {
    const name = c.category?.name || "Uncategorized";
    catMap.set(name, (catMap.get(name) || 0) + Number(c.fleet_count || 1));
  }
  const categorySegments = Array.from(catMap.entries()).map(([name, count], idx) => ({
    id: `cat-${idx}`,
    name,
    count,
    percentage: totalUnits > 0 ? Math.round((count / totalUnits) * 100) : 0,
    color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length].color,
    pastelBg: CATEGORY_COLORS[idx % CATEGORY_COLORS.length].pastelBg,
  }));

  // Real Hub Performance & Revenue (computed strictly from tbl_locations, tbl_cars, tbl_bookings, tbl_payments)
  const carNameMap = new Map<number, string>(cars.map((c) => [c.id, c.name]));
  const hubMetrics = locations.map((loc, idx) => {
    const locCars = cars.filter((c) => c.location_id === loc.id);
    const activeCarsUnits = locCars.reduce((sum, c) => sum + Number(c.fleet_count || 1), 0);
    const locBookings = bookingsLastYear.filter((b) => b.location_id === loc.id);
    const nonCancelledBookings = locBookings.filter((b) => b.status !== "cancelled");
    const onTripCount = locBookings.filter((b) => b.status === "active").length;
    const utilizationRate =
      activeCarsUnits > 0 ? Math.min(100, Math.round((onTripCount / activeCarsUnits) * 100)) : 0;

    const settledRevenue = settledPaymentsLastYear
      .filter((p) => p.booking?.location_id === loc.id)
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const modelFrequency = new Map<string, number>();
    for (const b of nonCancelledBookings) {
      const modelName = (b.car_id ? carNameMap.get(b.car_id) : null) || b.car_name;
      if (modelName) {
        modelFrequency.set(modelName, (modelFrequency.get(modelName) || 0) + 1);
      }
    }
    let popularModel = "No bookings yet";
    let topCount = 0;
    for (const [modelName, freq] of modelFrequency.entries()) {
      if (freq > topCount) {
        topCount = freq;
        popularModel = modelName;
      }
    }

    return {
      id: loc.id,
      city: loc.city || loc.name,
      state: loc.address ? loc.address.slice(0, 42) : loc.name,
      activeCars: activeCarsUnits,
      onTripCount,
      utilizationRate,
      settledRevenue,
      bookingsCount: nonCancelledBookings.length,
      color: idx % 2 === 0 ? "#c59b27" : "#0ea5e9",
      popularModel,
    };
  });

  const sanitizedBookings = recentBookings.map((b: any) => ({
    id: b.id,
    booking_code: b.booking_code,
    total_amount: Number(b.total_amount),
    status: b.status,
    with_chauffeur: Boolean(b.with_chauffeur),
    customer: {
      full_name: b.full_name || b.customer?.full_name || "Customer",
      phone: b.phone || b.customer?.phone || "—",
    },
    car: {
      name: b.car?.name || b.car_name || "Vehicle",
      brand: b.car?.brand || null,
      fuel_type: b.car?.fuel_type || null,
    },
    location: b.location ? { name: b.location.name, city: b.location.city } : null,
  }));

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Operations Cockpit"
        title="Operations Dashboard"
        description="Real-time fleet inventory, multi-city reservations, KYC queue, and settled billing overview."
        actions={
          <>
            <AdminButton
              href="/admin/cars"
              variant="primary"
              size="sm"
              icon={<Plus className="w-4 h-4 me-1" />}
            >
              Add Vehicle
            </AdminButton>
            <AdminButton
              href="/admin/bookings"
              variant="secondary"
              size="sm"
              icon={<Eye className="w-4 h-4 me-1" />}
            >
              All Bookings
            </AdminButton>
          </>
        }
      />

      <AdminDashboardOverview
        stats={{
          totalCars,
          availableModels,
          totalUnits,
          availableUnits,
          activeBookings,
          activeTrips,
          pendingKyc,
          totalCustomers,
          verifiedCustomers,
        }}
        revenueTrend={{ data7D, data30D, data12M }}
        categorySegments={categorySegments}
        hubMetrics={hubMetrics}
        dispatchSummary={{
          activeTrips,
          confirmedUpcoming,
          pendingBookings,
          pendingKycDocs: pendingKyc,
        }}
        recentBookings={sanitizedBookings}
      />
    </PageContainer>
  );
}
