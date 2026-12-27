import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, getLocationScopeWhere, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess } from "@/server/utils/api-response";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) {
      return apiError("Unauthorized", 401);
    }

    if (!hasAdminPermission(admin, [ADMIN_PERMISSIONS.PAYMENTS_VIEW, ADMIN_PERMISSIONS.PAYMENTS_MANAGE])) {
      return apiError("Forbidden: You lack payments permission.", 403);
    }

    // 1. Fetch settled payments (captured + successful; never pending/
    // failed/refunded) and bookings within 1-year trailing window.
    // WS8.1: figures below are computed from these records only — zero
    // revenue/trips are reported as zero (no simulated floors, Q21).
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    const bookingLocScope = getLocationScopeWhere(admin);

    const rawPayments = await Promise.all([
      prisma.payment.findMany({
        where: {
          status: { in: ["successful", "captured"] },
          created_at: { gte: oneYearAgo },
          ...(Object.keys(bookingLocScope).length > 0
            ? { booking: { deleted_at: null, ...bookingLocScope } }
            : {}),
        },
        select: { amount: true, created_at: true, payment_method: true },
        orderBy: { created_at: "asc" },
        take: 5000,
      }),
      prisma.booking.findMany({
        where: {
          created_at: { gte: oneYearAgo },
          ...bookingLocScope,
        },
        select: { id: true, total_amount: true, created_at: true, status: true, deleted_at: true },
        orderBy: { created_at: "asc" },
        take: 5000,
      }),
    ]);

    const payments = (rawPayments[0] || []).filter((p: any) => p.payment_method !== "refund");
    const bookings = (rawPayments[1] || []).filter(
      (b: any) => !b.deleted_at && b.status !== "cancelled"
    );

    // Calculate dynamic 7D using IST (+05:30) day boundaries
    const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
    const now = new Date();
    const istNow = new Date(now.getTime() + IST_OFFSET_MS);
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const last7Days: { label: string; revenue: number; trips: number }[] = [];

    for (let i = 6; i >= 0; i--) {
      const istDay = new Date(Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate() - i));
      const isoDate = istDay.toISOString().slice(0, 10);
      const dayStart = new Date(`${isoDate}T00:00:00+05:30`);
      const dayEnd = new Date(`${isoDate}T23:59:59.999+05:30`);
      const label = dayNames[istDay.getUTCDay()];

      const dayPayments = payments.filter(
        (p) => p.created_at >= dayStart && p.created_at <= dayEnd
      );
      const dayBookings = bookings.filter(
        (b) => b.created_at >= dayStart && b.created_at <= dayEnd
      );

      const rev = dayPayments.reduce((sum, p) => sum + Number(p.amount), 0);
      last7Days.push({
        label,
        revenue: rev,
        trips: dayBookings.length,
      });
    }

    // Calculate dynamic 30D (4 trailing 7-day weeks, oldest → newest)
    const weeks: { label: string; revenue: number; trips: number }[] = [];
    for (let w = 3; w >= 0; w--) {
      const weekEnd = new Date(now.getTime() - w * 7 * 24 * 60 * 60 * 1000);
      const weekStart = new Date(weekEnd.getTime() - 7 * 24 * 60 * 60 * 1000);
      const weekPayments = payments.filter(
        (p) => p.created_at >= weekStart && p.created_at < weekEnd
      );
      const weekBookings = bookings.filter(
        (b) => b.created_at >= weekStart && b.created_at < weekEnd
      );
      weeks.push({
        label: `W${4 - w}`,
        revenue: weekPayments.reduce((sum, p) => sum + Number(p.amount), 0),
        trips: weekBookings.length,
      });
    }

    // Calculate dynamic 12M (last 12 IST calendar months)
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const months: { label: string; revenue: number; trips: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const istMonthRef = new Date(Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth() - i, 1));
      const nextIstMonthRef = new Date(Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth() - i + 1, 1));
      const y1 = istMonthRef.getUTCFullYear();
      const m1 = String(istMonthRef.getUTCMonth() + 1).padStart(2, "0");
      const y2 = nextIstMonthRef.getUTCFullYear();
      const m2 = String(nextIstMonthRef.getUTCMonth() + 1).padStart(2, "0");
      const label = monthNames[istMonthRef.getUTCMonth()];
      const monthStart = new Date(`${y1}-${m1}-01T00:00:00+05:30`);
      const monthEnd = new Date(`${y2}-${m2}-01T00:00:00+05:30`);
      const monthPayments = payments.filter(
        (p) => p.created_at >= monthStart && p.created_at < monthEnd
      );
      const monthBookings = bookings.filter(
        (b) => b.created_at >= monthStart && b.created_at < monthEnd
      );
      months.push({
        label,
        revenue: monthPayments.reduce((sum, p) => sum + Number(p.amount), 0),
        trips: monthBookings.length,
      });
    }

    return apiSuccess({
      data7D: last7Days,
      data30D: weeks,
      data12M: months,
      summary: {
        totalRevenue: payments.reduce((acc, p) => acc + Number(p.amount), 0),
        totalTrips: bookings.length,
      },
    });
  } catch (error: any) {
    console.error("Dashboard revenue API error:", error);
    return apiError(error.message || "Failed to fetch dashboard revenue", 500);
  }
}
