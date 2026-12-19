import { NextRequest } from "next/server";
import { getCurrentCustomer } from "@/server/auth/customer";
import {
  getCustomerNotificationChannel,
  isValidNotificationChannel,
  setCustomerNotificationChannel,
} from "@/server/auth/preferences";
import { getNotificationSettingsAsync } from "@/server/settings";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";

/**
 * GET /api/v1/customer/preferences
 * Returns the customer's preferred alert/OTP channel ('whatsapp' | 'sms' | 'both') and admin policy.
 */
export async function GET(req: NextRequest) {
  try {
    const customer = await getCurrentCustomer(req);
    if (!customer) {
      return apiUnauthorized("Please log in to view your notification preferences.");
    }

    const notifSettings = await getNotificationSettingsAsync();
    const defaultChannel = notifSettings.customerRouting?.defaultChannel || "both";
    const allowCustomerChoice = notifSettings.customerRouting?.allowCustomerChannelChoice !== false;
    const channel = await getCustomerNotificationChannel(customer.id, defaultChannel);

    return apiSuccess({
      notificationChannel: channel,
      allowCustomerChannelChoice: allowCustomerChoice,
      defaultChannel,
      otpPolicy: notifSettings.customerRouting?.events?.otp || {
        allowWhatsapp: true,
        allowSms: true,
        sendEmail: false,
      },
    });
  } catch (err: any) {
    return apiError(err.message || "Failed to retrieve customer preferences.", 500);
  }
}

/**
 * PUT /api/v1/customer/preferences
 * Lets the logged-in customer choose SMS, WhatsApp, or Both for alerts & OTPs.
 */
export async function PUT(req: NextRequest) {
  try {
    const customer = await getCurrentCustomer(req);
    if (!customer) {
      return apiUnauthorized("Please log in to update your notification preferences.");
    }

    const notifSettings = await getNotificationSettingsAsync();
    if (notifSettings.customerRouting?.allowCustomerChannelChoice === false) {
      return apiError(
        "Notification channel selection is currently managed by PrimeRides Operations.",
        403
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawChannel = body?.notificationChannel;
    if (!isValidNotificationChannel(rawChannel)) {
      return apiError("Invalid channel. Allowed options: whatsapp, sms, or both.", 400);
    }

    const saved = await setCustomerNotificationChannel(customer.id, rawChannel);
    return apiSuccess(
      { notificationChannel: saved },
      `Notification & OTP channel preference updated to "${saved}".`
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to update notification preferences.", 500);
  }
}
