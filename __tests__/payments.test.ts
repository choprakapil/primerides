import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextRequest } from "next/server";

const {
  mockGetCurrentCustomer,
  mockGetCurrentAdmin,
  mockHasAdminPermission,
  mockPaymentRateLimiter,
  mockNotifyBookingConfirmed,
  mockPaymentsFetch,
  mockPaymentsRefund,
  mockPrisma,
} = vi.hoisted(() => ({
  mockGetCurrentCustomer: vi.fn(),
  mockGetCurrentAdmin: vi.fn(),
  mockHasAdminPermission: vi.fn().mockReturnValue(true),
  mockPaymentRateLimiter: vi.fn().mockResolvedValue(null),
  mockNotifyBookingConfirmed: vi.fn().mockResolvedValue(undefined),
  mockPaymentsFetch: vi.fn(),
  mockPaymentsRefund: vi.fn(),
  mockPrisma: {
    booking: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    payment: { findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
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

vi.mock("razorpay", () => ({
  default: class MockRazorpay {
    payments = {
      fetch: mockPaymentsFetch,
      refund: mockPaymentsRefund,
    };
    orders = {
      create: vi.fn(),
    };
  },
}));

vi.mock("@/server/auth/customer", () => ({
  getCurrentCustomer: mockGetCurrentCustomer,
}));

vi.mock("@/server/auth/rbac", () => ({
  getCurrentAdmin: mockGetCurrentAdmin,
  hasAdminPermission: mockHasAdminPermission,
  ADMIN_PERMISSIONS: {
    BOOKINGS_MANAGE: "bookings.manage",
    PAYMENTS_MANAGE: "payments.manage",
  },
}));

vi.mock("@/lib/rateLimit", () => ({
  paymentRateLimiter: mockPaymentRateLimiter,
}));

vi.mock("@/server/notifications", () => ({
  notifyBookingConfirmed: mockNotifyBookingConfirmed,
}));

vi.mock("@/server/db/client", () => ({
  prisma: mockPrisma,
}));

import {
  isPaymentSimulationAllowed,
  isRazorpayConfigured,
  createRazorpayOrder,
  createRazorpayRefund,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from "@/server/payments/razorpay";
import { POST as verifyPaymentPost } from "@/app/api/v1/payments/verify/route";
import { POST as webhookPost } from "@/app/api/v1/payments/webhook/route";
import { POST as customerPaymentPost } from "@/app/api/v1/customer/payments/route";
import { POST as adminVerifyUtrPost } from "@/app/api/v1/admin/payments/[id]/verify/route";
import { POST as adminRefundPost } from "@/app/api/v1/admin/bookings/[id]/refund/route";

describe("Payment Module — Environment Boundaries & Signature Security", () => {
  const testSecret = "test_razorpay_secret_key_12345";
  const originalKeyId = process.env.RAZORPAY_KEY_ID;
  const originalSecret = process.env.RAZORPAY_KEY_SECRET;
  const originalNodeEnv = process.env.NODE_ENV;

  function setNodeEnv(value: string | undefined) {
    (process.env as Record<string, string | undefined>).NODE_ENV = value;
  }

  function signOrderPayment(orderId: string, paymentId: string, secret = testSecret) {
    return crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");
  }

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RAZORPAY_KEY_ID = "rzp_live_mock_key_id";
    process.env.RAZORPAY_KEY_SECRET = testSecret;
    setNodeEnv("test");
  });

  afterEach(() => {
    process.env.RAZORPAY_KEY_ID = originalKeyId;
    process.env.RAZORPAY_KEY_SECRET = originalSecret;
    setNodeEnv(originalNodeEnv);
  });

  it("permits simulation strictly for NODE_ENV=development or test, and rejects production, unset, and unknown envs", () => {
    setNodeEnv("development");
    expect(isPaymentSimulationAllowed()).toBe(true);

    setNodeEnv("test");
    expect(isPaymentSimulationAllowed()).toBe(true);

    for (const env of ["production", undefined, "", "staging", "preview", "local"]) {
      setNodeEnv(env);
      expect(isPaymentSimulationAllowed()).toBe(false);
      expect(
        verifyPaymentSignature({
          orderId: "order_sim_123456789",
          paymentId: "pay_sim_987654321",
          signature: "arbitrary_simulated_sig",
        })
      ).toBe(false);
    }
  });

  it("rejects test-mode Razorpay credentials (rzp_test_) in production", async () => {
    setNodeEnv("production");
    process.env.RAZORPAY_KEY_ID = "rzp_test_1234567890abcd";
    process.env.RAZORPAY_KEY_SECRET = testSecret;

    expect(isRazorpayConfigured()).toBe(false);

    const orderId = "order_N9K9g8Hj76Gfd5";
    const paymentId = "pay_N9K9xYz1234567";
    const sig = signOrderPayment(orderId, paymentId);

    expect(verifyPaymentSignature({ orderId, paymentId, signature: sig })).toBe(false);

    await expect(
      createRazorpayOrder({ bookingId: 1, amountInRupees: 5000 })
    ).rejects.toThrow(/Test-mode Razorpay credentials cannot be used in production/);
  });

  it("accepts authentic Razorpay HMAC SHA256 signature with live key in production", () => {
    setNodeEnv("production");
    const orderId = "order_N9K9g8Hj76Gfd5";
    const paymentId = "pay_N9K9xYz1234567";
    const signature = signOrderPayment(orderId, paymentId);

    expect(isRazorpayConfigured()).toBe(true);
    expect(verifyPaymentSignature({ orderId, paymentId, signature })).toBe(true);
  });

  it("rejects forged, missing, whitespace, or malformed signatures in production", () => {
    setNodeEnv("production");
    const orderId = "order_N9K9g8Hj76Gfd5";
    const paymentId = "pay_N9K9xYz1234567";

    expect(verifyPaymentSignature({ orderId, paymentId, signature: "a".repeat(64) })).toBe(false);
    expect(verifyPaymentSignature({ orderId, paymentId, signature: "" })).toBe(false);
    expect(verifyPaymentSignature({ orderId, paymentId, signature: "   " })).toBe(false);
    expect(verifyPaymentSignature({ orderId, paymentId, signature: "not_hex" })).toBe(false);
    expect(
      verifyPaymentSignature({
        orderId,
        paymentId,
        signature: undefined as unknown as string,
      })
    ).toBe(false);
  });

  it("rejects simulated IDs in production even with matching HMAC signature", () => {
    setNodeEnv("production");
    const orderId = "order_sim_123456789";
    const paymentId = "pay_sim_987654321";
    const hmacSig = signOrderPayment(orderId, paymentId);

    expect(verifyPaymentSignature({ orderId, paymentId, signature: hmacSig })).toBe(false);
    expect(
      verifyPaymentSignature({
        orderId: "order_N9K9g8Hj76Gfd5",
        paymentId,
        signature: hmacSig,
      })
    ).toBe(false);
  });

  it("accepts paired simulated IDs in development/test and rejects mixed or empty signatures", () => {
    for (const envMode of ["development", "test"] as const) {
      setNodeEnv(envMode);
      expect(
        verifyPaymentSignature({
          orderId: "order_sim_123456789",
          paymentId: "pay_sim_987654321",
          signature: "sim_sig_ok",
        })
      ).toBe(true);
      expect(
        verifyPaymentSignature({
          orderId: "order_sim_123456789",
          paymentId: "pay_sim_987654321",
          signature: "",
        })
      ).toBe(false);
      expect(
        verifyPaymentSignature({
          orderId: "order_real_123",
          paymentId: "pay_sim_987654321",
          signature: "sim_sig_ok",
        })
      ).toBe(false);
    }
  });

  it("verifies authentic webhook payloads using custom webhook secret", () => {
    const webhookSecret = "whsec_test_secret_for_events_9988";
    const payload = JSON.stringify({
      entity: "event",
      event: "payment.captured",
      payload: { payment: { findMany: vi.fn().mockResolvedValue([]),  entity: { id: "pay_12345", status: "captured" } } },
    });

    const expectedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(payload)
      .digest("hex");

    expect(verifyWebhookSignature(payload, expectedSignature, webhookSecret)).toBe(true);
    expect(verifyWebhookSignature(payload, "0".repeat(64), webhookSecret)).toBe(false);
  });
});

describe("POST /api/v1/payments/verify — Gateway & Concurrency Hardening", () => {
  const testSecret = "test_razorpay_secret_key_12345";
  const originalKeyId = process.env.RAZORPAY_KEY_ID;
  const originalSecret = process.env.RAZORPAY_KEY_SECRET;
  const originalNodeEnv = process.env.NODE_ENV;

  function setNodeEnv(value: string | undefined) {
    (process.env as Record<string, string | undefined>).NODE_ENV = value;
  }

  function sign(orderId: string, paymentId: string) {
    return crypto
      .createHmac("sha256", testSecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");
  }

  function makeRequest(body: unknown) {
    return new NextRequest("http://localhost:3000/api/v1/payments/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  }

  const baseBooking = {
    id: 15,
    booking_code: "PR/2627/000015",
    customer_id: 42,
    full_name: "Test User",
    phone: "+919876543210",
    email: "test@primerides.in",
    car_name: "Toyota Fortuner",
    start_date: new Date("2026-12-10T10:00:00Z"),
    end_date: new Date("2026-12-11T10:00:00Z"),
    total_amount: 5000,
    pickup_location: "Delhi Hub",
    status: "pending",
    deleted_at: null,
    customer: { full_name: "Test User", email: "test@primerides.in", phone: "+919876543210" },
    car: { name: "Toyota Fortuner" },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RAZORPAY_KEY_ID = "rzp_live_mock_key_id";
    process.env.RAZORPAY_KEY_SECRET = testSecret;
    setNodeEnv("production");
    mockGetCurrentCustomer.mockResolvedValue({ id: 42, fullName: "Test User" });
    mockGetCurrentAdmin.mockResolvedValue(null);
    mockPrisma.payment.findFirst.mockImplementation(async (args: any) => {
      if (args?.where?.booking_id?.not !== undefined) {
        return null; // no conflict on other bookings by default
      }
      return {
        id: 150,
        booking_id: 15,
        transaction_ref: "order_ValidProd123",
        status: "pending",
        amount: 5000,
        currency: "INR",
        metadata: { orderId: "order_ValidProd123" },
      };
    });
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking);
  });

  afterEach(() => {
    process.env.RAZORPAY_KEY_ID = originalKeyId;
    process.env.RAZORPAY_KEY_SECRET = originalSecret;
    setNodeEnv(originalNodeEnv);
  });

  it("rejects simulated IDs in production with no booking confirmation or notification", async () => {
    const res = await verifyPaymentPost(
      makeRequest({
        bookingId: 15,
        razorpay_order_id: "order_sim_12345",
        razorpay_payment_id: "pay_sim_99999",
        razorpay_signature: sign("order_sim_12345", "pay_sim_99999"),
      })
    );

    expect(res.status).toBe(400);
    expect(mockPaymentsFetch).not.toHaveBeenCalled();
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();
  });

  it("rejects valid signature when Razorpay payment amount does not match expected paise", async () => {
    const orderId = "order_ValidProd123";
    const paymentId = "pay_AmountMismatch";
    mockPaymentsFetch.mockResolvedValue({
      id: paymentId,
      order_id: orderId,
      amount: 100, // ₹1 instead of ₹5,000 (500000 paise)
      currency: "INR",
      status: "captured",
      method: "upi",
    });

    const res = await verifyPaymentPost(
      makeRequest({
        bookingId: 15,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sign(orderId, paymentId),
        amount: 5000, // browser claim must be ignored
      })
    );

    expect(res.status).toBe(400);
    expect(mockPaymentsFetch).toHaveBeenCalledWith(paymentId);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();
  });

  it("rejects valid signature when Razorpay payment belongs to a different order", async () => {
    const orderId = "order_ValidProd123";
    const paymentId = "pay_WrongOrder";
    mockPaymentsFetch.mockResolvedValue({
      id: paymentId,
      order_id: "order_CompletelyDifferent999",
      amount: 500000,
      currency: "INR",
      status: "captured",
    });

    const res = await verifyPaymentPost(
      makeRequest({
        bookingId: 15,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sign(orderId, paymentId),
      })
    );

    expect(res.status).toBe(400);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();
  });

  it("rejects payment already associated with another booking (409)", async () => {
    mockPrisma.payment.findFirst.mockResolvedValueOnce({
      id: 999,
      booking_id: 77,
      transaction_ref: "pay_Replayed999",
    });

    const res = await verifyPaymentPost(
      makeRequest({
        bookingId: 15,
        razorpay_order_id: "order_ValidProd123",
        razorpay_payment_id: "pay_Replayed999",
        razorpay_signature: sign("order_ValidProd123", "pay_Replayed999"),
      })
    );

    expect(res.status).toBe(409);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();
  });

  it("rejects authorized-but-not-captured payment without confirming booking", async () => {
    const orderId = "order_ValidProd123";
    const paymentId = "pay_AuthorizedOnly";
    mockPaymentsFetch.mockResolvedValue({
      id: paymentId,
      order_id: orderId,
      amount: 500000,
      currency: "INR",
      status: "authorized",
    });

    const res = await verifyPaymentPost(
      makeRequest({
        bookingId: 15,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sign(orderId, paymentId),
      })
    );

    expect(res.status).toBe(400);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();
  });

  it("rejects captured payment with wrong currency", async () => {
    const orderId = "order_ValidProd123";
    const paymentId = "pay_WrongCurrency";
    mockPaymentsFetch.mockResolvedValue({
      id: paymentId,
      order_id: orderId,
      amount: 500000,
      currency: "USD",
      status: "captured",
    });

    const res = await verifyPaymentPost(
      makeRequest({
        bookingId: 15,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sign(orderId, paymentId),
      })
    );

    expect(res.status).toBe(400);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();
  });

  it("allows legitimate customer retry after an invalid signature attempt", async () => {
    const orderId = "order_ValidProd123";
    const paymentId = "pay_RetrySuccess";

    // Attempt 1: invalid signature
    const badRes = await verifyPaymentPost(
      makeRequest({
        bookingId: 15,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: "0".repeat(64),
      })
    );
    expect(badRes.status).toBe(400);
    expect(mockPrisma.payment.update).not.toHaveBeenCalled();
    expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();

    // Attempt 2: legitimate retry with valid signature and captured Razorpay fetch
    mockPaymentsFetch.mockResolvedValue({
      id: paymentId,
      order_id: orderId,
      amount: 500000,
      currency: "INR",
      status: "captured",
      method: "card",
    });

    const txPaymentUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    const txPaymentFindUnique = vi.fn().mockResolvedValue({
      id: 150,
      transaction_ref: paymentId,
      status: "successful",
      amount: 5000,
    });
    const txBookingUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    const txBookingFindUnique = vi.fn().mockResolvedValue({
      ...baseBooking,
      status: "confirmed",
    });
    const txHistoryCreate = vi.fn().mockResolvedValue({ id: 1 });
    const txAuditCreate = vi.fn().mockResolvedValue({ id: 1 });

    mockPrisma.$transaction.mockImplementation(async (cb: any) =>
      cb({ $queryRaw: vi.fn().mockResolvedValue([]),
        payment: { findMany: vi.fn().mockResolvedValue([]),  updateMany: txPaymentUpdateMany, findUnique: txPaymentFindUnique },
        booking: { updateMany: txBookingUpdateMany, findUnique: txBookingFindUnique },
        bookingStatusHistory: { create: txHistoryCreate },
        auditLog: { create: txAuditCreate },
      })
    );

    const okRes = await verifyPaymentPost(
      makeRequest({
        bookingId: 15,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sign(orderId, paymentId),
      })
    );
    const json = await okRes.json();
    expect(okRes.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.bookingStatus).toBe("confirmed");
    expect(mockNotifyBookingConfirmed).toHaveBeenCalledTimes(1);
  });

  it("handles duplicate verification idempotently without re-capturing or re-notifying", async () => {
    const orderId = "order_ValidProd123";
    const paymentId = "pay_AlreadyCaptured";
    mockPrisma.payment.findFirst.mockImplementation(async (args: any) => {
      if (args?.where?.booking_id?.not !== undefined) return null;
      return {
        id: 150,
        booking_id: 15,
        transaction_ref: paymentId,
        status: "successful",
        amount: 5000,
        currency: "INR",
        metadata: { orderId },
      };
    });
    mockPrisma.booking.findUnique.mockResolvedValue({ ...baseBooking, status: "confirmed" });

    const res = await verifyPaymentPost(
      makeRequest({
        bookingId: 15,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sign(orderId, paymentId),
      })
    );

    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.message).toMatch(/already verified/i);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();
  });

  it("handles concurrent verification requests atomically so capture and notification happen only once", async () => {
    const orderId = "order_ValidProd123";
    const paymentId = "pay_Concurrent";
    mockPaymentsFetch.mockResolvedValue({
      id: paymentId,
      order_id: orderId,
      amount: 500000,
      currency: "INR",
      status: "captured",
      method: "upi",
    });

    let captured = false;
    mockPrisma.$transaction.mockImplementation(async (cb: any) => {
      const txPaymentUpdateMany = vi.fn().mockImplementation(async () => {
        if (!captured) {
          captured = true;
          return { count: 1 };
        }
        return { count: 0 };
      });
      return cb({ $queryRaw: vi.fn().mockResolvedValue([]),
        payment: {
          findMany: vi.fn().mockResolvedValue([]),
          updateMany: txPaymentUpdateMany,
          findUnique: vi.fn().mockResolvedValue({
            id: 150,
            transaction_ref: paymentId,
            status: "successful",
            amount: 5000,
          }),
        },
        booking: {
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          findUnique: vi.fn().mockResolvedValue({ ...baseBooking, status: "confirmed" }),
        },
        bookingStatusHistory: { create: vi.fn().mockResolvedValue({ id: 1 }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
      });
    });

    const payload = {
      bookingId: 15,
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: sign(orderId, paymentId),
    };

    const [res1, res2] = await Promise.all([
      verifyPaymentPost(makeRequest(payload)),
      verifyPaymentPost(makeRequest(payload)),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(mockNotifyBookingConfirmed).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/v1/customer/payments — UTR Pending-Verification Hardening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentCustomer.mockResolvedValue({
      id: 42,
      fullName: "Test User",
      phone: "+919876543210",
    });
  });

  function makeCustomerReq(body: unknown) {
    return new NextRequest("http://localhost:3000/api/v1/customer/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("records submitted UPI UTR as pending_verification without marking booking paid or confirmed", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: 21,
      booking_code: "PR/2627/000021",
      customer_id: 42,
      status: "pending",
      deleted_at: null,
      total_amount: 4500,
      payments: [],
    });
    mockPrisma.payment.findFirst.mockResolvedValue(null); // no duplicate UTR

    const txPaymentCreate = vi.fn().mockResolvedValue({
      id: 301,
      transaction_ref: "UTR412345678901",
      amount: 4500,
      status: "pending_verification",
    });
    const txBookingUpdate = vi.fn();
    const txAuditCreate = vi.fn().mockResolvedValue({ id: 1 });

    mockPrisma.$transaction.mockImplementation(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 21 }]),
        payment: { findMany: vi.fn().mockResolvedValue([]),
          findFirst: vi.fn().mockResolvedValue(null),
          create: txPaymentCreate,
        },
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 21,
            booking_code: "PR/2627/000021",
            customer_id: 42,
            status: "pending",
            deleted_at: null,
            total_amount: 4500,
            payments: [],
          }),
          update: txBookingUpdate,
        },
        auditLog: { create: txAuditCreate },
      })
    );

    const res = await customerPaymentPost(
      makeCustomerReq({
        bookingId: 21,
        paymentMethod: "upi",
        transactionRef: "UTR412345678901",
        amount: 1, // tampered client amount must be ignored in favor of server balance 4500
      })
    );

    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.data.status).toBe("pending_verification");
    expect(json.data.bookingStatus).toBe("pending");
    expect(txPaymentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "pending_verification",
          amount: 4500,
          transaction_ref: "UTR412345678901",
        }),
      })
    );
    expect(txBookingUpdate).not.toHaveBeenCalled();
  });

  it("rejects simulated card_online bypass attempts on /api/v1/customer/payments", async () => {
    const res = await customerPaymentPost(
      makeCustomerReq({
        bookingId: 21,
        paymentMethod: "card_online",
        amount: 4500,
      })
    );
    expect(res.status).toBe(400);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/payments/webhook — Step 2C Capture Hardening & Concurrency", () => {
  const webhookSecret = "whsec_step2c_test_secret_12345";
  const originalWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

  function makeWebhookRequest(payload: unknown) {
    const rawBody = JSON.stringify(payload);
    const sig = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");
    return new NextRequest("http://localhost:3000/api/v1/payments/webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": sig,
      },
      body: rawBody,
    });
  }

  const baseBooking = {
    id: 50,
    booking_code: "PR/2627/000050",
    customer_id: 42,
    full_name: "Webhook Customer",
    phone: "+919876543210",
    email: "wh@primerides.in",
    car_name: "Mahindra Thar",
    start_date: new Date("2026-12-15T10:00:00Z"),
    end_date: new Date("2026-12-16T10:00:00Z"),
    total_amount: 6000,
    pickup_location: "Delhi Hub",
    status: "pending",
    deleted_at: null,
    customer: { full_name: "Webhook Customer", email: "wh@primerides.in", phone: "+919876543210" },
    car: { name: "Mahindra Thar" },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RAZORPAY_WEBHOOK_SECRET = webhookSecret;
  });

  afterEach(() => {
    process.env.RAZORPAY_WEBHOOK_SECRET = originalWebhookSecret;
  });

  it("rejects webhook capture when amount mismatches stored payment record", async () => {
    mockPrisma.payment.findFirst
      .mockResolvedValueOnce({
        id: 501,
        booking_id: 50,
        transaction_ref: "order_WH50",
        amount: 6000,
        currency: "INR",
        status: "pending",
        payment_method: null,
        booking: baseBooking,
      })
      .mockResolvedValueOnce(null);

    const res = await webhookPost(
      makeWebhookRequest({
        event: "payment.captured",
        payload: {
          payment: { findMany: vi.fn().mockResolvedValue([]),
            entity: {
              id: "pay_WH50",
              order_id: "order_WH50",
              amount: 100, // ₹1 instead of ₹6,000
              currency: "INR",
              status: "captured",
            },
          },
        },
      })
    );

    expect(res.status).toBe(400);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();
  });

  it("rejects webhook capture when currency mismatches stored payment record", async () => {
    mockPrisma.payment.findFirst
      .mockResolvedValueOnce({
        id: 501,
        booking_id: 50,
        transaction_ref: "order_WH50",
        amount: 6000,
        currency: "INR",
        status: "pending",
        payment_method: null,
        booking: baseBooking,
      })
      .mockResolvedValueOnce(null);

    const res = await webhookPost(
      makeWebhookRequest({
        event: "payment.captured",
        payload: {
          payment: { findMany: vi.fn().mockResolvedValue([]),
            entity: {
              id: "pay_WH50",
              order_id: "order_WH50",
              amount: 600000,
              currency: "USD",
              status: "captured",
            },
          },
        },
      })
    );

    expect(res.status).toBe(400);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();
  });

  it("ignores webhook capture when order_id does not match any stored payment record (even if notes contain bookingId)", async () => {
    mockPrisma.payment.findFirst.mockResolvedValueOnce(null);

    const res = await webhookPost(
      makeWebhookRequest({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_UnknownOrder",
              order_id: "order_DoesNotExist",
              amount: 600000,
              currency: "INR",
              status: "captured",
              notes: { bookingId: "50" },
            },
          },
        },
      })
    );

    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.ignored).toBe("no_matching_payment_record");
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();
  });

  it("prevents refunded or already-captured payments from being recaptured by webhook", async () => {
    for (const terminalStatus of ["refunded", "captured", "successful"]) {
      vi.clearAllMocks();
      mockPrisma.payment.findFirst.mockResolvedValueOnce({
        id: 502,
        booking_id: 50,
        transaction_ref: "pay_Terminal502",
        amount: 6000,
        currency: "INR",
        status: terminalStatus,
        payment_method: terminalStatus === "refunded" ? "refund" : "card",
        booking: baseBooking,
      });

      const res = await webhookPost(
        makeWebhookRequest({
          event: "payment.captured",
          payload: {
            payment: {
              entity: {
                id: "pay_Terminal502",
                order_id: "order_Terminal502",
                amount: 600000,
                currency: "INR",
                status: "captured",
              },
            },
          },
        })
      );

      expect(res.status).toBe(200);
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
      expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();
    }
  });

  it("handles duplicate webhook delivery idempotently without duplicate audit logs or notifications", async () => {
    let captured = false;
    mockPrisma.payment.findFirst.mockImplementation(async (args: any) => {
      if (args?.where?.booking_id?.not !== undefined) return null;
      return {
        id: 503,
        booking_id: 50,
        transaction_ref: captured ? "pay_Dup503" : "order_Dup503",
        amount: 6000,
        currency: "INR",
        status: captured ? "successful" : "pending",
        payment_method: null,
        metadata: {},
        booking: baseBooking,
      };
    });

    const txAuditCreate = vi.fn().mockResolvedValue({ id: 1 });
    mockPrisma.$transaction.mockImplementation(async (cb: any) => {
      const claimCount = captured ? 0 : 1;
      const currentPaymentState = {
        id: 503,
        booking_id: 50,
        transaction_ref: captured ? "pay_Dup503" : "order_Dup503",
        amount: 6000,
        currency: "INR",
        status: captured ? "successful" : "pending",
        payment_method: null,
        metadata: { orderId: "order_Dup503" },
      };
      captured = true;
      return cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 50 }]),
        payment: { findMany: vi.fn().mockResolvedValue([]),
          findUnique: vi.fn().mockResolvedValue(currentPaymentState),
          findFirst: vi.fn().mockResolvedValue(null),
          updateMany: vi.fn().mockResolvedValue({ count: claimCount }),
        },
        booking: {
          findUnique: vi.fn().mockResolvedValue({ ...baseBooking, payments: [currentPaymentState] }),
          updateMany: vi.fn().mockResolvedValue({ count: claimCount }),
        },
        bookingStatusHistory: { create: vi.fn().mockResolvedValue({ id: 1 }) },
        auditLog: { create: txAuditCreate },
      });
    });

    const eventPayload = {
      event: "payment.captured",
      payload: {
        payment: { findMany: vi.fn().mockResolvedValue([]),
          entity: {
            id: "pay_Dup503",
            order_id: "order_Dup503",
            amount: 600000,
            currency: "INR",
            status: "captured",
            method: "upi",
          },
        },
      },
    };

    const res1 = await webhookPost(makeWebhookRequest(eventPayload));
    const res2 = await webhookPost(makeWebhookRequest(eventPayload));

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(txAuditCreate).toHaveBeenCalledTimes(1);
    expect(mockNotifyBookingConfirmed).toHaveBeenCalledTimes(1);
  });

  it("handles concurrent webhook and checkout callback atomically so capture, audit log, and notification happen once", async () => {
    const originalKeyId = process.env.RAZORPAY_KEY_ID;
    const originalSecret = process.env.RAZORPAY_KEY_SECRET;
    const originalEnv = process.env.NODE_ENV;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.RAZORPAY_KEY_ID = "rzp_live_mock_key_id";
    process.env.RAZORPAY_KEY_SECRET = "test_razorpay_secret_key_12345";

    try {
      mockGetCurrentCustomer.mockResolvedValue({ id: 42, fullName: "Webhook Customer" });
      mockGetCurrentAdmin.mockResolvedValue(null);

      const orderId = "order_Race504";
      const paymentId = "pay_Race504";
      const verifySig = crypto
        .createHmac("sha256", "test_razorpay_secret_key_12345")
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      mockPaymentsFetch.mockResolvedValue({
        id: paymentId,
        order_id: orderId,
        amount: 600000,
        currency: "INR",
        status: "captured",
        method: "card",
      });

      mockPrisma.booking.findUnique.mockResolvedValue(baseBooking);
      mockPrisma.payment.findFirst.mockImplementation(async (args: any) => {
        if (args?.where?.booking_id?.not !== undefined) return null;
        return {
          id: 504,
          booking_id: 50,
          transaction_ref: orderId,
          amount: 6000,
          currency: "INR",
          status: "pending",
          payment_method: null,
          metadata: {},
          booking: baseBooking,
        };
      });

      let claimed = false;
      const txAuditCreate = vi.fn().mockResolvedValue({ id: 1 });
      mockPrisma.$transaction.mockImplementation(async (cb: any) => {
        const count = claimed ? 0 : 1;
        const currentPayment = {
          id: 504,
          booking_id: 50,
          transaction_ref: claimed ? paymentId : orderId,
          status: claimed ? "successful" : "pending",
          amount: 6000,
          currency: "INR",
          payment_method: null,
          metadata: { orderId },
        };
        claimed = true;
        return cb({
          $queryRaw: vi.fn().mockResolvedValue([{ id: 50 }]),
          payment: { findMany: vi.fn().mockResolvedValue([]),
            updateMany: vi.fn().mockResolvedValue({ count }),
            findFirst: vi.fn().mockResolvedValue(null),
            findUnique: vi.fn().mockResolvedValue({
              id: 504,
              booking_id: 50,
              transaction_ref: claimed && count === 0 ? paymentId : orderId,
              status: count === 0 ? "successful" : "pending",
              amount: 6000,
              currency: "INR",
              payment_method: null,
              metadata: { orderId },
            }),
          },
          booking: {
            updateMany: vi.fn().mockResolvedValue({ count }),
            findUnique: vi.fn().mockResolvedValue({
              ...baseBooking,
              status: count === 0 ? "confirmed" : "pending",
              payments: [currentPayment],
            }),
          },
          bookingStatusHistory: { create: vi.fn().mockResolvedValue({ id: 1 }) },
          auditLog: { create: txAuditCreate },
        });
      });

      const verifyReq = new NextRequest("http://localhost:3000/api/v1/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: 50,
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: verifySig,
        }),
      });

      const webhookReq = makeWebhookRequest({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: paymentId,
              order_id: orderId,
              amount: 600000,
              currency: "INR",
              status: "captured",
              method: "card",
            },
          },
        },
      });

      const [r1, r2] = await Promise.all([verifyPaymentPost(verifyReq), webhookPost(webhookReq)]);
      expect(r1.status).toBe(200);
      expect(r2.status).toBe(200);
      expect(txAuditCreate).toHaveBeenCalledTimes(1);
      expect(mockNotifyBookingConfirmed).toHaveBeenCalledTimes(1);
    } finally {
      process.env.RAZORPAY_KEY_ID = originalKeyId;
      process.env.RAZORPAY_KEY_SECRET = originalSecret;
      (process.env as Record<string, string | undefined>).NODE_ENV = originalEnv;
    }
  });
});

describe("Admin UTR Verification, Duplicate UTR Concurrency & Refund Safety — Step 2C", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.payment.findFirst.mockReset();
    mockPrisma.payment.findFirst.mockResolvedValue(null);
    mockPrisma.payment.findUnique.mockReset();
    mockPrisma.booking.findUnique.mockReset();
    mockPrisma.$transaction.mockReset();
    mockGetCurrentAdmin.mockResolvedValue({
      id: 1,
      username: "ops_admin",
      email: "ops@primerides.in",
      role: "superadmin",
    });
    mockHasAdminPermission.mockReturnValue(true);
    mockGetCurrentCustomer.mockResolvedValue({
      id: 42,
      fullName: "Customer",
      phone: "+919876543210",
    });
  });

  function makeAdminVerifyReq(body: unknown) {
    return new NextRequest("http://localhost:3000/api/v1/admin/payments/301/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("rejects admin UTR approval of a cancelled booking", async () => {
    mockPrisma.payment.findUnique.mockResolvedValue({
      id: 301,
      booking_id: 21,
      transaction_ref: "UTR412345678901",
      amount: 4500,
      status: "pending_verification",
      booking: { id: 21, status: "cancelled", deleted_at: null, total_amount: 4500, payments: [] },
    });

    const res = await adminVerifyUtrPost(
      makeAdminVerifyReq({
        decision: "approve",
        evidenceRef: "HDFC-STMT-8821",
        notes: "Checked HDFC bank statement credit for ₹4,500",
      }),
      { params: Promise.resolve({ id: "301" }) }
    );

    expect(res.status).toBe(400);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("records authenticated admin attribution on an approved UTR audit", async () => {
    const adminId = 77;
    mockGetCurrentAdmin.mockResolvedValue({
      id: adminId,
      username: "finance_admin",
      email: "finance@primerides.in",
      role: "staff",
    });
    const pendingPayment = {
      id: 301,
      booking_id: 21,
      transaction_ref: "UTR-ADMIN-301",
      amount: 4500,
      status: "pending_verification",
      metadata: {},
    };
    const booking = {
      id: 21,
      status: "pending",
      deleted_at: null,
      total_amount: 4500,
      payments: [pendingPayment],
    };
    mockPrisma.payment.findUnique
      .mockResolvedValueOnce({ ...pendingPayment, booking })
      .mockResolvedValueOnce({ ...pendingPayment });
    mockPrisma.booking.findUnique.mockResolvedValueOnce(booking);
    mockPrisma.payment.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.booking.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.bookingStatusHistory.create.mockResolvedValue({ id: 1 });
    mockPrisma.auditLog.create.mockResolvedValue({ id: 1 });
    mockPrisma.$transaction.mockImplementation(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 21 }]),
        payment: {
          findUnique: vi.fn().mockResolvedValue({ ...pendingPayment }),
          findFirst: vi.fn().mockResolvedValue(null),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
        booking: {
          findUnique: vi.fn().mockResolvedValue(booking),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
        bookingStatusHistory: { create: vi.fn().mockResolvedValue({ id: 1 }) },
        auditLog: { create: mockPrisma.auditLog.create },
      })
    );

    const res = await adminVerifyUtrPost(
      makeAdminVerifyReq({
        decision: "approve",
        evidenceRef: "HDFC-STATEMENT-301",
        notes: "Matched the bank statement credit to the customer transfer.",
      }),
      { params: Promise.resolve({ id: "301" }) }
    );

    expect(res.status).toBe(200);
    const audit = (mockPrisma.auditLog.create.mock.calls as any[])
      .map((call) => call[0])
      .find((data) => data?.data?.action === "ADMIN_UTR_PAYMENT_APPROVED");
    expect(audit).toBeTruthy();
    expect(audit.data.actor_id).toBe(adminId);
    expect(audit.data.actor_type).toBe("admin");
    expect(audit.data.after_state.adminId).toBe(adminId);
    expect(audit.data.actor_id).not.toBe(42);
    expect(audit.data.actor_id).not.toBe(0);
  });

  it("rejects admin UTR approval without meaningful verification notes or independent evidence reference", async () => {
    mockPrisma.payment.findUnique.mockResolvedValue({
      id: 301,
      booking_id: 21,
      transaction_ref: "UTR412345678901",
      amount: 4500,
      status: "pending_verification",
      booking: { id: 21, status: "pending", deleted_at: null, total_amount: 4500, payments: [] },
    });

    // Missing evidenceRef
    const resNoEvidence = await adminVerifyUtrPost(
      makeAdminVerifyReq({
        decision: "approve",
        notes: "Verified credit in HDFC corporate account statement",
      }),
      { params: Promise.resolve({ id: "301" }) }
    );
    expect(resNoEvidence.status).toBe(400);

    // Evidence merely echoing customer UTR
    const resEchoUtr = await adminVerifyUtrPost(
      makeAdminVerifyReq({
        decision: "approve",
        evidenceRef: "UTR412345678901",
        notes: "Verified credit in HDFC corporate account statement",
      }),
      { params: Promise.resolve({ id: "301" }) }
    );
    expect(resEchoUtr.status).toBe(400);

    // Short / empty notes
    const resShortNotes = await adminVerifyUtrPost(
      makeAdminVerifyReq({
        decision: "approve",
        evidenceRef: "HDFC-STMT-8821",
        notes: "ok",
      }),
      { params: Promise.resolve({ id: "301" }) }
    );
    expect(resShortNotes.status).toBe(400);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects admin UTR approval when payment amount does not match booking remaining balance", async () => {
    const pendingPayment = {
      id: 301,
      booking_id: 21,
      transaction_ref: "UTR412345678901",
      amount: 1000, // Incorrect vs remaining balance 4500
      status: "pending_verification",
      metadata: {},
    };
    const bookingWithPayments = {
      id: 21,
      status: "pending",
      deleted_at: null,
      total_amount: 4500,
      payments: [pendingPayment],
    };

    mockPrisma.payment.findUnique.mockResolvedValue({
      ...pendingPayment,
      booking: bookingWithPayments,
    });

    mockPrisma.$transaction.mockImplementation(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 21 }]),
        payment: { findMany: vi.fn().mockResolvedValue([]),
          findUnique: vi.fn().mockResolvedValue(pendingPayment),
          findFirst: vi.fn().mockResolvedValue(null),
        },
        booking: { findUnique: vi.fn().mockResolvedValue(bookingWithPayments) },
      })
    );

    const res = await adminVerifyUtrPost(
      makeAdminVerifyReq({
        decision: "approve",
        evidenceRef: "HDFC-STMT-8821",
        notes: "Checked HDFC bank statement credit for ₹4,500",
      }),
      { params: Promise.resolve({ id: "301" }) }
    );

    expect(res.status).toBe(400);
  });

  it("handles concurrent duplicate UTR submissions safely with 409 Conflict", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: 21,
      booking_code: "PR/2627/000021",
      customer_id: 42,
      status: "pending",
      deleted_at: null,
      total_amount: 4500,
      payments: [],
    });
    mockPrisma.payment.findFirst.mockResolvedValue(null);

    let firstCreated = false;
    mockPrisma.$transaction.mockImplementation(async (cb: any) => {
      if (!firstCreated) {
        firstCreated = true;
        return cb({
          $queryRaw: vi.fn().mockResolvedValue([{ id: 21 }]),
          booking: {
            findUnique: vi.fn().mockResolvedValue({
              id: 21,
              booking_code: "PR/2627/000021",
              customer_id: 42,
              status: "pending",
              deleted_at: null,
              total_amount: 4500,
              payments: [],
            }),
          },
          payment: {
            findFirst: vi.fn().mockResolvedValue(null),
            create: vi.fn().mockResolvedValue({
              id: 305,
              transaction_ref: "UTRCONCURRENT123",
              amount: 4500,
              status: "pending_verification",
            }),
          },
          auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
        });
      }
      const p2002: any = new Error("Unique constraint failed on transaction_ref");
      p2002.code = "P2002";
      throw p2002;
    });

    const makeReq = () =>
      new NextRequest("http://localhost:3000/api/v1/customer/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: 21,
          paymentMethod: "upi",
          transactionRef: "utrconcurrent123",
        }),
      });

    const [r1, r2] = await Promise.all([customerPaymentPost(makeReq()), customerPaymentPost(makeReq())]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 409]);
  });

  it("rejects simulated refund generation in unknown or unset NODE_ENV", async () => {
    const originalEnv = process.env.NODE_ENV;
    for (const env of [undefined, "", "staging", "unknown"]) {
      (process.env as Record<string, string | undefined>).NODE_ENV = env;
      await expect(
        createRazorpayRefund({ paymentId: "pay_sim_12345", amountInRupees: 1000 })
      ).rejects.toThrow();
    }
    (process.env as Record<string, string | undefined>).NODE_ENV = originalEnv;
  });

  it("rejects refund exceeding refundable balance without calling gateway", async () => {
    mockPrisma.$transaction.mockImplementation(async (cb: any) =>
      cb({ $queryRaw: vi.fn().mockResolvedValue([]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 70,
            booking_code: "PR/2627/000070",
            status: "confirmed",
            deleted_at: null,
            payments: [
              { id: 1, amount: 5000, status: "captured", payment_method: "card", transaction_ref: "pay_cap_70", currency: "INR", gateway: "razorpay" },
              { id: 2, amount: 2000, status: "refunded", payment_method: "refund", transaction_ref: "rfnd_prev_70" },
            ],
          }),
        },
        payment: { findMany: vi.fn().mockResolvedValue([]),  create: vi.fn() },
      })
    );

    const res = await adminRefundPost(
      new NextRequest("http://localhost:3000/api/v1/admin/bookings/70/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refundAmount: 3500 }), // exceeds remaining 3000
      }),
      { params: Promise.resolve({ id: "70" }) }
    );

    expect(res.status).toBe(400);
    expect(mockPaymentsRefund).not.toHaveBeenCalled();
  });

  it("blocks concurrent duplicate refund requests so Razorpay refund is invoked at most once", async () => {
    let lockInserted = false;
    // Serialize $transaction executions like InnoDB SELECT ... FOR UPDATE row locking
    let txQueue: Promise<any> = Promise.resolve();
    mockPrisma.$transaction.mockImplementation((cb: any) => {
      const run = txQueue.then(async () => {
        const paymentsList: any[] = [
          { id: 1, amount: 5000, status: "captured", payment_method: "card", transaction_ref: "pay_sim_conc71", currency: "INR", gateway: "razorpay" },
        ];
        if (lockInserted) {
          paymentsList.push({ id: 2, amount: 5000, status: "pending", payment_method: "refund", transaction_ref: "rfnd_lock_71" });
        }
        return cb({
          $queryRaw: vi.fn().mockResolvedValue([{ id: 71 }]),
          booking: {
            findUnique: vi.fn().mockResolvedValue({
              id: 71,
              booking_code: "PR/2627/000071",
              status: "confirmed",
              deleted_at: null,
              payments: paymentsList,
            }),
            update: vi.fn().mockResolvedValue({ id: 71, status: "cancelled" }),
          },
          payment: { findMany: vi.fn().mockResolvedValue([]),
            findUnique: vi.fn().mockResolvedValue({ id: 2, status: "pending", metadata: {} }),
            create: vi.fn().mockImplementation(async () => {
              lockInserted = true;
              return { id: 2, status: "pending" };
            }),
            update: vi.fn().mockResolvedValue({ id: 2, status: "refunded" }),
          },
          cancellation: { upsert: vi.fn() },
          bookingStatusHistory: { create: vi.fn() },
          auditLog: { create: vi.fn() },
        });
      });
      txQueue = run.catch(() => undefined);
      return run;
    });

    const makeReq = () =>
      new NextRequest("http://localhost:3000/api/v1/admin/bookings/71/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refundAmount: 5000 }),
      });

    const [r1, r2] = await Promise.all([
      adminRefundPost(makeReq(), { params: Promise.resolve({ id: "71" }) }),
      adminRefundPost(makeReq(), { params: Promise.resolve({ id: "71" }) }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 400]);
  });

  it("marks pending refund lock failed and does not mark booking/payment refunded when gateway fails", async () => {
    const originalEnv = process.env.NODE_ENV;
    const originalKeyId = process.env.RAZORPAY_KEY_ID;
    const originalSecret = process.env.RAZORPAY_KEY_SECRET;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.RAZORPAY_KEY_ID = "rzp_live_mock_key_id";
    process.env.RAZORPAY_KEY_SECRET = "test_razorpay_secret_key_12345";

    try {
      mockPaymentsRefund.mockRejectedValueOnce(new Error("Gateway timeout"));
      const txBookingUpdate = vi.fn();
      const txPaymentUpdate = vi.fn().mockResolvedValue({ id: 902, status: "failed" });
      const txAuditCreate = vi.fn().mockResolvedValue({ id: 1 });

      mockPrisma.$transaction
        .mockImplementationOnce(async (cb: any) =>
          cb({ $queryRaw: vi.fn().mockResolvedValue([]),
            booking: {
              findUnique: vi.fn().mockResolvedValue({
                id: 72,
                booking_code: "PR/2627/000072",
                status: "confirmed",
                deleted_at: null,
                payments: [
                  { id: 1, amount: 5000, status: "captured", payment_method: "card", transaction_ref: "pay_RealGateway72", currency: "INR", gateway: "razorpay" },
                ],
              }),
              update: txBookingUpdate,
            },
            payment: { findMany: vi.fn().mockResolvedValue([]),
              create: vi.fn().mockResolvedValue({ id: 902, status: "pending" }),
            },
          })
        )
        .mockImplementationOnce(async (cb: any) =>
          cb({ $queryRaw: vi.fn().mockResolvedValue([]),
            payment: { findMany: vi.fn().mockResolvedValue([]),
              findUnique: vi.fn().mockResolvedValue({ id: 902, status: "pending", metadata: {} }),
              update: txPaymentUpdate,
            },
            booking: { update: txBookingUpdate },
            auditLog: { create: txAuditCreate },
          })
        );

      const res = await adminRefundPost(
        new NextRequest("http://localhost:3000/api/v1/admin/bookings/72/refund", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refundAmount: 5000, cancelBooking: true }),
        }),
        { params: Promise.resolve({ id: "72" }) }
      );

      expect(res.status).toBe(502);
      expect(txBookingUpdate).not.toHaveBeenCalled();
      expect(txPaymentUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 902 },
          data: expect.objectContaining({ status: "failed" }),
        })
      );
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = originalEnv;
      process.env.RAZORPAY_KEY_ID = originalKeyId;
      process.env.RAZORPAY_KEY_SECRET = originalSecret;
    }
  });

  it("retries a failed refund on the same obligation row and rejects a third manual retry", async () => {
    mockGetCurrentAdmin.mockResolvedValue({
      id: 9001,
      username: "finance-admin",
      role: "admin",
      permissions: ["payments.manage"],
    });
    mockHasAdminPermission.mockReturnValue(true);
    const txPaymentUpdate = vi.fn().mockResolvedValue({ id: 902, status: "pending" });
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 72 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 72,
            booking_code: "PR/2627/000072",
            status: "confirmed",
            deleted_at: null,
            total_amount: 5000,
            payments: [{
              id: 902,
              amount: 5000,
              currency: "INR",
              gateway: "razorpay",
              status: "failed",
              payment_method: "refund",
              transaction_ref: "attempt_1",
              metadata: {
                internalRefundRef: "obligation_72",
                original_payment_id: 1,
                original_payment_ref: "pay_72",
                refundRetryCount: 0,
                refundAttemptRefs: ["attempt_1"],
              },
            }],
          }),
        },
        payment: { update: txPaymentUpdate },
      })
    );
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        payment: {
          findUnique: vi.fn().mockResolvedValue({
            id: 902,
            status: "pending",
            metadata: { internalRefundRef: "obligation_72", refundRetryCount: 1 },
          }),
          update: vi.fn().mockResolvedValue({ id: 902, status: "refunded" }),
        },
        booking: { update: vi.fn() },
        bookingStatusHistory: { create: vi.fn() },
        auditLog: { create: vi.fn() },
      })
    );
    mockPaymentsRefund.mockResolvedValueOnce({
      id: "rfnd_retry_72",
      amount: 500000,
      currency: "INR",
      status: "processed",
    });

    const retryResponse = await adminRefundPost(
      new NextRequest("http://localhost:3000/api/v1/admin/bookings/72/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ retryRefundRef: "obligation_72" }),
      }),
      { params: Promise.resolve({ id: "72" }) }
    );
    expect(retryResponse.status).toBe(200);
    expect(txPaymentUpdate).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 902 },
      data: expect.objectContaining({
        status: "pending",
        transaction_ref: expect.stringMatching(/^rfnd_attempt_72_/),
        metadata: expect.objectContaining({
          internalRefundRef: "obligation_72",
          refundRetryCount: 1,
        }),
      }),
    }));
    expect(mockPaymentsRefund).toHaveBeenCalledWith("pay_72", expect.objectContaining({
      notes: expect.objectContaining({
        internalRefundRef: "obligation_72",
        refundAttemptRef: expect.stringMatching(/^rfnd_attempt_72_/),
      }),
    }));

    vi.clearAllMocks();
    mockGetCurrentAdmin.mockResolvedValue({
      id: 9001,
      username: "finance-admin",
      role: "admin",
      permissions: ["payments.manage"],
    });
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([{ id: 72 }]),
        booking: {
          findUnique: vi.fn().mockResolvedValue({
            id: 72,
            deleted_at: null,
            payments: [{
              id: 902,
              amount: 5000,
              gateway: "razorpay",
              status: "failed",
              payment_method: "refund",
              transaction_ref: "attempt_3",
              metadata: { internalRefundRef: "obligation_72", refundRetryCount: 2 },
            }],
          }),
        },
        payment: { update: vi.fn() },
      })
    );
    const thirdRetryResponse = await adminRefundPost(
      new NextRequest("http://localhost:3000/api/v1/admin/bookings/72/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ retryRefundRef: "obligation_72" }),
      }),
      { params: Promise.resolve({ id: "72" }) }
    );
    expect(thirdRetryResponse.status).toBe(409);
  });

  it("verifies PaymentsLedgerClient refreshes authoritative server ledger without fabricating local payment rows", () => {
    const clientPath = path.join(process.cwd(), "src/components/account/PaymentsLedgerClient.tsx");
    const source = fs.readFileSync(clientPath, "utf-8");

    expect(source).toContain('fetch("/api/v1/customer/payments", { cache: "no-store" })');
    expect(source).toContain("await refreshAuthoritativeLedger()");
    expect(source).toContain("router.refresh()");
    expect(source).not.toContain("const newPayment: PaymentRecord");
  });
});
