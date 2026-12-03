import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import crypto from "crypto";
import { NextRequest } from "next/server";

const {
  mockGetCurrentCustomer,
  mockGetCurrentAdmin,
  mockPaymentRateLimiter,
  mockNotifyBookingConfirmed,
  mockPaymentsFetch,
  mockPrisma,
} = vi.hoisted(() => ({
  mockGetCurrentCustomer: vi.fn(),
  mockGetCurrentAdmin: vi.fn(),
  mockPaymentRateLimiter: vi.fn().mockResolvedValue(null),
  mockNotifyBookingConfirmed: vi.fn().mockResolvedValue(undefined),
  mockPaymentsFetch: vi.fn(),
  mockPrisma: {
    booking: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    payment: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
    },
    bookingStatusHistory: { create: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("razorpay", () => ({
  default: class MockRazorpay {
    payments = {
      fetch: mockPaymentsFetch,
      refund: vi.fn(),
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
  verifyPaymentSignature,
  verifyWebhookSignature,
} from "@/server/payments/razorpay";
import { POST as verifyPaymentPost } from "@/app/api/v1/payments/verify/route";
import { POST as customerPaymentPost } from "@/app/api/v1/customer/payments/route";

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
      payload: { payment: { entity: { id: "pay_12345", status: "captured" } } },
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
      cb({
        payment: { updateMany: txPaymentUpdateMany, findUnique: txPaymentFindUnique },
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
      return cb({
        payment: {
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
        payment: { create: txPaymentCreate },
        booking: { update: txBookingUpdate },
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
