import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  expireStalePendingBookings: vi.fn(),
}));

vi.mock("@/server/booking/cleanup", () => ({
  expireStalePendingBookings: mocks.expireStalePendingBookings,
}));

import { POST, GET } from "@/app/api/v1/cron/expire-pending/route";

const ORIGINAL_ENV = { ...process.env };

describe("/api/v1/cron/expire-pending fail-closed CRON_SECRET", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...ORIGINAL_ENV };
    mocks.expireStalePendingBookings.mockResolvedValue({
      expiredCount: 0,
      expiredBookingCodes: [],
    });
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("rejects requests with 401 when CRON_SECRET is missing", async () => {
    delete process.env.CRON_SECRET;
    const res = await POST(
      new NextRequest("http://127.0.0.1:3000/api/v1/cron/expire-pending", { method: "POST" })
    );
    expect(res.status).toBe(401);
    expect(mocks.expireStalePendingBookings).not.toHaveBeenCalled();
  });

  it("rejects requests with 401 when bearer secret does not match", async () => {
    process.env.CRON_SECRET = "correct-cron-secret-value";
    const res = await GET(
      new NextRequest("http://127.0.0.1:3000/api/v1/cron/expire-pending", {
        headers: { authorization: "Bearer wrong-cron-secret-value" },
      })
    );
    expect(res.status).toBe(401);
    expect(mocks.expireStalePendingBookings).not.toHaveBeenCalled();
  });

  it("executes expireStalePendingBookings when bearer CRON_SECRET matches", async () => {
    process.env.CRON_SECRET = "correct-cron-secret-value";
    const res = await POST(
      new NextRequest("http://127.0.0.1:3000/api/v1/cron/expire-pending?ttl=45", {
        method: "POST",
        headers: { authorization: "Bearer correct-cron-secret-value" },
      })
    );
    expect(res.status).toBe(200);
    expect(mocks.expireStalePendingBookings).toHaveBeenCalledWith(45);
  });
});
