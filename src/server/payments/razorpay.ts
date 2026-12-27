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
  const env = process.env.NODE_ENV;
  return env === "development" || env === "test";
}

export function isGatewayRefundEligible(gateway: string, paymentRef: string): boolean {
  const gw = (gateway || "").trim().toLowerCase();
  const ref = (paymentRef || "").trim();
  if (gw !== "razorpay" || !ref.startsWith("pay_")) {
    return false;
  }
  const isSimulatedRef = ref.startsWith("pay_sim_") || ref.startsWith("pay_test_");
  if (isSimulatedRef && !isPaymentSimulationAllowed()) {
    return false;
  }
  return true;
}

export function isTestRazorpayKey(keyId: string = getKeyId()): boolean {
  return keyId.trim().startsWith("rzp_test_");
}

export function isLiveRazorpayKey(keyId: string = getKeyId()): boolean {
  return keyId.trim().startsWith("rzp_live_");
}

export function isRazorpayConfigured(): boolean {
  const keyId = getKeyId().trim();
  const keySecret = getKeySecret().trim();
  if (
    !keyId ||
    !keySecret ||
    keyId.includes("placeholder") ||
    keySecret.includes("placeholder")
  ) {
    return false;
  }

  // Production must reject test-mode credentials and require live rzp_live_ keys
  if (process.env.NODE_ENV === "production") {
    return isLiveRazorpayKey(keyId) && !isTestRazorpayKey(keyId);
  }

  return true;
}

export function getRazorpayClient(): Razorpay | null {
  if (!isRazorpayConfigured()) {
    return null;
  }
  return new Razorpay({
    key_id: getKeyId().trim(),
    key_secret: getKeySecret().trim(),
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

  if (process.env.NODE_ENV === "production" && isTestRazorpayKey()) {
    throw new Error("Test-mode Razorpay credentials cannot be used in production.");
  }

  if (!isPaymentSimulationAllowed()) {
    throw new Error("Razorpay payment gateway is not configured for this environment.");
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

  // Simulated IDs are strictly allowed only in development/test, never in production/unset/unknown
  if (isSimulatedOrder || isSimulatedPayment) {
    if (!isPaymentSimulationAllowed()) {
      return false;
    }
    return isSimulatedOrder && isSimulatedPayment;
  }

  const keyId = getKeyId().trim();
  const keySecret = getKeySecret().trim();
  if (!keySecret || keySecret.includes("placeholder")) {
    if (process.env.NODE_ENV === "production" || !keySecret) {
      return false;
    }
  }

  if (process.env.NODE_ENV === "production") {
    if (!isLiveRazorpayKey(keyId) || isTestRazorpayKey(keyId)) {
      return false;
    }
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

export interface GatewayPaymentVerificationResult {
  verified: boolean;
  isMock?: boolean;
  status?: string;
  method?: string;
  amountPaise?: number;
  currency?: string;
  reason?: string;
}

/**
 * Independently retrieves the payment from Razorpay's server-side API and validates
 * existence, order association, exact amount in paise, currency, and captured status.
 */
export async function verifyGatewayPaymentWithRazorpay(params: {
  orderId: string;
  paymentId: string;
  expectedAmountPaise: number;
  expectedCurrency?: string;
}): Promise<GatewayPaymentVerificationResult> {
  const { orderId, paymentId, expectedAmountPaise, expectedCurrency = "INR" } = params;
  const trimmedOrderId = orderId.trim();
  const trimmedPaymentId = paymentId.trim();

  const isSimulatedPair =
    trimmedOrderId.startsWith("order_sim_") && trimmedPaymentId.startsWith("pay_sim_");

  if (isSimulatedPair) {
    if (!isPaymentSimulationAllowed()) {
      return { verified: false, reason: "Simulated payments are forbidden in this environment." };
    }
    return {
      verified: true,
      isMock: true,
      status: "captured",
      method: "simulated_gateway",
      amountPaise: expectedAmountPaise,
      currency: expectedCurrency,
    };
  }

  const client = getRazorpayClient();
  if (!client) {
    return {
      verified: false,
      reason: "Razorpay gateway client is not configured with valid credentials for this environment.",
    };
  }

  let gatewayPayment: any;
  try {
    gatewayPayment = await client.payments.fetch(trimmedPaymentId);
  } catch (err: any) {
    return {
      verified: false,
      reason: err?.error?.description || err?.message || "Unable to verify payment with Razorpay gateway.",
    };
  }

  if (!gatewayPayment || gatewayPayment.id !== trimmedPaymentId) {
    return { verified: false, reason: "Payment ID does not exist at Razorpay." };
  }

  if (gatewayPayment.order_id !== trimmedOrderId) {
    return { verified: false, reason: "Payment does not belong to the expected Razorpay order." };
  }

  const actualAmountPaise = Number(gatewayPayment.amount);
  if (!Number.isFinite(actualAmountPaise) || actualAmountPaise !== expectedAmountPaise) {
    return { verified: false, reason: "Payment amount mismatch with server booking total." };
  }

  const actualCurrency = String(gatewayPayment.currency || "").toUpperCase();
  if (actualCurrency !== expectedCurrency.toUpperCase()) {
    return { verified: false, reason: "Payment currency mismatch." };
  }

  if (gatewayPayment.status !== "captured") {
    return {
      verified: false,
      reason: `Payment is not captured (current gateway status: ${String(gatewayPayment.status || "unknown")}).`,
    };
  }

  return {
    verified: true,
    isMock: false,
    status: String(gatewayPayment.status),
    method: String(gatewayPayment.method || "online_gateway"),
    amountPaise: actualAmountPaise,
    currency: actualCurrency,
  };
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
  mappedStatus: "refunded" | "pending" | "failed";
  needsInvestigation: boolean;
  isMock: boolean;
}

export function mapRazorpayRefundStatus(gatewayStatus: unknown): {
  mappedStatus: "refunded" | "pending" | "failed";
  needsInvestigation: boolean;
  rawStatus: string;
} {
  const normalized = typeof gatewayStatus === "string" ? gatewayStatus.trim().toLowerCase() : "";
  if (normalized === "processed") {
    return { mappedStatus: "refunded", needsInvestigation: false, rawStatus: normalized };
  }
  if (normalized === "pending") {
    return { mappedStatus: "pending", needsInvestigation: false, rawStatus: normalized };
  }
  if (normalized === "failed") {
    return { mappedStatus: "failed", needsInvestigation: false, rawStatus: normalized };
  }
  // Unknown/unsupported gateway states must remain pending reconciliation — never falsely refunded
  return {
    mappedStatus: "pending",
    needsInvestigation: true,
    rawStatus: normalized || "unknown",
  };
}

/**
 * Executes a refund on a Razorpay payment.
 * Maps gateway refund status strictly: processed -> refunded, pending -> pending, failed -> failed,
 * and unknown statuses -> pending (needsInvestigation: true).
 */
export async function createRazorpayRefund(params: CreateRefundParams): Promise<RazorpayRefundResult> {
  const { paymentId, amountInRupees, notes = {}, speed = "normal" } = params;
  const trimmedPaymentId = typeof paymentId === "string" ? paymentId.trim() : "";
  if (!trimmedPaymentId) {
    throw new Error("A valid payment ID is required to issue a refund.");
  }

  const amountInPaise = Math.round(Number(amountInRupees) * 100);
  if (!Number.isFinite(amountInPaise) || amountInPaise <= 0) {
    throw new Error("Refund amount must be a positive number.");
  }

  const isSimulatedRef =
    trimmedPaymentId.startsWith("pay_sim_") || trimmedPaymentId.startsWith("pay_test_");

  // Never allow simulated/test payment IDs to hit real gateway or generate simulated refunds outside dev/test
  if (isSimulatedRef && !isPaymentSimulationAllowed()) {
    throw new Error("Simulated or test-mode payment IDs cannot be refunded in this environment.");
  }

  const client = getRazorpayClient();

  if (client && !isSimulatedRef) {
    const refund = await (client.payments as any).refund(trimmedPaymentId, {
      amount: amountInPaise,
      speed,
      notes,
    });

    if (!refund || !refund.id) {
      throw new Error("Razorpay returned an invalid refund response.");
    }

    const mapped = mapRazorpayRefundStatus(refund.status);

    return {
      id: String(refund.id),
      amount: Number(refund.amount ?? amountInPaise),
      currency: String(refund.currency || "INR"),
      paymentId: String(refund.payment_id || trimmedPaymentId),
      status: mapped.rawStatus,
      mappedStatus: mapped.mappedStatus,
      needsInvestigation: mapped.needsInvestigation,
      isMock: false,
    };
  }

  if (!isPaymentSimulationAllowed()) {
    throw new Error("Razorpay gateway credentials are required to issue refunds in this environment.");
  }

  // Simulated gateway refund strictly for local development/test
  const mockRefundId = `rfnd_sim_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  return {
    id: mockRefundId,
    amount: amountInPaise,
    currency: "INR",
    paymentId: trimmedPaymentId,
    status: "processed",
    mappedStatus: "refunded",
    needsInvestigation: false,
    isMock: true,
  };
}
