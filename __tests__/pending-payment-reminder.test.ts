import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getCurrentCustomer: vi.fn(),
  siteSettingStore: new Set<string>(),
  bookingFindFirst: vi.fn(),
  bookingFindMany: vi.fn(),
  notifyPaymentPendingReminder: vi.fn(),
}));

vi.mock("@/server/auth/customer", () => ({
  getCurrentCustomer: mocks.getCurrentCustomer,
}));

vi.mock("@/server/notifications", () => ({
  notifyPaymentPendingReminder: mocks.notifyPaymentPendingReminder,
}));

vi.mock("@/server/db/client", () => {
  const tx = {
    booking: {
      findFirst: mocks.bookingFindFirst,
      findMany: mocks.bookingFindMany,
      update: vi.fn(),
    },
    cancellation: { upsert: vi.fn() },
    bookingStatusHistory: { create: vi.fn() },
    siteSetting: {
      create: vi.fn(async ({ data }: any) => {
        if (mocks.siteSettingStore.has(data.key)) {
          const err: any = new Error("Unique constraint failed");
          err.code = "P2002";
          throw err;
        }
        mocks.siteSettingStore.add(data.key);
        return { id: 1, key: data.key, value: data.value };
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        mocks.siteSettingStore.delete(where.key);
        return { count: 1 };
      }),
    },
  };
  return {
    prisma: {
      ...tx,
      $transaction: vi.fn(async (cb: any) => cb(tx)),
    },
  };
});

import { POST as abandonedReminderRoute } from "@/app/api/v1/payments/abandoned-reminder/route";
import { expireStalePendingBookings } from "@/server/booking/cleanup";

describe("Pending Payment Abandoned Reminder & 5-Min Cron Safety Net", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.siteSettingStore.clear();
    mocks.getCurrentCustomer.mockResolvedValue({
      id: 7,
      fullName: "Kapil Chopra",
      phone: "7015312155",
      email: "kapil@example.com",
    });
    mocks.notifyPaymentPendingReminder.mockResolvedValue(undefined);
  });

  it("sends a one-time reminder on abandoned checkout and deduplicates duplicate dismiss calls", async () => {
    mocks.bookingFindFirst.mockResolvedValue({
      id: 501,
      booking_code: "PR/2627/000501",
      status: "pending",
      customer_id: 7,
      full_name: "Kapil Chopra",
      phone: "7015312155",
      email: "kapil@example.com",
      car_name: "Mahindra Thar ROXX",
      total_amount: 5500,
      created_at: new Date(Date.now() - 2 * 60 * 1000),
      payments: [],
    });

    const firstRes = await abandonedReminderRoute(
      new NextRequest("http://localhost:3000/api/v1/payments/abandoned-reminder", {
        method: "POST",
        body: JSON.stringify({ bookingId: 501 }),
      })
    );
    expect(firstRes.status).toBe(200);
    const firstJson = await firstRes.json();
    expect(firstJson.data.sent).toBe(true);
    expect(mocks.notifyPaymentPendingReminder).toHaveBeenCalledTimes(1);

    // Second dismiss / pagehide beacon must NOT send a duplicate WhatsApp message
    const secondRes = await abandonedReminderRoute(
      new NextRequest("http://localhost:3000/api/v1/payments/abandoned-reminder", {
        method: "POST",
        body: JSON.stringify({ bookingId: 501 }),
      })
    );
    expect(secondRes.status).toBe(200);
    const secondJson = await secondRes.json();
    expect(secondJson.data.sent).toBe(false);
    expect(secondJson.data.reason).toBe("already_reminded");
    expect(mocks.notifyPaymentPendingReminder).toHaveBeenCalledTimes(1);
  });

  it("skips reminder if booking is already paid or has manual UPI UTR pending", async () => {
    mocks.bookingFindFirst.mockResolvedValue({
      id: 502,
      booking_code: "PR/2627/000502",
      status: "pending",
      customer_id: 7,
      full_name: "Kapil Chopra",
      phone: "7015312155",
      email: null,
      car_name: "Maruti Baleno CNG",
      total_amount: 2200,
      created_at: new Date(),
      payments: [{ status: "pending", amount: 2200, gateway: "manual_upi" }],
    });

    const res = await abandonedReminderRoute(
      new NextRequest("http://localhost:3000/api/v1/payments/abandoned-reminder", {
        method: "POST",
        body: JSON.stringify({ bookingId: 502 }),
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.sent).toBe(false);
    expect(json.data.reason).toBe("already_paid_or_submitted");
    expect(mocks.notifyPaymentPendingReminder).not.toHaveBeenCalled();
  });

  it("sends one-time reminder in 5-min cron for unpaid bookings 5..30 mins old without expiring them early", async () => {
    mocks.bookingFindMany
      .mockResolvedValueOnce([
        {
          id: 601,
          booking_code: "PR/2627/000601",
          customer_id: 7,
          full_name: "Kapil Chopra",
          phone: "7015312155",
          email: "kapil@example.com",
          car_name: "Fortuner 4x4",
          total_amount: 9500,
          created_at: new Date(Date.now() - 10 * 60 * 1000),
          payments: [],
        },
      ])
      .mockResolvedValueOnce([]); // no >30m stale bookings yet

    const result = await expireStalePendingBookings(30);
    expect(result.remindedCount).toBe(1);
    expect(result.remindedBookingCodes).toEqual(["PR/2627/000601"]);
    expect(result.expiredCount).toBe(0);
    expect(mocks.notifyPaymentPendingReminder).toHaveBeenCalledTimes(1);
  });
});
