import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { hashPassword } from "@/server/auth/passwords";
import { createAccessToken, createRefreshTokenSession } from "@/server/auth/tokens";
import { apiCreated, apiError } from "@/server/utils/api-response";
import { authRateLimiter } from "@/lib/rateLimit";
import { isValidNotificationChannel, setCustomerNotificationChannel } from "@/server/auth/preferences";
import { getPhoneOrEmailCandidates } from "@/server/auth/customer";
import { normalizeOtpPhone10 } from "@/server/auth/otp";
import { recordForensicEvent } from "@/server/logging/forensic";

export async function POST(req: NextRequest) {
  // Apply rate limiting (5 requests per minute per IP)
  const rateLimitResult = await authRateLimiter(req);
  if (rateLimitResult) return rateLimitResult;
  try {
    const body = await req.json().catch(() => ({}));
    const { phone, fullName, password, email, deviceType, fcmToken, notificationChannel } = body;

    // 1. Validation
    if (!phone?.trim() || !fullName?.trim() || !password) {
      return apiError("Phone number, full name, and password are required.", 400);
    }

    if (password.length < 8) {
      return apiError("Password must be at least 8 characters long.", 400);
    }

    const rawPhone = phone.trim();
    const digitsOnly = normalizeOtpPhone10(rawPhone);
    if (!/^[6-9]\d{9}$/.test(digitsOnly)) {
      return apiError("Please enter a valid 10-digit Indian mobile number.", 400);
    }
    const cleanPhone = digitsOnly;
    const cleanEmail = email?.trim()?.toLowerCase() || null;

    // 2. Check Existing Phone across all formatting variants (+91, 0, raw)
    const { phoneCandidates } = getPhoneOrEmailCandidates(rawPhone);
    const existingPhone = await prisma.customerUser.findFirst({
      where: {
        OR: Array.from(new Set([cleanPhone, rawPhone, ...phoneCandidates])).map((p) => ({ phone: p })),
        deleted_at: null,
      },
    });
    if (existingPhone) {
      return apiError("An account with this phone number already exists.", 409);
    }

    // 3. Check Existing Email if provided
    if (cleanEmail) {
      const existingEmail = await prisma.customerUser.findFirst({
        where: { email: cleanEmail, deleted_at: null },
      });
      if (existingEmail) {
        return apiError("An account with this email address already exists.", 409);
      }
    }

    // 4. Hash Password with Argon2id
    const hashedPassword = await hashPassword(password);

    // 5. Create Customer User (unverified until first OTP challenge completes)
    const customer = await prisma.customerUser.create({
      data: {
        phone: cleanPhone,
        full_name: fullName.trim(),
        email: cleanEmail,
        password: hashedPassword,
        is_verified: false,
      },
    });

    if (isValidNotificationChannel(notificationChannel)) {
      await setCustomerNotificationChannel(customer.id, notificationChannel).catch(() => {});
    }

    recordForensicEvent({
      category: "AUTH",
      action: "CUSTOMER_REGISTERED",
      actorType: "customer",
      actorId: customer.id,
      entity: "CustomerUser",
      entityId: customer.id,
      summary: `Customer #${customer.id} (${customer.full_name}) registered on ${deviceType || "web"}`,
      meta: { phone: customer.phone, deviceType: deviceType || "web" },
    });

    // 6. Record Device if FCM token provided
    if (fcmToken) {
      await prisma.userDevice.create({
        data: {
          user_id: customer.id,
          device_type: deviceType || "web",
          fcm_token: fcmToken,
          is_active: true,
        },
      });
    }

    return apiCreated({
      requiresOtpVerification: true,
      customer: {
        id: customer.id,
        fullName: customer.full_name,
        phone: customer.phone,
        email: customer.email,
        isVerified: false,
        createdAt: customer.created_at,
      },
    }, "Account created. Please complete mobile OTP verification to sign in.");
  } catch (err: any) {
    console.error("Register API error:", err);
    return apiError(err.message || "Registration failed", 500);
  }
}
