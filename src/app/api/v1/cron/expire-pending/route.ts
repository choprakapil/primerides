import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { expireStalePendingBookings } from "@/server/booking/cleanup";

function isAuthorizedCronRequest(authHeader: string | null, expectedSecret: string): boolean {
  if (!expectedSecret || !authHeader || !authHeader.startsWith("Bearer ")) {
    return false;
  }
  const provided = authHeader.slice("Bearer ".length).trim();
  const expectedBuf = Buffer.from(expectedSecret, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * POST /api/v1/cron/expire-pending
 *
 * Cron-triggered endpoint to expire stale pending bookings.
 * Secured by a mandatory shared CRON_SECRET header (fail-closed) to prevent unauthorized invocation.
 *
 * Designed to be called every 5 minutes via:
 *  - VPS system cron calling localhost with Authorization: Bearer <CRON_SECRET>
 *  - External cron service (e.g. cron-job.org, AWS EventBridge)
 *  - Kubernetes CronJob
 *
 * Request Headers:
 *   Authorization: Bearer <CRON_SECRET>
 *
 * Query Parameters:
 *   ttl: (optional) Override TTL in minutes (default: 30)
 */
export async function POST(request: NextRequest) {
  // 1. Authenticate cron request (fail-closed if CRON_SECRET is missing)
  const cronSecret = (process.env.CRON_SECRET || "").trim();
  const authHeader = request.headers.get("authorization");

  if (!isAuthorizedCronRequest(authHeader, cronSecret)) {
    return NextResponse.json(
      { error: "Unauthorized: invalid or missing CRON_SECRET." },
      { status: 401 }
    );
  }

  try {
    // 2. Parse optional TTL override
    const { searchParams } = new URL(request.url);
    const ttlParam = searchParams.get("ttl");
    const ttlMinutes = ttlParam ? Math.max(5, Math.min(1440, parseInt(ttlParam, 10) || 30)) : 30;

    // 3. Execute cleanup
    const result = await expireStalePendingBookings(ttlMinutes);

    return NextResponse.json({
      success: true,
      message: `Expired ${result.expiredCount} stale pending booking(s), sent ${result.remindedCount} payment reminder(s).`,
      expiredCount: result.expiredCount,
      expiredBookingCodes: result.expiredBookingCodes,
      remindedCount: result.remindedCount,
      remindedBookingCodes: result.remindedBookingCodes,
      ttlMinutes,
      executedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error("[Cron:ExpirePending] Error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Internal cleanup error." },
      { status: 500 }
    );
  }
}

// Also support GET for simple external cron services that only support GET
export async function GET(request: NextRequest) {
  return POST(request);
}
