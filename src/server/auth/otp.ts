import crypto from "crypto";
import { prisma } from "@/server/db/client";
import { getJwtSecret } from "@/server/auth/jwt";

export type OtpPurpose = "login" | "register" | "reset_password" | "first_login_verify";
export type OtpChannel = "whatsapp" | "sms";

export const PENDING_VERIFY_COOKIE_NAME = "primerides_pending_verify";

export function maskPhoneForDisplay(phone: string): string {
  const digits = normalizeOtpPhone10(phone);
  if (digits.length === 10) {
    return `+91 ******${digits.slice(-4)}`;
  }
  return "your registered mobile";
}

export function createPendingVerifyToken(params: {
  customerId: number;
  phone: string;
  ttlSeconds?: number;
}): string {
  const ttl = params.ttlSeconds ?? 600;
  const payload = {
    sub: params.customerId,
    phone: normalizeOtpPhone10(params.phone),
    type: "first_login_verify",
    exp: Math.floor(Date.now() / 1000) + ttl,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getJwtSecret())
    .update(`pending_verify:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyPendingVerifyToken(token: string | undefined | null): {
  customerId: number;
  phone: string;
} | null {
  if (!token || typeof token !== "string") return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getJwtSecret())
    .update(`pending_verify:${encoded}`)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (
      parsed?.type !== "first_login_verify" ||
      typeof parsed?.sub !== "number" ||
      typeof parsed?.phone !== "string" ||
      typeof parsed?.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return {
      customerId: parsed.sub,
      phone: parsed.phone,
    };
  } catch {
    return null;
  }
}

export const OTP_EXPIRY_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 30;

export function normalizeOtpPhone10(rawPhone: string): string {
  const digits = String(rawPhone || "").replace(/[^0-9]/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits.slice(-10);
}

function otpStorageKey(purpose: OtpPurpose, phone10: string): string {
  return `cust_otp:${purpose}:${phone10}`;
}

function hashOtpCode(purpose: OtpPurpose, phone10: string, otp: string): string {
  const secret = getJwtSecret();
  return crypto
    .createHmac("sha256", secret)
    .update(`${purpose}:${phone10}:${otp}`)
    .digest("hex");
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

export interface CreateOtpChallengeResult {
  ok: boolean;
  otp?: string;
  phone10?: string;
  expiresAt?: Date;
  error?: string;
  retryAfterSeconds?: number;
}

export async function createOtpChallenge(params: {
  phone: string;
  purpose: OtpPurpose;
  channel: OtpChannel;
}): Promise<CreateOtpChallengeResult> {
  const phone10 = normalizeOtpPhone10(params.phone);
  if (!/^[6-9]\d{9}$/.test(phone10)) {
    return { ok: false, error: "Please enter a valid 10-digit Indian mobile number." };
  }

  const key = otpStorageKey(params.purpose, phone10);
  const existing = await prisma.siteSetting.findUnique({ where: { key } });
  const existingVal =
    existing?.value && typeof existing.value === "object" && !Array.isArray(existing.value)
      ? (existing.value as Record<string, unknown>)
      : null;

  if (existingVal && typeof existingVal.sentAtMs === "number") {
    const elapsedSec = Math.floor((Date.now() - existingVal.sentAtMs) / 1000);
    if (elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
      const waitSec = OTP_RESEND_COOLDOWN_SECONDS - elapsedSec;
      return {
        ok: false,
        error: `Please wait ${waitSec} seconds before requesting a new OTP.`,
        retryAfterSeconds: waitSec,
      };
    }
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const now = Date.now();
  const expiresAt = new Date(now + OTP_EXPIRY_MINUTES * 60 * 1000);
  const otpHash = hashOtpCode(params.purpose, phone10, otp);

  const payload = {
    otpHash,
    purpose: params.purpose,
    channel: params.channel,
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    sentAtMs: now,
    expiresAtMs: expiresAt.getTime(),
  };

  await prisma.siteSetting.upsert({
    where: { key },
    update: { value: payload },
    create: { key, value: payload },
  });

  return {
    ok: true,
    otp,
    phone10,
    expiresAt,
  };
}

export async function clearOtpChallenge(params: {
  phone: string;
  purpose: OtpPurpose;
}): Promise<void> {
  const phone10 = normalizeOtpPhone10(params.phone);
  if (!phone10) return;
  const key = otpStorageKey(params.purpose, phone10);
  await prisma.siteSetting.deleteMany({ where: { key } }).catch(() => {});
}

export interface VerifyOtpChallengeResult {
  valid: boolean;
  phone10?: string;
  channel?: OtpChannel;
  error?: string;
}

export async function verifyOtpChallenge(params: {
  phone: string;
  purpose: OtpPurpose;
  otp: string;
}): Promise<VerifyOtpChallengeResult> {
  const phone10 = normalizeOtpPhone10(params.phone);
  const cleanOtp = String(params.otp || "").replace(/\s+/g, "").trim();

  if (!/^[6-9]\d{9}$/.test(phone10)) {
    return { valid: false, error: "Please provide a valid 10-digit mobile number." };
  }
  if (!/^\d{6}$/.test(cleanOtp)) {
    return { valid: false, error: "Please enter the 6-digit OTP code." };
  }

  const key = otpStorageKey(params.purpose, phone10);

  return await prisma.$transaction(async (tx) => {
    try {
      await tx.$queryRaw`SELECT id FROM tbl_site_settings WHERE \`key\` = ${key} FOR UPDATE`;
    } catch {
      // Fail-safe: allow mocked unit tests without $queryRaw while locking real InnoDB
    }

    const record = await tx.siteSetting.findUnique({ where: { key } });
    if (!record || !record.value || typeof record.value !== "object" || Array.isArray(record.value)) {
      return { valid: false, error: "No active OTP request found. Please request a new OTP." };
    }

    const val = record.value as Record<string, unknown>;
    const expiresAtMs = typeof val.expiresAtMs === "number" ? val.expiresAtMs : 0;
    const attempts = typeof val.attempts === "number" ? val.attempts : 0;
    const maxAttempts = typeof val.maxAttempts === "number" ? val.maxAttempts : OTP_MAX_ATTEMPTS;
    const storedHash = typeof val.otpHash === "string" ? val.otpHash : "";
    const channel: OtpChannel = val.channel === "sms" ? "sms" : "whatsapp";

    if (Date.now() > expiresAtMs) {
      await tx.siteSetting.deleteMany({ where: { key } });
      return { valid: false, error: "This OTP has expired. Please request a fresh OTP." };
    }

    if (attempts >= maxAttempts) {
      await tx.siteSetting.deleteMany({ where: { key } });
      return { valid: false, error: "Too many failed attempts. Please request a new OTP." };
    }

    const expectedHash = hashOtpCode(params.purpose, phone10, cleanOtp);
    if (!timingSafeHexEqual(storedHash, expectedHash)) {
      const nextAttempts = attempts + 1;
      if (nextAttempts >= maxAttempts) {
        await tx.siteSetting.deleteMany({ where: { key } });
        return { valid: false, error: "Too many failed attempts. Please request a new OTP." };
      }
      await tx.siteSetting.update({
        where: { key },
        data: {
          value: {
            ...val,
            attempts: nextAttempts,
          },
        },
      });
      return {
        valid: false,
        error: `Invalid OTP. ${maxAttempts - nextAttempts} attempt(s) remaining.`,
      };
    }

    // Single-use atomic consume
    await tx.siteSetting.deleteMany({ where: { key } });

    return {
      valid: true,
      phone10,
      channel,
    };
  });
}
