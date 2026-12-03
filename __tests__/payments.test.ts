import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import crypto from "crypto";
import { NextRequest } from "next/server";

const {
  mockGetCurrentCustomer,
  mockGetCurrentAdmin,
  mockPaymentRateLimiter,
  mockNotifyBookingConfirmed,
  mockPrisma,
} = vi.hoisted(() => ({
  mockGetCurrentCustomer: vi.fn(),
  mockGetCurrentAdmin: vi.fn(),
  mockPaymentRateLimiter: vi.fn().mockResolvedValue(null),
  mockNotifyBookingConfirmed: vi.fn().mockResolvedValue(undefined),
  mockPrisma: {
    booking: { findUnique: vi.fn(), update: vi.fn() },
    payment: { findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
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
  verifyPaymentSignature,
  verifyWebhookSignature,
} from "@/server/payments/razorpay";
import { POST as verifyPaymentPost } from "@/app/api/v1/payments/verify/route";

describe("Payment Module — Signature Verification & HMAC Security", () => {
  const testSecret = "test_razorpay_secret_key_12345";
  const originalSecret = process.env.RAZORPAY_KEY_SECRET;
  const originalNodeEnv = process.env.NODE_ENV;

  function setNodeEnv(value: string | undefined) {
    (process.env as Record<string, string | undefined>).NODE_ENV = value;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RAZORPAY_KEY_SECRET = testSecret;
    setNodeEnv("test");
  });

  afterEach(() => {
    process.env.RAZORPAY_KEY_SECRET = originalSecret;
    setNodeEnv(originalNodeEnv);
  });

  it("accepts authentic Razorpay HMAC SHA256 signature in production", () => {
    setNodeEnv("production");
    const orderId = "order_N9K9g8Hj76Gfd5";
    const paymentId = "pay_N9K9xYz1234567";

    const signature = crypto
      .createHmac("sha256", testSecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    expect(verifyPaymentSignature({ orderId, paymentId, signature })).toBe(true);
  });

  it("rejects invalid or tampered signatures in production", () => {
    setNodeEnv("production");
    const orderId = "order_N9K9g8Hj76Gfd5";
    const paymentId = "pay_N9K9xYz1234567";
    const forgedSignature = "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";

    expect(
      verifyPaymentSignature({ orderId, paymentId, signature: forgedSignature })
    ).toBe(false);
  });

  it("rejects missing, whitespace, or malformed signatures in production", () => {
    setNodeEnv("production");
    const orderId = "order_N9K9g8Hj76Gfd5";
    const paymentId = "pay_N9K9xYz1234567";

    expect(verifyPaymentSignature({ orderId, paymentId, signature: "" })).toBe(false);
    expect(verifyPaymentSignature({ orderId, paymentId, signature: "   " })).toBe(false);
    expect(verifyPaymentSignature({ orderId, paymentId, signature: "not_valid_hex" })).toBe(false);
    expect(
      verifyPaymentSignature({
        orderId,
        paymentId,
        signature: undefined as unknown as string,
      })
    ).toBe(false);

    process.env.RAZORPAY_KEY_SECRET = "rzp_placeholder_secret";
    const placeholderSig = crypto
      .createHmac("sha256", "rzp_placeholder_secret")
      .update(`${orderId}|${paymentId}`)
      .digest("hex");
    expect(
      verifyPaymentSignature({ orderId, paymentId, signature: placeholderSig })
    ).toBe(false);
  });

  it("rejects simulated order_sim_ and pay_sim_ IDs in production even with matching HMAC", () => {
    setNodeEnv("production");
    const orderId = "order_sim_123456789";
    const paymentId = "pay_sim_987654321";
    const hmacSig = crypto
      .createHmac("sha256", testSecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    expect(
      verifyPaymentSignature({
        orderId,
        paymentId,
        signature: "arbitrary_simulated_sig",
      })
    ).toBe(false);
    expect(
      verifyPaymentSignature({
        orderId,
        paymentId,
        signature: hmacSig,
      })
    ).toBe(false);
    expect(
      verifyPaymentSignature({
        orderId: "order_N9K9g8Hj76Gfd5",
        paymentId,
        signature: "arbitrary",
      })
    ).toBe(false);
  });

  it("accepts paired simulated IDs in development/test mode and rejects mixed or empty-signature ones", () => {
    for (const envMode of ["development", "test"] as const) {
      setNodeEnv(envMode);
      expect(
        verifyPaymentSignature({
          orderId: "order_sim_123456789",
          paymentId: "pay_sim_987654321",
          signature: "sim_sig_ok",
        })
      ).toBe(true);

      // Missing signature or mixed real+simulated must fail even in dev/test
      expect(
        verifyPaymentSignature({
          orderId: "order_sim_123456789",
          paymentId: "pay_sim_987654321",
          signature: "",
        })
      ).toBe(false);
      expect(
        verifyPaymentSignature({
          orderId: "order_real_12345",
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
      contains: ["payment"],
      payload: { payment: { entity: { id: "pay_12345", status: "captured" } } },
    });

    const expectedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(payload)
      .digest("hex");

    expect(verifyWebhookSignature(payload, expectedSignature, webhookSecret)).toBe(true);
    expect(verifyWebhookSignature(payload, "invalid_sig_string", webhookSecret)).toBe(false);
  });
});

describe("POST /api/v1/payments/verify — Route Security & State Integrity", () => {
  const testSecret = "test_razorpay_secret_key_12345";
  const originalSecret = process.env.RAZORPAY_KEY_SECRET;
  const originalNodeEnv = process.env.NODE_ENV;

  function setNodeEnv(value: string | undefined) {
    (process.env as Record<string, string | undefined>).NODE_ENV = value;
  }

  function makeRequest(body: unknown) {
    return new NextRequest("http://localhost:3000/api/v1/payments/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RAZORPAY_KEY_SECRET = testSecret;
    setNodeEnv("production");
    mockGetCurrentCustomer.mockResolvedValue({ id: 42, fullName: "Test User" });
    mockGetCurrentAdmin.mockResolvedValue(null);
  });

  afterEach(() => {
    process.env.RAZORPAY_KEY_SECRET = originalSecret;
    setNodeEnv(originalNodeEnv);
  });

  it("rejects malformed or missing signature payloads without touching booking or payment state", async () => {
    const malformedCases = [
      "not-json",
      { bookingId: "abc", razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: "sig" },
      { bookingId: 10, razorpay_order_id: "order_1", razorpay_payment_id: "pay_1" },
      { bookingId: 10, razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: "   " },
      { bookingId: -5, razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: "abc" },
    ];

    for (const payload of malformedCases) {
      const res = await verifyPaymentPost(makeRequest(payload));
      expect(res.status).toBe(400);
    }

    expect(mockPrisma.booking.findUnique).not.toHaveBeenCalled();
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockPrisma.booking.update).not.toHaveBeenCalled();
  });

  it("rejects simulated payment IDs in production and leaves booking pending", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: 10,
      booking_code: "PR/2627/000010",
      customer_id: 42,
      status: "pending",
      deleted_at: null,
      total_amount: 5000,
    });
    mockPrisma.payment.findFirst.mockResolvedValue({
      id: 99,
      booking_id: 10,
      transaction_ref: "order_sim_12345",
      status: "pending",
      amount: 5000,
      metadata: {},
    });
    mockPrisma.payment.update.mockResolvedValue({ id: 99, status: "failed" });

    const res = await verifyPaymentPost(
      makeRequest({
        bookingId: 10,
        razorpay_order_id: "order_sim_12345",
        razorpay_payment_id: "pay_sim_99999",
        razorpay_signature: "fake_sig",
      })
    );

    expect(res.status).toBe(400);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockPrisma.booking.update).not.toHaveBeenCalled();
    expect(mockPrisma.payment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 99 },
        data: expect.objectContaining({ status: "failed" }),
      })
    );
  });

  it("rejects invalid production signature and does not confirm booking", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: 11,
      booking_code: "PR/2627/000011",
      customer_id: 42,
      status: "pending",
      deleted_at: null,
      total_amount: 7500,
    });
    mockPrisma.payment.findFirst.mockResolvedValue({
      id: 101,
      booking_id: 11,
      transaction_ref: "order_Real123",
      status: "pending",
      amount: 7500,
      metadata: {},
    });
    mockPrisma.payment.update.mockResolvedValue({ id: 101, status: "failed" });

    const res = await verifyPaymentPost(
      makeRequest({
        bookingId: 11,
        razorpay_order_id: "order_Real123",
        razorpay_payment_id: "pay_Real456",
        razorpay_signature: "0".repeat(64),
      })
    );

    expect(res.status).toBe(400);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockPrisma.booking.update).not.toHaveBeenCalled();
    expect(mockNotifyBookingConfirmed).not.toHaveBeenCalled();
  });

  it("rejects cross-customer verification attempts with 403 before verifying or mutating payments", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: 12,
      booking_code: "PR/2627/000012",
      customer_id: 999, // Different customer
      status: "pending",
      deleted_at: null,
      total_amount: 5000,
    });

    const res = await verifyPaymentPost(
      makeRequest({
        bookingId: 12,
        razorpay_order_id: "order_OtherUser",
        razorpay_payment_id: "pay_OtherUser",
        razorpay_signature: "0".repeat(64),
      })
    );

    expect(res.status).toBe(403);
    expect(mockPrisma.payment.update).not.toHaveBeenCalled();
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("confirms booking and marks payment successful on valid production signature", async () => {
    const orderId = "order_ValidProd123";
    const paymentId = "pay_ValidProd456";
    const validSig = crypto
      .createHmac("sha256", testSecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    const bookingRecord = {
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

    mockPrisma.booking.findUnique.mockResolvedValue(bookingRecord);
    mockPrisma.payment.findFirst.mockResolvedValue({
      id: 150,
      booking_id: 15,
      transaction_ref: orderId,
      status: "pending",
      amount: 5000,
      metadata: { orderId },
    });

    const txPaymentUpdate = vi.fn().mockResolvedValue({
      id: 150,
      transaction_ref: paymentId,
      status: "successful",
      amount: 5000,
    });
    const txBookingUpdate = vi.fn().mockResolvedValue({
      ...bookingRecord,
      status: "confirmed",
    });
    const txAuditCreate = vi.fn().mockResolvedValue({ id: 1 });

    mockPrisma.$transaction.mockImplementation(async (cb: any) =>
      cb({
        payment: { update: txPaymentUpdate },
        booking: { update: txBookingUpdate },
        auditLog: { create: txAuditCreate },
      })
    );

    const res = await verifyPaymentPost(
      makeRequest({
        bookingId: 15,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig,
      })
    );

    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.bookingStatus).toBe("confirmed");
    expect(txPaymentUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 150 },
        data: expect.objectContaining({ status: "successful", transaction_ref: paymentId }),
      })
    );
    expect(txBookingUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 15 },
        data: { status: "confirmed" },
      })
    );
  });
});
