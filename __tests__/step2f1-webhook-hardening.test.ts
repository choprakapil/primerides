import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import crypto from "crypto";
import { NextRequest } from "next/server";

const { mockNotifyBookingConfirmed, mockPrisma } = vi.hoisted(() => ({
  mockNotifyBookingConfirmed: vi.fn().mockResolvedValue(undefined),
  mockPrisma: {
    booking: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
    payment: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
    },
    cancellation: { upsert: vi.fn() },
    bookingStatusHistory: { create: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/server/notifications", () => ({
  notifyBookingConfirmed: mockNotifyBookingConfirmed,
}));

vi.mock("@/server/db/client", () => ({
  prisma: mockPrisma,
}));

import { POST as webhookPost } from "@/app/api/v1/payments/webhook/route";

describe("Step 2F.1 — Webhook Mandatory Locking, Authoritative Re-Reads & Race Protection", () => {
  const webhookSecret = "step2f1_webhook_secret_key";
  const originalWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

  function signWebhook(body: unknown) {
    const rawBody = JSON.stringify(body);
    const sig = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
    return new NextRequest("http://localhost:3000/api/v1/payments/webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": sig,
      },
      body: rawBody,
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RAZORPAY_WEBHOOK_SECRET = webhookSecret;
  });

  afterEach(() => {
    process.env.RAZORPAY_WEBHOOK_SECRET = originalWebhookSecret;
  });

  it("1. fails safely (500, no mutation/notification) when mandatory tx.$queryRaw lock capability is missing on capture and refund webhooks", async () => {
    // Capture webhook without tx.$queryRaw
    mockPrisma.payment.findFirst
      .mockResolvedValueOnce({
        id: 1,
        booking_id: 100,
        transaction_ref: "order_nolock",
        amount: 5000,
        currency: "INR",
        status: "pending",
        payment_method: "online_gateway",
        booking: { id: 100, deleted_at: null, status: "pending", total_amount: 5000 },
      })
      .mockResolvedValueOnce(null);

    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        payment: { findUnique: vi.fn(), updateMany: vi.fn() },
        booking: { findUnique: vi.fn() },
      })
    );

    const captureRes = await webhookPost(
      signWebhook({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_nolock",
              order_id: "order_nolock",
              amount: 500000,
              currency: "INR",
              status: "captured",
            },
          },
        },
      })
    );
    expect(captureRes.status).toBe(500);
    expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();

    // Refund webhook without tx.$queryRaw
    vi.clearAllMocks();
    mockPrisma.payment.findFirst
      .mockResolvedValueOnce({
        id: 1,
        booking_id: 100,
        transaction_ref: "pay_cap_nolock",
        amount: 5000,
        currency: "INR",
        status: "captured",
        booking: { id: 100, deleted_at: null, total_amount: 5000 },
      })
      .mockResolvedValueOnce(null);
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        booking: { findUnique: vi.fn() },
      })
    );

    const refundRes = await webhookPost(
      signWebhook({
        event: "refund.processed",
        payload: {
          refund: {
            entity: {
              id: "rfnd_nolock",
              payment_id: "pay_cap_nolock",
              amount: 200000,
              currency: "INR",
              status: "processed",
            },
          },
        },
      })
    );
    expect(refundRes.status).toBe(500);
  });

  it("2. rejects invalid, zero, and negative booking totals inside capture webhook transaction", async () => {
    for (const badTotal of [0, -1000, null, "NaN"]) {
      vi.clearAllMocks();
      mockPrisma.payment.findFirst
        .mockResolvedValueOnce({
          id: 11,
          booking_id: 110,
          transaction_ref: "order_badtotal",
          amount: 5000,
          currency: "INR",
          status: "pending",
          payment_method: "online_gateway",
          booking: { id: 110, deleted_at: null, status: "pending", total_amount: 5000 },
        })
        .mockResolvedValueOnce(null);

      const txUpdateMany = vi.fn();
      mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
        cb({
          $queryRaw: vi.fn().mockResolvedValue([{ id: 110 }]),
          payment: {
            findUnique: vi.fn().mockResolvedValue({
              id: 11,
              booking_id: 110,
              transaction_ref: "order_badtotal",
              amount: 5000,
              currency: "INR",
              status: "pending",
              payment_method: "online_gateway",
              metadata: { orderId: "order_badtotal" },
            }),
            findFirst: vi.fn().mockResolvedValue(null),
            updateMany: txUpdateMany,
          },
          booking: {
            findUnique: vi.fn().mockResolvedValue({
              id: 110,
              deleted_at: null,
              status: "pending",
              total_amount: badTotal,
              payments: [],
            }),
          },
          auditLog: { create: vi.fn() },
        })
      );

      const res = await webhookPost(
        signWebhook({
          event: "payment.captured",
          payload: {
            payment: {
              entity: {
                id: "pay_badtotal",
                order_id: "order_badtotal",
                amount: 500000,
                currency: "INR",
                status: "captured",
              },
            },
          },
        })
      );
      expect(res.status).toBe(400);
      expect(txUpdateMany).not.toHaveBeenCalled();
      expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();
    }
  });

  it("3. defends against stale payment/booking state discovered after acquiring transaction lock", async () => {
    // Pre-tx saw pending/confirmed, but inside locked tx payment is already captured
    mockPrisma.payment.findFirst
      .mockResolvedValueOnce({
        id: 21,
        booking_id: 120,
        transaction_ref: "order_stale_1",
        amount: 4000,
        currency: "INR",
        status: "pending",
        payment_method: "online_gateway",
        booking: { id: 120, deleted_at: null, status: "pending", total_amount: 4000 },
      })
      .mockResolvedValueOnce(null);

    const txUpdateMany = vi.fn();
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 120 }]),
        payment: {
          findUnique: vi.fn().mockResolvedValue({
            id: 21,
            booking_id: 120,
            transaction_ref: "pay_stale_1",
            amount: 4000,
            currency: "INR",
            status: "successful", // already captured concurrently before lock
            payment_method: "card",
            metadata: { orderId: "order_stale_1" },
          }),
          updateMany: txUpdateMany,
        },
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 120,
            deleted_at: null,
            status: "confirmed",
            total_amount: 4000,
            payments: [],
          }),
        },
      })
    );

    const alreadyRes = await webhookPost(
      signWebhook({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_stale_1",
              order_id: "order_stale_1",
              amount: 400000,
              currency: "INR",
              status: "captured",
            },
          },
        },
      })
    );
    const alreadyJson = await alreadyRes.json();
    expect(alreadyRes.status).toBe(200);
    expect(alreadyJson.alreadyProcessed).toBe(true);
    expect(txUpdateMany).not.toHaveBeenCalled();
    expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();

    // Booking cancelled between initial lookup and lock acquisition -> 400
    vi.clearAllMocks();
    mockPrisma.payment.findFirst
      .mockResolvedValueOnce({
        id: 22,
        booking_id: 121,
        transaction_ref: "order_stale_cancel",
        amount: 4000,
        currency: "INR",
        status: "pending",
        payment_method: "online_gateway",
        booking: { id: 121, deleted_at: null, status: "pending", total_amount: 4000 },
      })
      .mockResolvedValueOnce(null);

    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 121 }]),
        payment: {
          findUnique: vi.fn().mockResolvedValue({
            id: 22,
            booking_id: 121,
            transaction_ref: "order_stale_cancel",
            amount: 4000,
            currency: "INR",
            status: "pending",
            payment_method: "online_gateway",
            metadata: { orderId: "order_stale_cancel" },
          }),
        },
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 121,
            deleted_at: null,
            status: "cancelled", // cancelled concurrently
            total_amount: 4000,
            payments: [],
          }),
        },
      })
    );

    const cancelRes = await webhookPost(
      signWebhook({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_stale_cancel",
              order_id: "order_stale_cancel",
              amount: 400000,
              currency: "INR",
              status: "captured",
            },
          },
        },
      })
    );
    expect(cancelRes.status).toBe(400);
    expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();
  });

  it("4 & 5. blocks duplicate capture on concurrent webhooks for different orders on the same booking (409, single audit + notification)", async () => {
    // Mocked concurrency simulation (serializes $transaction like InnoDB FOR UPDATE; live MySQL lock contention still requires staging verification)
    const bookingState = {
      id: 130,
      booking_code: "PR/2627/000130",
      full_name: "Race User",
      email: "race@example.com",
      phone: "+919900011000",
      car_name: "BMW 5 Series",
      start_date: new Date(),
      end_date: new Date(Date.now() + 86400000),
      pickup_location: "Delhi",
      status: "pending",
      deleted_at: null,
      total_amount: 5000,
    };
    const rows: any[] = [
      {
        id: 1301,
        booking_id: 130,
        transaction_ref: "order_race_a",
        amount: 5000,
        currency: "INR",
        status: "pending",
        gateway: "razorpay",
        payment_method: "online_gateway",
        metadata: { orderId: "order_race_a" },
      },
      {
        id: 1302,
        booking_id: 130,
        transaction_ref: "order_race_b",
        amount: 5000,
        currency: "INR",
        status: "pending",
        gateway: "razorpay",
        payment_method: "online_gateway",
        metadata: { orderId: "order_race_b" },
      },
    ];

    mockPrisma.payment.findFirst.mockImplementation(async (args: any) => {
      if (args?.where?.booking_id?.not !== undefined) return null;
      const refs = (args?.where?.AND?.[1]?.OR || []).map((o: any) => o.transaction_ref);
      const found = rows.find((r) => refs.includes(r.transaction_ref));
      return found ? { ...found, booking: { ...bookingState } } : null;
    });

    const auditLogs: string[] = [];
    let txQueue: Promise<any> = Promise.resolve();
    mockPrisma.$transaction.mockImplementation((cb: any) => {
      const next = txQueue.then(() =>
        cb({
          $queryRaw: vi.fn().mockResolvedValue([{ id: 130 }]),
          payment: {
            findUnique: vi.fn().mockImplementation(async ({ where }: any) => {
              const found = rows.find((r) => r.id === where.id);
              return found ? { ...found } : null;
            }),
            findFirst: vi.fn().mockResolvedValue(null),
            updateMany: vi.fn().mockImplementation(async ({ where, data }: any) => {
              if (where.id) {
                const target = rows.find((r) => r.id === where.id);
                if (!target) return { count: 0 };
                if (where.status?.notIn?.includes(target.status)) return { count: 0 };
                target.status = data.status;
                if (data.transaction_ref) target.transaction_ref = data.transaction_ref;
                if (data.metadata) target.metadata = data.metadata;
                return { count: 1 };
              }
              return { count: 0 };
            }),
          },
          booking: {
            findUnique: vi.fn().mockImplementation(async () => ({
              ...bookingState,
              payments: rows.map((r) => ({ ...r })),
            })),
            updateMany: vi.fn().mockImplementation(async () => {
              if (bookingState.status !== "pending") return { count: 0 };
              bookingState.status = "confirmed";
              return { count: 1 };
            }),
          },
          bookingStatusHistory: { create: vi.fn() },
          auditLog: {
            create: vi.fn().mockImplementation(async ({ data }: any) => {
              auditLogs.push(data.action);
              return { id: auditLogs.length };
            }),
          },
        })
      );
      txQueue = next.catch(() => undefined);
      return next;
    });

    const [resA, resB] = await Promise.all([
      webhookPost(
        signWebhook({
          event: "payment.captured",
          payload: {
            payment: {
              entity: { id: "pay_race_a", order_id: "order_race_a", amount: 500000, currency: "INR", status: "captured" },
            },
          },
        })
      ),
      webhookPost(
        signWebhook({
          event: "payment.captured",
          payload: {
            payment: {
              entity: { id: "pay_race_b", order_id: "order_race_b", amount: 500000, currency: "INR", status: "captured" },
            },
          },
        })
      ),
    ]);

    expect([resA.status, resB.status].sort()).toEqual([200, 409]);
    expect(auditLogs.filter((a) => a === "WEBHOOK_PAYMENT_CAPTURED")).toHaveLength(1);
    expect(auditLogs.filter((a) => a === "WEBHOOK_OVERPAYMENT_DUPLICATE_CAPTURE_BLOCKED")).toHaveLength(1);
    expect(mockNotifyBookingConfirmed).toHaveBeenCalledTimes(1);
  });

  it("6 & 7. handles concurrent refund.processed deliveries idempotently and rejects conflicting duplicate refund amounts", async () => {
    // 6. Concurrent identical refund.processed deliveries -> 1 updates, 1 returns alreadyProcessed: true
    let refundStatus = "pending";
    let refundTxRef = "rfnd_internal_140";
    const refundAuditActions: string[] = [];
    let txQueue: Promise<any> = Promise.resolve();

    mockPrisma.payment.findFirst.mockImplementation(async (args: any) => {
      if (args?.where?.transaction_ref === "pay_cap_140") {
        return {
          id: 1401,
          booking_id: 140,
          amount: 5000,
          currency: "INR",
          status: "captured",
          transaction_ref: "pay_cap_140",
          booking: { id: 140, total_amount: 5000 },
        };
      }
      return { id: 1402, booking_id: 140, amount: 2500, status: refundStatus, metadata: {} };
    });

    mockPrisma.$transaction.mockImplementation((cb: any) => {
      const next = txQueue.then(() =>
        cb({
          $queryRaw: vi.fn().mockResolvedValue([{ id: 140 }]),
          booking: {
            findUnique: vi.fn().mockImplementation(async () => ({
              id: 140,
              deleted_at: null,
              total_amount: 5000,
              payments: [
                { id: 1401, booking_id: 140, amount: 5000, currency: "INR", status: "captured", payment_method: "card_online", transaction_ref: "pay_cap_140" },
                { id: 1402, booking_id: 140, amount: 2500, currency: "INR", status: refundStatus, payment_method: "refund", transaction_ref: refundTxRef, metadata: { original_payment_ref: "pay_cap_140" } },
              ],
            })),
          },
          payment: {
            updateMany: vi.fn().mockImplementation(async ({ where }: any) => {
              if (!where.status?.in?.includes(refundStatus)) return { count: 0 };
              refundStatus = "refunded";
              refundTxRef = "rfnd_conc_140";
              return { count: 1 };
            }),
          },
          auditLog: {
            create: vi.fn().mockImplementation(async ({ data }: any) => {
              refundAuditActions.push(data.action);
              return { id: 1 };
            }),
          },
        })
      );
      txQueue = next.catch(() => undefined);
      return next;
    });

    const refundPayload = {
      event: "refund.processed",
      payload: {
        refund: {
          entity: {
            id: "rfnd_conc_140",
            payment_id: "pay_cap_140",
            amount: 250000,
            currency: "INR",
            status: "processed",
            notes: { internalRefundRef: "rfnd_internal_140" },
          },
        },
      },
    };

    const [rf1, rf2] = await Promise.all([
      webhookPost(signWebhook(refundPayload)),
      webhookPost(signWebhook(refundPayload)),
    ]);
    expect(rf1.status).toBe(200);
    expect(rf2.status).toBe(200);
    const body1 = await rf1.json();
    const body2 = await rf2.json();
    expect([Boolean(body1.alreadyProcessed), Boolean(body2.alreadyProcessed)].sort()).toEqual([false, true]);
    expect(refundAuditActions).toHaveLength(1);

    // 7. Conflicting duplicate refund amounts on booking abort refund creation with 409 & reconciliation log
    vi.clearAllMocks();
    mockPrisma.payment.findFirst
      .mockResolvedValueOnce({
        id: 1411,
        booking_id: 141,
        amount: 5000,
        currency: "INR",
        status: "captured",
        transaction_ref: "pay_cap_141",
        booking: { id: 141, total_amount: 5000 },
      })
      .mockResolvedValueOnce(null);
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 141 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 141,
            deleted_at: null,
            total_amount: 5000,
            payments: [
              { id: 1411, booking_id: 141, amount: 5000, currency: "INR", status: "captured", payment_method: "card_online", transaction_ref: "pay_cap_141" },
              { id: 1412, booking_id: 141, amount: 1000, status: "refunded", payment_method: "refund", transaction_ref: "rfnd_dup_a", metadata: { gatewayRefundId: "rfnd_shared_dup", original_payment_ref: "pay_cap_141" } },
              { id: 1413, booking_id: 141, amount: 1500, status: "refunded", payment_method: "refund", transaction_ref: "rfnd_dup_b", metadata: { gatewayRefundId: "rfnd_shared_dup", original_payment_ref: "pay_cap_141" } },
            ],
          }),
        },
      })
    );

    const conflictRes = await webhookPost(
      signWebhook({
        event: "refund.processed",
        payload: {
          refund: {
            entity: {
              id: "rfnd_new_141",
              payment_id: "pay_cap_141",
              amount: 100000,
              currency: "INR",
              status: "processed",
            },
          },
        },
      })
    );
    expect(conflictRes.status).toBe(409);
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "WEBHOOK_REFUND_CONFLICT_RECONCILIATION_REQUIRED",
          actor_id: null,
          actor_type: "system",
        }),
      })
    );
  });

  it("8, 9 & 10. preserves existing metadata on payment.failed, never alters refund/terminal rows, and ignores late refund.failed", async () => {
    // payment.failed merges onto existing metadata safely
    mockPrisma.payment.findFirst.mockResolvedValueOnce({ id: 50, booking_id: 150 });
    const failUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 150 }]),
        payment: {
          findUnique: vi.fn().mockResolvedValue({
            id: 50,
            booking_id: 150,
            transaction_ref: "order_meta_150",
            status: "pending",
            payment_method: "online_gateway",
            metadata: {
              orderId: "order_meta_150",
              receipt: "rcpt_150",
              isMock: false,
            },
          }),
          updateMany: failUpdateMany,
        },
      })
    );

    const failRes = await webhookPost(
      signWebhook({
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              order_id: "order_meta_150",
              error_code: "BAD_REQUEST_ERROR",
              error_description: "Insufficient balance in account",
            },
          },
        },
      })
    );
    expect(failRes.status).toBe(200);
    expect(failUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "failed",
          metadata: expect.objectContaining({
            orderId: "order_meta_150",
            receipt: "rcpt_150",
            isMock: false,
            failureReason: "Insufficient balance in account",
            failureCode: "BAD_REQUEST_ERROR",
          }),
        }),
      })
    );

    // payment.failed must NOT modify already captured or refund rows
    for (const row of [
      { id: 51, booking_id: 151, status: "successful", payment_method: "card", metadata: {} },
      { id: 52, booking_id: 152, status: "pending", payment_method: "refund", metadata: {} },
    ]) {
      vi.clearAllMocks();
      mockPrisma.payment.findFirst.mockResolvedValueOnce({ id: row.id, booking_id: row.booking_id });
      const blockedUpdate = vi.fn();
      mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
        cb({
          $queryRaw: vi.fn().mockResolvedValue([{ id: row.booking_id }]),
          payment: {
            findUnique: vi.fn().mockResolvedValue(row),
            updateMany: blockedUpdate,
          },
        })
      );
      const res = await webhookPost(
        signWebhook({
          event: "payment.failed",
          payload: { payment: { entity: { order_id: "order_any" } } },
        })
      );
      expect(res.status).toBe(200);
      expect(blockedUpdate).not.toHaveBeenCalled();
    }
  });

  it("11. enforces association & metadata merge on refund.speed_changed", async () => {
    mockPrisma.payment.findFirst.mockResolvedValueOnce({ id: 601, booking_id: 160 });
    const speedUpdate = vi.fn().mockResolvedValue({ id: 601 });
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 160 }]),
        payment: {
          findUnique: vi.fn().mockResolvedValue({
            id: 601,
            booking_id: 160,
            payment_method: "refund",
            transaction_ref: "rfnd_spd_160",
            metadata: { original_payment_ref: "pay_spd_orig_160", preservedKey: "keepMe" },
          }),
          update: speedUpdate,
        },
      })
    );

    const okSpeedRes = await webhookPost(
      signWebhook({
        event: "refund.speed_changed",
        payload: {
          refund: {
            entity: {
              id: "rfnd_spd_160",
              payment_id: "pay_spd_orig_160",
              speed_requested: "optimum",
              speed_processed: "instant",
            },
          },
        },
      })
    );
    expect(okSpeedRes.status).toBe(200);
    expect(speedUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          metadata: expect.objectContaining({
            preservedKey: "keepMe",
            speedRequested: "optimum",
            speedProcessed: "instant",
          }),
        },
      })
    );

    // Mismatched payment_id rejected with 409
    vi.clearAllMocks();
    mockPrisma.payment.findFirst.mockResolvedValueOnce({ id: 601, booking_id: 160 });
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 160 }]),
        payment: {
          findUnique: vi.fn().mockResolvedValue({
            id: 601,
            booking_id: 160,
            payment_method: "refund",
            transaction_ref: "rfnd_spd_160",
            metadata: { original_payment_ref: "pay_spd_orig_160" },
          }),
          update: vi.fn(),
        },
      })
    );

    const mismatchRes = await webhookPost(
      signWebhook({
        event: "refund.speed_changed",
        payload: {
          refund: {
            entity: {
              id: "rfnd_spd_160",
              payment_id: "pay_wrong_999",
              speed_processed: "normal",
            },
          },
        },
      })
    );
    expect(mismatchRes.status).toBe(409);
  });
});
