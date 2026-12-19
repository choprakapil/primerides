import { prisma } from "@/server/db/client";
import type { CustomerNotificationChannel } from "@/types/siteSettings";

export const ALLOWED_NOTIFICATION_CHANNELS: readonly CustomerNotificationChannel[] = [
  "whatsapp",
  "sms",
  "both",
];

export function isValidNotificationChannel(val: unknown): val is CustomerNotificationChannel {
  return (
    typeof val === "string" &&
    ALLOWED_NOTIFICATION_CHANNELS.includes(val.trim().toLowerCase() as CustomerNotificationChannel)
  );
}

export function normalizeNotificationChannel(
  val: unknown,
  fallback: CustomerNotificationChannel = "both"
): CustomerNotificationChannel {
  if (typeof val !== "string") return fallback;
  const normalized = val.trim().toLowerCase();
  return ALLOWED_NOTIFICATION_CHANNELS.includes(normalized as CustomerNotificationChannel)
    ? (normalized as CustomerNotificationChannel)
    : fallback;
}

function preferenceKey(customerId: number): string {
  return `cust_notif_pref:${customerId}`;
}

export async function getCustomerNotificationChannel(
  customerId: number,
  fallback: CustomerNotificationChannel = "both"
): Promise<CustomerNotificationChannel> {
  if (!Number.isSafeInteger(customerId) || customerId <= 0) {
    return fallback;
  }

  try {
    const record = await prisma.siteSetting.findUnique({
      where: { key: preferenceKey(customerId) },
    });
    const value = record?.value as Record<string, unknown> | null | undefined;
    return normalizeNotificationChannel(value?.channel, fallback);
  } catch {
    return fallback;
  }
}

export async function setCustomerNotificationChannel(
  customerId: number,
  channel: CustomerNotificationChannel
): Promise<CustomerNotificationChannel> {
  const safeChannel = normalizeNotificationChannel(channel, "both");
  const key = preferenceKey(customerId);
  const payload = {
    channel: safeChannel,
    updatedAt: new Date().toISOString(),
  };

  await prisma.siteSetting.upsert({
    where: { key },
    update: { value: payload },
    create: { key, value: payload },
  });

  return safeChannel;
}
