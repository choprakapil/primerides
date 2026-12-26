import crypto from "crypto";

export interface MobileCheckoutPayload {
  orderId: string;
  bookingId: number;
  customerId: number;
  exp: number;
}

function getCheckoutSecret(): string {
  const secret = (process.env.JWT_SECRET || process.env.DOCUMENT_SIGNING_SECRET || "").trim();
  if (!secret) {
    throw new Error("JWT_SECRET or DOCUMENT_SIGNING_SECRET must be set to sign mobile checkout tokens.");
  }
  return secret;
}

export function createMobileCheckoutToken(
  input: Omit<MobileCheckoutPayload, "exp">,
  ttlSeconds = 900
): string {
  const payload: MobileCheckoutPayload = {
    ...input,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getCheckoutSecret())
    .update(`mobile-checkout:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyMobileCheckoutToken(token: string | null | undefined): MobileCheckoutPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  try {
    const expectedSig = crypto
      .createHmac("sha256", getCheckoutSecret())
      .update(`mobile-checkout:${encoded}`)
      .digest("base64url");
    const a = Buffer.from(providedSig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (
      typeof parsed?.orderId !== "string" ||
      typeof parsed?.bookingId !== "number" ||
      typeof parsed?.customerId !== "number" ||
      typeof parsed?.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed as MobileCheckoutPayload;
  } catch {
    return null;
  }
}
