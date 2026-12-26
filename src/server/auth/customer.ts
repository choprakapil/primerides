import { cookies, headers } from "next/headers";
import { prisma } from "../db/client";
import { verifyAccessToken } from "./jwt";

export interface CurrentCustomer {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
  avatarUrl: string | null;
  isVerified: boolean;
  createdAt: Date;
}

/**
 * Resolves the authenticated customer from either:
 * 1. HTTP-only cookie 'primerides_customer_token' (Web App)
 * 2. Header 'Authorization: Bearer <token>' (API / Mobile)
 */
export async function getCurrentCustomer(
  req?: Request | { headers?: Headers | { get(name: string): string | null }; cookies?: any }
): Promise<CurrentCustomer | null> {
  try {
    let token: string | undefined;

    // A. Check Authorization Header from passed req or Next.js headers
    if (req && "headers" in req && req.headers) {
      const authHeader =
        typeof (req.headers as any).get === "function"
          ? (req.headers as any).get("authorization")
          : (req.headers as any).authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        token = authHeader.substring(7);
      }
    }

    if (!token) {
      try {
        const headerList = await headers();
        const authHeader = headerList.get("authorization");
        if (authHeader && authHeader.startsWith("Bearer ")) {
          token = authHeader.substring(7);
        }
      } catch {}
    }

    // B. Check HTTP-only Web Cookie
    if (!token && req && "cookies" in req && req.cookies) {
      if (typeof req.cookies.get === "function") {
        token = req.cookies.get("primerides_customer_token")?.value;
      } else if (typeof req.cookies === "object") {
        token = (req.cookies as any).primerides_customer_token;
      }
    }

    if (!token) {
      try {
        const cookieStore = await cookies();
        token = cookieStore.get("primerides_customer_token")?.value;
      } catch {}
    }

    if (!token) return null;

    const payload = await verifyAccessToken(token);
    if (!payload || payload.type !== "customer") return null;

    if (payload.sessionId) {
      const session = await prisma.session.findUnique({
        where: { id: payload.sessionId },
        select: { is_revoked: true, expires_at: true, user_id: true, user_type: true },
      });
      if (
        !session ||
        session.is_revoked ||
        session.expires_at <= new Date() ||
        session.user_id !== payload.id ||
        session.user_type !== "customer"
      ) {
        return null;
      }
    }

    const customer = await prisma.customerUser.findUnique({
      where: { id: payload.id, deleted_at: null },
      select: {
        id: true,
        full_name: true,
        phone: true,
        email: true,
        avatar_url: true,
        is_verified: true,
        created_at: true,
      },
    });

    if (!customer) return null;

    return {
      id: customer.id,
      fullName: customer.full_name,
      phone: customer.phone,
      email: customer.email,
      avatarUrl: customer.avatar_url,
      isVerified: customer.is_verified,
      createdAt: customer.created_at,
    };
  } catch (err) {
    console.error("Error resolving current customer:", err);
    return null;
  }
}

/**
 * Resolves phone or email input into possible database match candidates.
 * Handles +91 prefixes, spaces, leading zeros, and case-insensitive email.
 */
export function getPhoneOrEmailCandidates(input: string): { phoneCandidates: string[]; emailCandidate?: string } {
  const trimmed = input.trim();
  const isEmail = trimmed.includes("@");

  if (isEmail) {
    return {
      phoneCandidates: [],
      emailCandidate: trimmed.toLowerCase(),
    };
  }

  const digits = trimmed.replace(/[^0-9]/g, "");
  const candidates = new Set<string>();
  candidates.add(trimmed);

  if (digits.length === 10) {
    candidates.add(digits);
    candidates.add(`+91${digits}`);
    candidates.add(`91${digits}`);
    candidates.add(`0${digits}`);
  } else if (digits.length === 12 && digits.startsWith("91")) {
    const raw10 = digits.substring(2);
    candidates.add(digits);
    candidates.add(`+${digits}`);
    candidates.add(raw10);
    candidates.add(`+91${raw10}`);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    const raw10 = digits.substring(1);
    candidates.add(digits);
    candidates.add(raw10);
    candidates.add(`+91${raw10}`);
  } else if (digits.length > 0) {
    candidates.add(digits);
    candidates.add(`+${digits}`);
  }

  return {
    phoneCandidates: Array.from(candidates),
    emailCandidate: trimmed.toLowerCase(),
  };
}

/**
 * Revokes a customer session by sessionId or refreshTokenHash.
 */
export async function revokeCustomerSession(sessionId: string) {
  try {
    await prisma.session.update({
      where: { id: sessionId },
      data: { is_revoked: true },
    });
  } catch (err) {
    console.warn("Could not revoke session:", err);
  }
}
