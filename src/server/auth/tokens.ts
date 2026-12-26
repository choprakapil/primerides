export * from "./jwt";
import { prisma } from "../db/client";
import { createAccessToken, TokenPayload, getJwtSecret } from "./jwt";

const JWT_SECRET = getJwtSecret();

/**
 * Creates a cryptographically secure random refresh token and records it in tbl_sessions.
 */
export async function createRefreshTokenSession(params: {
  userId: number;
  userType: "admin" | "customer";
  ipAddress?: string;
  userAgent?: string;
}): Promise<{ refreshToken: string; sessionId: string; expiresAt: Date }> {
  const rawBytes = new Uint8Array(32);
  crypto.getRandomValues(rawBytes);
  const refreshToken = Buffer.from(rawBytes).toString("hex");

  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(refreshToken + JWT_SECRET));
  const refreshTokenHash = Buffer.from(hashBuffer).toString("hex");

  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

  const session = await prisma.session.create({
    data: {
      user_id: params.userId,
      user_type: params.userType,
      token_hash: "bearer_session",
      refresh_token_hash: refreshTokenHash,
      ip_address: params.ipAddress,
      user_agent: params.userAgent,
      expires_at: expiresAt,
      is_revoked: false,
    },
  });

  return { refreshToken, sessionId: session.id, expiresAt };
}

/**
 * Validates and atomically rotates a refresh token.
 */
export async function rotateRefreshToken(
  refreshToken: string,
  ipAddress?: string,
  userAgent?: string
): Promise<{ accessToken: string; newRefreshToken: string } | null> {
  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(refreshToken + JWT_SECRET));
  const refreshTokenHash = Buffer.from(hashBuffer).toString("hex");
  const now = new Date();

  const rotated = await prisma.$transaction(async (tx) => {
    const session = await tx.session.findFirst({
      where: {
        refresh_token_hash: refreshTokenHash,
        is_revoked: false,
        expires_at: { gt: now },
      },
    });

    if (!session) return null;

    const claim = await tx.session.updateMany({
      where: {
        id: session.id,
        is_revoked: false,
      },
      data: { is_revoked: true },
    });
    if (claim.count !== 1) return null;

    let phone: string | undefined;
    let name: string | undefined;
    let role: string | undefined;

    if (session.user_type === "customer") {
      const cust = await tx.customerUser.findUnique({
        where: { id: session.user_id, deleted_at: null },
        select: { id: true, phone: true, full_name: true, is_verified: true },
      });
      if (!cust || !cust.is_verified) return null;
      phone = cust.phone;
      name = cust.full_name;
    } else if (session.user_type === "admin") {
      const adm = await tx.adminUser.findUnique({
        where: { id: session.user_id, deleted_at: null },
        select: { id: true, name: true, role: true, is_active: true },
      });
      if (!adm || !adm.is_active) return null;
      name = adm.name;
      role = adm.role;
    }

    const rawBytes = new Uint8Array(32);
    crypto.getRandomValues(rawBytes);
    const newRefreshToken = Buffer.from(rawBytes).toString("hex");
    const nextHashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(newRefreshToken + JWT_SECRET));
    const nextRefreshTokenHash = Buffer.from(nextHashBuffer).toString("hex");
    const nextExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const newSession = await tx.session.create({
      data: {
        user_id: session.user_id,
        user_type: session.user_type,
        token_hash: "bearer_session",
        refresh_token_hash: nextRefreshTokenHash,
        ip_address: ipAddress,
        user_agent: userAgent,
        expires_at: nextExpiresAt,
        is_revoked: false,
      },
    });

    return { session, newSessionId: newSession.id, newRefreshToken, phone, name, role };
  });

  if (!rotated) return null;

  const accessToken = await createAccessToken(
    {
      id: rotated.session.user_id,
      type: rotated.session.user_type as "admin" | "customer",
      sessionId: rotated.newSessionId,
      ...(rotated.phone ? { phone: rotated.phone } : {}),
      ...(rotated.name ? { name: rotated.name } : {}),
      ...(rotated.role ? { role: rotated.role } : {}),
    },
    900
  );

  return { accessToken, newRefreshToken: rotated.newRefreshToken };
}
