import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/server/db/client";
import { verifyAccessToken, getJwtSecret } from "@/server/auth/jwt";
import { PENDING_VERIFY_COOKIE_NAME } from "@/server/auth/otp";
import { apiSuccess } from "@/server/utils/api-response";
import { recordForensicEvent } from "@/server/logging/forensic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const authHeader = req.headers.get("authorization");
    let token: string | undefined;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
    } else {
      const cookieStore = await cookies();
      token = cookieStore.get("primerides_customer_token")?.value;
    }

    if (token) {
      const payload = await verifyAccessToken(token);
      if (payload?.sessionId) {
        await prisma.session.updateMany({
          where: { id: payload.sessionId },
          data: { is_revoked: true },
        });
      }
      if (payload?.id) {
        const cleanDeviceToken = typeof body.fcmToken === "string" ? body.fcmToken.trim() : "";
        if (cleanDeviceToken) {
          await prisma.userDevice.updateMany({
            where: { user_id: Number(payload.id), fcm_token: cleanDeviceToken },
            data: { is_active: false },
          });
        } else if (body.deactivateAllDevices === true) {
          await prisma.userDevice.updateMany({
            where: { user_id: Number(payload.id) },
            data: { is_active: false },
          });
        }
        recordForensicEvent({
          category: "AUTH",
          action: "CUSTOMER_LOGOUT",
          actorType: "customer",
          actorId: Number(payload.id),
          summary: `Customer #${payload.id} logged out${cleanDeviceToken ? " (single device)" : body.deactivateAllDevices === true ? " (all devices deactivated)" : ""}`,
        });
      }
    }

    // If a refreshToken is explicitly sent in body, revoke by hash
    if (body.refreshToken) {
      const encoder = new TextEncoder();
      const JWT_SECRET = getJwtSecret();
      const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(body.refreshToken + JWT_SECRET));
      const refreshTokenHash = Buffer.from(hashBuffer).toString("hex");

      await prisma.session.updateMany({
        where: { refresh_token_hash: refreshTokenHash },
        data: { is_revoked: true },
      });
    }

    // Clear cookies if on web
    const cookieStore = await cookies();
    cookieStore.delete("primerides_customer_token");
    cookieStore.delete("primerides_customer_refresh");
    cookieStore.delete(PENDING_VERIFY_COOKIE_NAME);

    return apiSuccess({ loggedOut: true }, "Logged out successfully.");
  } catch (err: any) {
    return apiSuccess({ loggedOut: true }, "Session cleared.");
  }
}
