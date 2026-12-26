import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentCustomer } from "@/server/auth/customer";
import {
  getCustomerNotificationChannel,
  isValidNotificationChannel,
  setCustomerNotificationChannel,
} from "@/server/auth/preferences";
import { getNotificationSettingsAsync } from "@/server/settings";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";

export interface SavedDeliveryAddress {
  id: string;
  label: string;
  address: string;
  city?: string;
}

function savedAddrKey(customerId: number): string {
  return `cust_saved_addrs:${customerId}`;
}

async function getSavedAddresses(customerId: number): Promise<SavedDeliveryAddress[]> {
  try {
    const row = await (prisma as any).siteSetting.findUnique({
      where: { key: savedAddrKey(customerId) },
    });
    return Array.isArray(row?.value) ? row.value : [];
  } catch {
    return [];
  }
}

/**
 * GET /api/v1/customer/preferences
 * Returns the customer's preferred alert/OTP channel, admin policy, and saved delivery addresses.
 */
export async function GET(req: NextRequest) {
  try {
    const customer = await getCurrentCustomer(req);
    if (!customer) {
      return apiUnauthorized("Please log in to view your preferences.");
    }

    const [notifSettings, savedAddresses] = await Promise.all([
      getNotificationSettingsAsync(),
      getSavedAddresses(customer.id),
    ]);
    const defaultChannel = notifSettings.customerRouting?.defaultChannel || "both";
    const allowCustomerChoice = notifSettings.customerRouting?.allowCustomerChannelChoice !== false;
    const channel = await getCustomerNotificationChannel(customer.id, defaultChannel);

    return apiSuccess({
      notificationChannel: channel,
      allowCustomerChannelChoice: allowCustomerChoice,
      defaultChannel,
      savedAddresses,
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
 * Updates preferred alert channel and/or saved delivery addresses.
 */
export async function PUT(req: NextRequest) {
  try {
    const customer = await getCurrentCustomer(req);
    if (!customer) {
      return apiUnauthorized("Please log in to update your preferences.");
    }

    const body = await req.json().catch(() => ({}));
    const rawChannel = body?.notificationChannel ?? body?.channel;
    const hasSavedAddresses = Array.isArray(body?.savedAddresses);

    let savedChannel: string | undefined;
    if (rawChannel !== undefined) {
      const notifSettings = await getNotificationSettingsAsync();
      if (notifSettings.customerRouting?.allowCustomerChannelChoice === false) {
        return apiError(
          "Notification channel selection is currently managed by PrimeRides Operations.",
          403
        );
      }
      if (!isValidNotificationChannel(rawChannel)) {
        return apiError("Invalid channel. Allowed options: whatsapp, sms, or both.", 400);
      }
      savedChannel = await setCustomerNotificationChannel(customer.id, rawChannel);
    }

    let nextAddresses: SavedDeliveryAddress[] | undefined;
    if (hasSavedAddresses) {
      nextAddresses = (body.savedAddresses as any[])
        .filter((a) => a && typeof a.address === "string" && a.address.trim().length > 0)
        .slice(0, 10)
        .map((a, idx) => ({
          id: typeof a.id === "string" && a.id.trim() ? a.id.trim() : `addr_${Date.now()}_${idx}`,
          label: typeof a.label === "string" && a.label.trim() ? a.label.trim() : "Saved Address",
          address: a.address.trim(),
          city: typeof a.city === "string" ? a.city.trim() : undefined,
        }));

      await (prisma as any).siteSetting.upsert({
        where: { key: savedAddrKey(customer.id) },
        update: { value: nextAddresses },
        create: { key: savedAddrKey(customer.id), value: nextAddresses },
      });
    }

    return apiSuccess(
      {
        ...(savedChannel ? { notificationChannel: savedChannel } : {}),
        ...(nextAddresses !== undefined ? { savedAddresses: nextAddresses } : {}),
      },
      "Customer preferences updated."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to update preferences.", 500);
  }
}
