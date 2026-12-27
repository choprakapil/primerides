import { NextRequest } from "next/server";
import { rotateRefreshToken } from "@/server/auth/tokens";
import { apiError, apiSuccess } from "@/server/utils/api-response";
import { authRateLimiter } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  // Apply rate limiting (5 requests per minute per IP)
  const rateLimitResult = await authRateLimiter(req);
  if (rateLimitResult) return rateLimitResult;
  try {
    const body = await req.json().catch(() => ({}));
    const cookieRefresh = req.cookies.get("primerides_customer_refresh")?.value;
    const refreshToken =
      typeof body.refreshToken === "string" && body.refreshToken.trim()
        ? body.refreshToken.trim()
        : cookieRefresh;

    if (!refreshToken) {
      return apiError("Refresh token is required.", 400);
    }

    const ipAddress = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;
    const userAgent = req.headers.get("user-agent") || undefined;

    const result = await rotateRefreshToken(refreshToken, ipAddress, userAgent);
    if (!result) {
      return apiError("Invalid, expired, or revoked refresh token.", 401);
    }

    const response = apiSuccess(result, "Token refreshed successfully.");
    // Keep web cookie session aligned when cookie refresh was used or in browser flow
    if (cookieRefresh || req.headers.get("x-client-platform")?.toLowerCase() === "web") {
      response.cookies.set("primerides_customer_token", result.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 900,
        path: "/",
      });
      response.cookies.set("primerides_customer_refresh", result.newRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 30,
        path: "/",
      });
    }

    return response;
  } catch (err: any) {
    return apiError(err.message || "Failed to refresh token", 500);
  }
}
