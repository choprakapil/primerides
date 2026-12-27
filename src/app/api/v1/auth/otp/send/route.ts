import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getPhoneOrEmailCandidates } from "@/server/auth/customer";
import {
  clearOtpChallenge,
  createOtpChallenge,
  normalizeOtpPhone10,
  PENDING_VERIFY_COOKIE_NAME,
  verifyPendingVerifyToken,
  type OtpChannel,
  type OtpPurpose,
} from "@/server/auth/otp";
import { sendCustomerOtpNotification } from "@/server/notifications";
import { getNotificationSettingsAsync } from "@/server/settings";
import { authRateLimiter } from "@/lib/rateLimit";
import { apiError, apiSuccess } from "@/server/utils/api-response";

const ALLOWED_PURPOSES: readonly OtpPurpose[] = [
  "login",
  "register",
  "reset_password",
  "first_login_verify",
];

/**
 * POST /api/v1/auth/otp/send
 * Dispatches a 6-digit single-use OTP over WhatsApp (Veblika) or SMS per customer choice & Admin OTP policy.
 */
export async function POST(req: NextRequest) {
  const rateLimitResult = await authRateLimiter(req);
  if (rateLimitResult) return rateLimitResult;

  try {
    const body = await req.json().catch(() => ({}));
    const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
    const rawPurpose = typeof body.purpose === "string" ? body.purpose.trim().toLowerCase() : "login";
    const rawChannel = typeof body.channel === "string" ? body.channel.trim().toLowerCase() : "whatsapp";

    if (!ALLOWED_PURPOSES.includes(rawPurpose as OtpPurpose)) {
      return apiError("Invalid OTP purpose. Allowed: login, register, reset_password, first_login_verify.", 400);
    }
    const purpose = rawPurpose as OtpPurpose;

    if (rawChannel !== "whatsapp" && rawChannel !== "sms") {
      return apiError("Invalid OTP channel. Select either whatsapp or sms.", 400);
    }
    const requestedChannel: OtpChannel = rawChannel;

    const notifSettings = await getNotificationSettingsAsync();
    const otpRule = notifSettings.customerRouting?.events?.otp ?? {
      allowWhatsapp: true,
      allowSms: true,
      sendEmail: false,
    };

    if (requestedChannel === "whatsapp" && !otpRule.allowWhatsapp) {
      return apiError("WhatsApp OTP delivery is currently disabled by administrator.", 400);
    }
    if (requestedChannel === "sms" && !otpRule.allowSms) {
      return apiError("SMS OTP delivery is currently disabled by administrator.", 400);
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
        select: { id: true, full_name: true, phone: true, is_verified: true },
      });
      if (!customer) {
        return apiError("Customer account not found.", 404);
      }
      if (customer.is_verified) {
        return apiError("Your mobile number is already verified. Please sign in normally.", 400);
      }

      const challenge = await createOtpChallenge({
        phone: customer.phone,
        purpose: "first_login_verify",
        channel: requestedChannel,
      });
      if (!challenge.ok || !challenge.otp) {
        return apiError(challenge.error || "Unable to generate OTP.", 429);
      }

      const dispatch = await sendCustomerOtpNotification({
        customerId: customer.id,
        customerName: customer.full_name || undefined,
        phone: customer.phone,
        otp: challenge.otp,
        purpose: "login",
        channel: requestedChannel,
      });

      if (
        requestedChannel === "whatsapp" &&
        dispatch.whatsappResult &&
        !dispatch.whatsappResult.sent &&
        dispatch.whatsappResult.mode !== "stub"
      ) {
        await clearOtpChallenge({ phone: customer.phone, purpose: "first_login_verify" });
        const hint =
          dispatch.whatsappResult.errorType === "ConversationExpiredError"
            ? "WhatsApp 24-hour window closed and OTP Meta template is not yet approved. Select SMS or message our WhatsApp number first."
            : dispatch.whatsappResult.error || "WhatsApp OTP dispatch could not complete.";
        return apiError(hint, 502);
      }
      if (requestedChannel === "sms" && !dispatch.smsDispatched) {
        await clearOtpChallenge({ phone: customer.phone, purpose: "first_login_verify" });
        return apiError(dispatch.smsResult?.error || "SMS OTP gateway dispatch failed. Please retry.", 502);
      }

      return apiSuccess(
        {
          sent: true,
          channelUsed: dispatch.channelUsed,
          whatsappMode: dispatch.whatsappResult?.mode || null,
          whatsappSent: Boolean(dispatch.whatsappResult?.sent),
          smsDispatched: dispatch.smsDispatched,
          expiresInSeconds: 600,
        },
        `6-digit verification OTP sent via ${dispatch.channelUsed.toUpperCase()}.`
      );
    }

    const phone10 = normalizeOtpPhone10(rawPhone);
    if (!/^[6-9]\d{9}$/.test(phone10)) {
      return apiError("Please enter a valid 10-digit Indian mobile number.", 400);
    }

    const { phoneCandidates } = getPhoneOrEmailCandidates(phone10);
    const existingCustomer = await prisma.customerUser.findFirst({
      where: {
        OR: phoneCandidates.map((p) => ({ phone: p })),
        deleted_at: null,
      },
      select: { id: true, full_name: true, phone: true },
    });

    if (purpose === "register" && existingCustomer) {
      return apiError("An account with this mobile number already exists. Please sign in.", 409);
    }

    // For reset_password when phone does not exist, avoid account enumeration
    if (purpose === "reset_password" && !existingCustomer) {
      return apiSuccess(
        {
          sent: true,
          channelUsed: requestedChannel,
          expiresInSeconds: 600,
        },
        `If an account matches this mobile number, an OTP has been sent via ${requestedChannel.toUpperCase()}.`
      );
    }

    const challenge = await createOtpChallenge({
      phone: phone10,
      purpose,
      channel: requestedChannel,
    });

    if (!challenge.ok || !challenge.otp) {
      return apiError(challenge.error || "Unable to generate OTP.", 429);
    }

    const dispatch = await sendCustomerOtpNotification({
      customerId: existingCustomer?.id,
      customerName: existingCustomer?.full_name || undefined,
      phone: existingCustomer?.phone || phone10,
      otp: challenge.otp,
      purpose,
      channel: requestedChannel,
    });

    if (
      requestedChannel === "whatsapp" &&
      dispatch.whatsappResult &&
      !dispatch.whatsappResult.sent &&
      dispatch.whatsappResult.mode !== "stub"
    ) {
      await clearOtpChallenge({ phone: phone10, purpose });
      const hint =
        dispatch.whatsappResult.errorType === "ConversationExpiredError"
          ? "WhatsApp 24-hour window closed and OTP Meta template is not yet approved. Select SMS or message our WhatsApp number first."
          : dispatch.whatsappResult.error || "WhatsApp OTP dispatch could not complete.";
      return apiError(hint, 502);
    }
    if (requestedChannel === "sms" && !dispatch.smsDispatched) {
      await clearOtpChallenge({ phone: phone10, purpose });
      return apiError(dispatch.smsResult?.error || "SMS OTP gateway dispatch failed. Please retry.", 502);
    }

    return apiSuccess(
      {
        sent: true,
        accountExists: Boolean(existingCustomer),
        channelUsed: dispatch.channelUsed,
        whatsappMode: dispatch.whatsappResult?.mode || null,
        whatsappSent: Boolean(dispatch.whatsappResult?.sent),
        smsDispatched: dispatch.smsDispatched,
        expiresInSeconds: 600,
      },
      existingCustomer
        ? `6-digit OTP sent via ${dispatch.channelUsed.toUpperCase()}.`
        : `6-digit OTP sent via ${dispatch.channelUsed.toUpperCase()}. New number — your account will be created automatically upon verification.`
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to send OTP.", 500);
  }
}
