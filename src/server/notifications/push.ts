import "server-only";
import { prisma } from "@/server/db/client";
import { getNotificationSettingsAsync, getNotificationSettings } from "@/server/settings";
import type { MobilePushConfig } from "@/types/siteSettings";

export type PushCategory = "booking" | "payment" | "kyc" | "status" | "refund" | "promo" | "system";

export interface InboxNotificationItem {
  id: string;
  title: string;
  body: string;
  category: PushCategory;
  route?: string;
  createdAt: string;
  read?: boolean;
}

const PROMO_INBOX_KEY = "mobile_promo_broadcasts";

function customerInboxKey(customerId: number): string {
  return `cust_push_inbox:${customerId}`;
}

function customerReadPromosKey(customerId: number): string {
  return `cust_promo_read:${customerId}`;
}

function isExpoPushToken(token: string): boolean {
  return (
    typeof token === "string" &&
    (token.startsWith("ExponentPushToken[") || token.startsWith("ExpoPushToken["))
  );
}

async function appendSettingList(key: string, item: InboxNotificationItem, maxItems = 25): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      try {
        await tx.$queryRaw`SELECT id FROM tbl_site_settings WHERE \`key\` = ${key} FOR UPDATE`;
      } catch {
        // Fallback when running under non-SQL test mocks
      }
      const existing = await (tx as any).siteSetting.findUnique({ where: { key } });
      const prev: InboxNotificationItem[] = Array.isArray(existing?.value) ? existing.value : [];
      const next = [item, ...prev].slice(0, maxItems);
      await (tx as any).siteSetting.upsert({
        where: { key },
        update: { value: next },
        create: { key, value: next },
      });
    });
  } catch {
    // Non-blocking storage fallback
  }
}

async function dispatchExpoMessages(
  tokens: string[],
  payload: { title: string; body: string; data?: Record<string, any> }
): Promise<{ sent: number; failed: number; deactivatedTokens: string[] }> {
  const validTokens = Array.from(new Set(tokens.filter(isExpoPushToken)));
  if (validTokens.length === 0) {
    return { sent: 0, failed: 0, deactivatedTokens: [] };
  }

  let sent = 0;
  let failed = 0;
  const deactivatedTokens: string[] = [];

  for (let i = 0; i < validTokens.length; i += 100) {
    const chunk = validTokens.slice(i, i + 100);
    try {
      const res = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-encoding": "gzip, deflate",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          chunk.map((to) => ({
            to,
            sound: "default",
            priority: "high",
            channelId: "default",
            title: payload.title,
            body: payload.body,
            data: payload.data || {},
          }))
        ),
      });

      const json = await res.json().catch(() => null);
      const tickets = Array.isArray(json?.data) ? json.data : [];

      chunk.forEach((tok, idx) => {
        const ticket = tickets[idx];
        if (ticket?.status === "ok") {
          sent += 1;
        } else {
          failed += 1;
          if (ticket?.details?.error === "DeviceNotRegistered") {
            deactivatedTokens.push(tok);
          }
        }
      });
    } catch {
      failed += chunk.length;
    }
  }

  if (deactivatedTokens.length > 0) {
    await prisma.userDevice
      .updateMany({
        where: { fcm_token: { in: deactivatedTokens } },
        data: { is_active: false },
      })
      .catch(() => {});
  }

  return { sent, failed, deactivatedTokens };
}

export async function getRegisteredDeviceStats(): Promise<{
  totalActive: number;
  ios: number;
  android: number;
  expoReady: number;
}> {
  try {
    const devices = await prisma.userDevice.findMany({
      where: { is_active: true },
      select: { device_type: true, fcm_token: true },
    });
    let ios = 0;
    let android = 0;
    let expoReady = 0;
    for (const d of devices) {
      if (d.device_type === "ios") ios += 1;
      else if (d.device_type === "android") android += 1;
      if (isExpoPushToken(d.fcm_token)) expoReady += 1;
    }
    return { totalActive: devices.length, ios, android, expoReady };
  } catch {
    return { totalActive: 0, ios: 0, android: 0, expoReady: 0 };
  }
}

/**
 * Sends a push notification to all active mobile devices of a customer and records it in their in-app inbox.
 */
export async function sendCustomerPush(params: {
  customerId?: number | null;
  category: Exclude<PushCategory, "promo">;
  title: string;
  body: string;
  route?: string;
}): Promise<void> {
  if (!params.customerId) return;

  try {
    const notifSettings = await getNotificationSettingsAsync().catch(() => getNotificationSettings());
    const pushCfg: Partial<MobilePushConfig> = notifSettings.mobilePush || {};
    if (pushCfg.enabled === false) return;

    const eventAllowed =
      (params.category === "booking" && pushCfg.sendOnBooking !== false) ||
      (params.category === "payment" && pushCfg.sendOnPayment !== false) ||
      (params.category === "kyc" && pushCfg.sendOnKyc !== false) ||
      (params.category === "status" && pushCfg.sendOnStatusUpdate !== false) ||
      (params.category === "refund" && pushCfg.sendOnRefund !== false) ||
      params.category === "system";

    if (!eventAllowed) return;

    await appendSettingList(customerInboxKey(params.customerId), {
      id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: params.title,
      body: params.body,
      category: params.category,
      route: params.route || "/(tabs)/bookings",
      createdAt: new Date().toISOString(),
      read: false,
    });

    const devices = await prisma.userDevice.findMany({
      where: { user_id: params.customerId, is_active: true },
      select: { fcm_token: true },
    });

    if (devices.length > 0) {
      await dispatchExpoMessages(
        devices.map((d) => d.fcm_token),
        {
          title: params.title,
          body: params.body,
          data: { route: params.route || "/(tabs)/bookings", category: params.category },
        }
      );
    }
  } catch (err) {
    console.warn("[Notification:Push] Failed silently:", err);
  }
}

/**
 * Broadcasts a promotional or announcement push to all active devices (or a single customer test target).
 */
export async function sendAdminPushBroadcast(params: {
  title: string;
  body: string;
  route?: string;
  testPhoneOrCustomerId?: string;
}): Promise<{
  mode: "test" | "broadcast";
  targetedDevices: number;
  sent: number;
  failed: number;
  deactivated: number;
}> {
  const cleanRoute = params.route || "/(tabs)";

  if (params.testPhoneOrCustomerId?.trim()) {
    const raw = params.testPhoneOrCustomerId.trim();
    const numericId = Number(raw);
    const digits10 = raw.replace(/[^0-9]/g, "").slice(-10);

    let customer: { id: number } | null = null;
    if (/^\d{1,6}$/.test(raw) && !isNaN(numericId) && numericId > 0) {
      customer = await prisma.customerUser.findFirst({
        where: { id: numericId, deleted_at: null },
        select: { id: true },
      });
    } else if (digits10.length === 10) {
      customer = await prisma.customerUser.findFirst({
        where: { phone: { endsWith: digits10 }, deleted_at: null },
        select: { id: true },
      });
    } else {
      throw new Error("Enter a valid numeric customer ID or 10-digit phone number for test push.");
    }

    if (!customer) {
      throw new Error("Customer not found for test push dispatch.");
    }

    await appendSettingList(customerInboxKey(customer.id), {
      id: `test_${Date.now()}`,
      title: params.title,
      body: params.body,
      category: "system",
      route: cleanRoute,
      createdAt: new Date().toISOString(),
      read: false,
    });

    const devices = await prisma.userDevice.findMany({
      where: { user_id: customer.id, is_active: true },
      select: { fcm_token: true },
    });

    const res = await dispatchExpoMessages(
      devices.map((d) => d.fcm_token),
      { title: params.title, body: params.body, data: { route: cleanRoute, category: "system" } }
    );

    return {
      mode: "test",
      targetedDevices: devices.length,
      sent: res.sent,
      failed: res.failed,
      deactivated: res.deactivatedTokens.length,
    };
  }

  // Record global broadcast so all mobile users also see it in In-App Notifications Inbox
  await appendSettingList(
    PROMO_INBOX_KEY,
    {
      id: `promo_${Date.now()}`,
      title: params.title,
      body: params.body,
      category: "promo",
      route: cleanRoute,
      createdAt: new Date().toISOString(),
      read: false,
    },
    12
  );

  const allDevices = await prisma.userDevice.findMany({
    where: {
      is_active: true,
      user: { deleted_at: null },
    },
    select: { fcm_token: true },
  });

  const res = await dispatchExpoMessages(
    allDevices.map((d) => d.fcm_token),
    { title: params.title, body: params.body, data: { route: cleanRoute, category: "promo" } }
  );

  return {
    mode: "broadcast",
    targetedDevices: allDevices.length,
    sent: res.sent,
    failed: res.failed,
    deactivated: res.deactivatedTokens.length,
  };
}

export async function getCustomerInboxNotifications(customerId: number): Promise<{
  items: InboxNotificationItem[];
  unreadCount: number;
}> {
  try {
    const [personalRow, promoRow, readPromoRow] = await Promise.all([
      (prisma as any).siteSetting.findUnique({ where: { key: customerInboxKey(customerId) } }),
      (prisma as any).siteSetting.findUnique({ where: { key: PROMO_INBOX_KEY } }),
      (prisma as any).siteSetting.findUnique({ where: { key: customerReadPromosKey(customerId) } }),
    ]);

    const personal: InboxNotificationItem[] = Array.isArray(personalRow?.value)
      ? personalRow.value
      : [];
    const readPromoMeta: { ids?: string[]; readAllBefore?: string } =
      readPromoRow?.value && typeof readPromoRow.value === "object" ? readPromoRow.value : {};
    const readIds = new Set(Array.isArray(readPromoMeta.ids) ? readPromoMeta.ids : []);
    const readBeforeTs = readPromoMeta.readAllBefore
      ? new Date(readPromoMeta.readAllBefore).getTime()
      : 0;

    const promos: InboxNotificationItem[] = (Array.isArray(promoRow?.value) ? promoRow.value : []).map(
      (p: InboxNotificationItem) => {
        const createdTs = new Date(p.createdAt).getTime();
        const isRead = readIds.has(p.id) || (readBeforeTs > 0 && createdTs <= readBeforeTs);
        return { ...p, read: Boolean(p.read || isRead) };
      }
    );

    const combined = [...personal, ...promos]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 30);

    const unreadCount = combined.filter((n) => !n.read).length;
    return { items: combined, unreadCount };
  } catch {
    return { items: [], unreadCount: 0 };
  }
}

export async function markCustomerInboxRead(
  customerId: number,
  notificationId?: string
): Promise<void> {
  try {
    const key = customerInboxKey(customerId);
    const existing = await (prisma as any).siteSetting.findUnique({ where: { key } });
    const list: InboxNotificationItem[] = Array.isArray(existing?.value) ? existing.value : [];

    if (list.length > 0) {
      const updated = list.map((item) =>
        !notificationId || item.id === notificationId ? { ...item, read: true } : item
      );
      await (prisma as any).siteSetting.update({
        where: { key },
        data: { value: updated },
      });
    }

    // Track read state for global broadcast promos per customer
    const promoReadKey = customerReadPromosKey(customerId);
    const existingPromoRead = await (prisma as any).siteSetting.findUnique({
      where: { key: promoReadKey },
    });
    const currentMeta: { ids?: string[]; readAllBefore?: string } =
      existingPromoRead?.value && typeof existingPromoRead.value === "object"
        ? existingPromoRead.value
        : {};
    const ids = Array.isArray(currentMeta.ids) ? [...currentMeta.ids] : [];
    const nextMeta = notificationId
      ? {
          ...currentMeta,
          ids: ids.includes(notificationId) ? ids : [...ids, notificationId].slice(-50),
        }
      : {
          ...currentMeta,
          readAllBefore: new Date().toISOString(),
        };

    await (prisma as any).siteSetting.upsert({
      where: { key: promoReadKey },
      update: { value: nextMeta },
      create: { key: promoReadKey, value: nextMeta },
    });
  } catch {
    // Graceful no-op
  }
}
