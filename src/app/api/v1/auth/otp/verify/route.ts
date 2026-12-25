import crypto from "crypto";
import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { hashPassword } from "@/server/auth/passwords";
import { createAccessToken, createRefreshTokenSession } from "@/server/auth/tokens";
import { getPhoneOrEmailCandidates } from "@/server/auth/customer";
import {
  PENDING_VERIFY_COOKIE_NAME,
  verifyOtpChallenge,
  verifyPendingVerifyToken,
  type OtpPurpose,
} from "@/server/auth/otp";
import {
  normalizeNotificationChannel,
  setCustomerNotificationChannel,
} from "@/server/auth/preferences";
import { authRateLimiter } from "@/lib/rateLimit";
import { apiCreated, apiError, apiSuccess } from "@/server/utils/api-response";

const ALLOWED_PURPOSES: readonly OtpPurpose[] = [
  "login",
  "register",
  "reset_password",
  "first_login_verify",
];

/**
 * POST /api/v1/auth/otp/verify
 * Verifies a 6-digit single-use OTP for login, registration, or password reset.
 */
export async function POST(req: NextRequest) {
  const rateLimitResult = await authRateLimiter(req);
  if (rateLimitResult) return rateLimitResult;

  try {
    const body = await req.json().catch(() => ({}));
    const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
    const rawOtp = typeof body.otp === "string" ? body.otp.trim() : "";
    const rawPurpose = typeof body.purpose === "string" ? body.purpose.trim().toLowerCase() : "login";

    if (!ALLOWED_PURPOSES.includes(rawPurpose as OtpPurpose)) {
      return apiError("Invalid OTP purpose.", 400);
    }
    const purpose = rawPurpose as OtpPurpose;

    if (purpose === "reset_password") {
      const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
      if (newPassword.length < 8) {
        return apiError("New password must be at least 8 characters long.", 400);
      }

      const check = await verifyOtpChallenge({ phone: rawPhone, purpose, otp: rawOtp });
      if (!check.valid || !check.phone10) {
        return apiError(check.error || "Invalid OTP.", 400);
      }

      const { phoneCandidates } = getPhoneOrEmailCandidates(check.phone10);
      const customer = await prisma.customerUser.findFirst({
        where: {
          OR: phoneCandidates.map((p) => ({ phone: p })),
          deleted_at: null,
        },
      });
      if (!customer) {
        return apiError("Account not found for this mobile number.", 404);
      }

      const hashedPassword = await hashPassword(newPassword);
      await prisma.$transaction(async (tx) => {
        await tx.customerUser.update({
          where: { id: customer.id },
          data: { password: hashedPassword },
        });
        await tx.session.updateMany({
          where: { user_id: customer.id, user_type: "customer", is_revoked: false },
          data: { is_revoked: true },
        });
      });

      return apiSuccess(
        { reset: true },
        "Password updated successfully via OTP. Please sign in with your new password."
      );
    }

    if (purpose === "register") {
      const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
      const password = typeof body.password === "string" ? body.password : "";
      const email =
        typeof body.email === "string" && body.email.trim()
          ? body.email.trim().toLowerCase()
          : null;
      const preferredChannel = normalizeNotificationChannel(
        body.notificationChannel || checkFallbackChannel(body.channel),
        "both"
      );

      if (fullName.length < 2 || password.length < 6) {
        return apiError("Full name and password (min 6 chars) are required.", 400);
      }

      const check = await verifyOtpChallenge({ phone: rawPhone, purpose, otp: rawOtp });
      if (!check.valid || !check.phone10) {
        return apiError(check.error || "Invalid OTP.", 400);
      }

      const { phoneCandidates } = getPhoneOrEmailCandidates(check.phone10);
      const existingPhone = await prisma.customerUser.findFirst({
        where: {
          OR: phoneCandidates.map((p) => ({ phone: p })),
          deleted_at: null,
        },
      });
      if (existingPhone) {
        return apiError("An account with this phone number already exists.", 409);
      }

      if (email) {
        const existingEmail = await prisma.customerUser.findFirst({
          where: { email, deleted_at: null },
        });
        if (existingEmail) {
          return apiError("An account with this email address already exists.", 409);
        }
      }

      const hashedPassword = await hashPassword(password);
      const customer = await prisma.customerUser.create({
        data: {
          phone: check.phone10,
          full_name: fullName,
          email,
          password: hashedPassword,
          is_verified: true,
        },
      });

      await setCustomerNotificationChannel(customer.id, preferredChannel).catch(() => {});

      const ipAddress = req.headers.get("x-forwarded-for") || undefined;
      const userAgent = req.headers.get("user-agent") || undefined;
      const session = await createRefreshTokenSession({
        userId: customer.id,
        userType: "customer",
        ipAddress,
        userAgent,
      });
      const accessToken = await createAccessToken(
        {
          id: customer.id,
          phone: customer.phone,
          name: customer.full_name,
          type: "customer",
          sessionId: session.sessionId,
        },
        900
      );

      const res = apiCreated(
        {
          accessToken,
          refreshToken: session.refreshToken,
          tokenType: "Bearer",
          expiresIn: 900,
          customer: {
            id: customer.id,
            fullName: customer.full_name,
            phone: customer.phone,
            email: customer.email,
            avatarUrl: customer.avatar_url,
            notificationChannel: preferredChannel,
          },
        },
        "Account created and verified via OTP."
      );
      res.cookies.set("primerides_customer_token", accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 900,
        path: "/",
      });
      res.cookies.set("primerides_customer_refresh", session.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 30,
        path: "/",
      });
      return res;
    }

    if (purpose === "first_login_verify") {
      const pendingToken = req.cookies.get(PENDING_VERIFY_COOKIE_NAME)?.value;
      const pending = verifyPendingVerifyToken(pendingToken);
      if (!pending) {
        return apiError(
          "Your verification session expired. Please sign in with your password again.",
          401
        );
      }

      const customer = await prisma.customerUser.findFirst({
        where: { id: pending.customerId, deleted_at: null },
      });
      if (!customer) {
        return apiError("Account not found.", 404);
      }

      const check = await verifyOtpChallenge({
        phone: customer.phone,
        purpose: "first_login_verify",
        otp: rawOtp,
      });
      if (!check.valid || !check.phone10) {
        return apiError(check.error || "Invalid OTP.", 401);
      }

      if (!customer.is_verified) {
        await prisma.customerUser.update({
          where: { id: customer.id },
          data: { is_verified: true },
        });
      }

      const ipAddress = req.headers.get("x-forwarded-for") || undefined;
      const userAgent = req.headers.get("user-agent") || undefined;
      const session = await createRefreshTokenSession({
        userId: customer.id,
        userType: "customer",
        ipAddress,
        userAgent,
      });
      const accessToken = await createAccessToken(
        {
          id: customer.id,
          phone: customer.phone,
          name: customer.full_name,
          type: "customer",
          sessionId: session.sessionId,
        },
        900
      );

      const res = apiSuccess(
        {
          verified: true,
          accessToken,
          refreshToken: session.refreshToken,
          tokenType: "Bearer",
          expiresIn: 900,
          customer: {
            id: customer.id,
            fullName: customer.full_name,
            phone: customer.phone,
            email: customer.email,
            avatarUrl: customer.avatar_url,
          },
        },
        "Mobile number verified! Signing you in..."
      );
      res.cookies.delete(PENDING_VERIFY_COOKIE_NAME);
      res.cookies.set("primerides_customer_token", accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 900,
        path: "/",
      });
      res.cookies.set("primerides_customer_refresh", session.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 30,
        path: "/",
      });
      return res;
    }

    // purpose === "login"
    const check = await verifyOtpChallenge({ phone: rawPhone, purpose: "login", otp: rawOtp });
    if (!check.valid || !check.phone10) {
      return apiError(check.error || "Invalid OTP.", 401);
    }

    const { phoneCandidates } = getPhoneOrEmailCandidates(check.phone10);
    let customer = await prisma.customerUser.findFirst({
      where: {
        OR: phoneCandidates.map((p) => ({ phone: p })),
        deleted_at: null,
      },
    });
    let createdNewAccount = false;
    if (!customer) {
      const requestedName =
        typeof body.fullName === "string" && body.fullName.trim().length >= 2
          ? body.fullName.trim().slice(0, 120)
          : "PrimeRides Guest";
      const randomSecret = crypto.randomBytes(16).toString("hex");
      const hashedSecret = await hashPassword(randomSecret);
      customer = await prisma.customerUser.create({
        data: {
          phone: check.phone10,
          full_name: requestedName,
          password: hashedSecret,
          is_verified: true,
        },
      });
      createdNewAccount = true;
    } else if (customer.is_verified === false) {
      await prisma.customerUser.update({
        where: { id: customer.id },
        data: { is_verified: true },
      }).catch(() => {});
    }

    const ipAddress = req.headers.get("x-forwarded-for") || undefined;
    const userAgent = req.headers.get("user-agent") || undefined;
    const session = await createRefreshTokenSession({
      userId: customer.id,
      userType: "customer",
      ipAddress,
      userAgent,
    });
    const accessToken = await createAccessToken(
      {
        id: customer.id,
        phone: customer.phone,
        name: customer.full_name,
        type: "customer",
        sessionId: session.sessionId,
      },
      900
    );

    const res = apiSuccess(
      {
        accessToken,
        refreshToken: session.refreshToken,
        tokenType: "Bearer",
        expiresIn: 900,
        createdNewAccount,
        customer: {
          id: customer.id,
          fullName: customer.full_name,
          phone: customer.phone,
          email: customer.email,
          avatarUrl: customer.avatar_url,
        },
      },
      createdNewAccount
        ? "Account created and signed in via OTP successfully."
        : "Signed in via OTP successfully."
    );
    res.cookies.set("primerides_customer_token", accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 900,
      path: "/",
    });
    res.cookies.set("primerides_customer_refresh", session.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30,
      path: "/",
    });
    return res;
  } catch (err: any) {
    return apiError(err.message || "Failed to verify OTP.", 500);
  }
}

function checkFallbackChannel(val: unknown): string {
  return typeof val === "string" ? val : "both";
}
