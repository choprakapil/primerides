import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess } from "@/server/utils/api-response";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) {
      return apiError("Unauthorized", 401);
    }

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.PAYMENTS_VIEW)) {
      return apiError("Forbidden: You lack payments.view permission.", 403);
    }

    // 1. Fetch settled payments (captured + successful; never pending/
    // failed/refunded) and bookings within 1-year trailing window.
    // WS8.1: figures below are computed from these records only — zero
    // revenue/trips are reported as zero (no simulated floors, Q21).
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

    const rawPayments = await Promise.all([
      prisma.payment.findMany({
        where: {
          status: { in: ["successful", "captured"] },
          created_at: { gte: oneYearAgo },
        },
        select: { amount: true, created_at: true, payment_method: true },
        orderBy: { created_at: "asc" },
        take: 5000,
      }),
      prisma.booking.findMany({
        where: {
          created_at: { gte: oneYearAgo },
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

    // Calculate dynamic 7D
    const now = new Date();
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const last7Days: { label: string; revenue: number; trips: number }[] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dayStart = new Date(d.setHours(0, 0, 0, 0));
      const dayEnd = new Date(d.setHours(23, 59, 59, 999));
      const label = dayNames[dayStart.getDay()];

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

    // Calculate dynamic 12M (last 12 calendar months from records)
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const months: { label: string; revenue: number; trips: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const m = new Date();
      m.setDate(1);
      m.setMonth(m.getMonth() - i);
      const label = monthNames[m.getMonth()];
      const monthStart = new Date(m.getFullYear(), m.getMonth(), 1);
      const monthEnd = new Date(m.getFullYear(), m.getMonth() + 1, 1);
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
