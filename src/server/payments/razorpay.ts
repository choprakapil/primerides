import Razorpay from "razorpay";
import crypto from "crypto";

function getKeyId(): string {
  return process.env.RAZORPAY_KEY_ID || "";
}

function getKeySecret(): string {
  return process.env.RAZORPAY_KEY_SECRET || "";
}

function getWebhookSecret(): string {
  return process.env.RAZORPAY_WEBHOOK_SECRET || "";
}

export function isPaymentSimulationAllowed(): boolean {
  return process.env.NODE_ENV !== "production";
}

export function isRazorpayConfigured(): boolean {
  const keyId = getKeyId();
  const keySecret = getKeySecret();
  return (
    Boolean(keyId) &&
    Boolean(keySecret) &&
    !keyId.includes("placeholder") &&
    !keySecret.includes("placeholder")
  );
}

export function getRazorpayClient(): Razorpay | null {
  if (!isRazorpayConfigured()) {
    return null;
  }
  return new Razorpay({
    key_id: getKeyId(),
    key_secret: getKeySecret(),
  });
}

export interface CreateOrderParams {
  bookingId: number;
  amountInRupees: number;
  currency?: string;
  notes?: Record<string, string>;
}

export interface RazorpayOrderResult {
  id: string;
  amount: number; // in paise
  currency: string;
  receipt: string;
  status: string;
  isMock: boolean;
  keyId: string;
}

/**
 * Creates a Razorpay Order.
 * If live/test keys are configured, contacts Razorpay API.
 * If running locally with placeholder keys, produces a valid simulated order so developers can test without blocking.
 */
export async function createRazorpayOrder(params: CreateOrderParams): Promise<RazorpayOrderResult> {
  const { bookingId, amountInRupees, currency = "INR", notes = {} } = params;
  const amountInPaise = Math.round(amountInRupees * 100);
  const receipt = `BK-${bookingId}-${Date.now().toString().slice(-6)}`;

  const client = getRazorpayClient();

  if (client) {
    const order = await client.orders.create({
      amount: amountInPaise,
      currency,
      receipt,
      notes: {
        bookingId: String(bookingId),
        ...notes,
      },
    });

    return {
      id: order.id,
      amount: Number(order.amount),
      currency: order.currency,
      receipt: String(order.receipt || receipt),
      status: order.status,
      isMock: false,
      keyId: getKeyId(),
    };
  }

  if (!isPaymentSimulationAllowed()) {
    throw new Error("Razorpay payment gateway is not configured for production.");
  }

  // Graceful fallback for local development/test before keys are supplied
  const mockOrderId = `order_sim_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  return {
    id: mockOrderId,
    amount: amountInPaise,
    currency,
    receipt,
    status: "created",
    isMock: true,
    keyId: getKeyId() || "rzp_test_placeholder",
  };
}

/**
 * Verifies Razorpay payment signature from client checkout callback.
 * Formula: HMAC_SHA256(order_id + "|" + payment_id, secret) === signature
 */
export function verifyPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  if (!params || typeof params !== "object") {
    return false;
  }

  const { orderId, paymentId, signature } = params;
  if (
    typeof orderId !== "string" ||
    typeof paymentId !== "string" ||
    typeof signature !== "string"
  ) {
    return false;
  }

  const trimmedOrderId = orderId.trim();
  const trimmedPaymentId = paymentId.trim();
  const trimmedSignature = signature.trim();

  if (!trimmedOrderId || !trimmedPaymentId || !trimmedSignature) {
    return false;
  }

  const isSimulatedOrder = trimmedOrderId.startsWith("order_sim_");
  const isSimulatedPayment = trimmedPaymentId.startsWith("pay_sim_");

  // Simulated IDs are strictly forbidden in production and must both be simulated in dev/test
  if (isSimulatedOrder || isSimulatedPayment) {
    if (!isPaymentSimulationAllowed()) {
      return false;
    }
    return isSimulatedOrder && isSimulatedPayment;
  }

  const keySecret = getKeySecret();
  if (
    !keySecret ||
    (process.env.NODE_ENV === "production" && keySecret.includes("placeholder"))
  ) {
    return false;
  }

  if (!/^[a-f0-9]{64}$/i.test(trimmedSignature)) {
    return false;
  }

  const generatedSignature = crypto
    .createHmac("sha256", keySecret)
    .update(`${trimmedOrderId}|${trimmedPaymentId}`)
    .digest("hex");

  try {
    return crypto.timingSafeEqual(
      Buffer.from(generatedSignature, "hex"),
      Buffer.from(trimmedSignature.toLowerCase(), "hex")
    );
  } catch {
    return false;
  }
}

/**
 * Verifies Razorpay webhook payload signature.
 * Header: x-razorpay-signature
 */
export function verifyWebhookSignature(rawBody: string, signature: string, customSecret?: string): boolean {
  const secret = customSecret || getWebhookSecret();
  if (!secret || !signature || typeof rawBody !== "string" || typeof signature !== "string") {
    return false;
  }
  if (!/^[a-f0-9]{64}$/i.test(signature.trim())) {
    return false;
  }

  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  try {
    return crypto.timingSafeEqual(
      Buffer.from(expectedSignature, "hex"),
      Buffer.from(signature.trim().toLowerCase(), "hex")
    );
  } catch {
    return false;
  }
}

export interface CreateRefundParams {
  paymentId: string;
  amountInRupees: number;
  notes?: Record<string, string>;
  speed?: "normal" | "optimum";
}

export interface RazorpayRefundResult {
  id: string;
  amount: number; // in paise
  currency: string;
  paymentId: string;
  status: string;
  isMock: boolean;
}

/**
 * Executes a refund on a Razorpay payment.
 * If live keys are configured and payment is not a simulated mock ID, issues refund via Razorpay API.
 * Otherwise produces a simulated refund result for development/test environments.
 */
export async function createRazorpayRefund(params: CreateRefundParams): Promise<RazorpayRefundResult> {
  const { paymentId, amountInRupees, notes = {}, speed = "normal" } = params;
  const amountInPaise = Math.round(amountInRupees * 100);
  const client = getRazorpayClient();

  if (client && !paymentId.startsWith("pay_sim_") && !paymentId.startsWith("pay_test_")) {
    const refund = await (client.payments as any).refund(paymentId, {
      amount: amountInPaise,
      speed,
      notes,
    });

    return {
      id: refund.id,
      amount: Number(refund.amount),
      currency: refund.currency || "INR",
      paymentId: String(refund.payment_id),
      status: refund.status || "processed",
      isMock: false,
    };
  }

  if (!isPaymentSimulationAllowed()) {
    throw new Error("Simulated refunds are disabled in production.");
  }

  // Simulated gateway refund for local testing or simulated payments
  const mockRefundId = `rfnd_sim_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  return {
    id: mockRefundId,
    amount: amountInPaise,
    currency: "INR",
    paymentId,
    status: "processed",
    isMock: true,
  };
}
