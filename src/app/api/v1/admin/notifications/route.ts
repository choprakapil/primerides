import { NextRequest } from "next/server";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { getNotificationSettingsAsync, saveNotificationSettingsAsync } from "@/server/settings";
import { getRegisteredDeviceStats } from "@/server/notifications/push";

function getVeblikaRuntimeStatus() {
  return {
    apiKeyConfigured: Boolean(process.env.VEBLIKA_WHATSAPP_API_KEY?.trim()),
    phoneNumberIdConfigured: Boolean(
      (process.env.VEBLIKA_PHONE_NUMBER_ID || process.env.WHATSAPP_PHONE_NUMBER_ID)?.trim()
    ),
    envTemplates: {
      language: process.env.VEBLIKA_TEMPLATE_LANGUAGE?.trim() || null,
      bookingConfirmedName: process.env.VEBLIKA_TEMPLATE_BOOKING_CONFIRMED?.trim() || null,
      kycApprovedName: process.env.VEBLIKA_TEMPLATE_KYC_APPROVED?.trim() || null,
      kycRejectedName: process.env.VEBLIKA_TEMPLATE_KYC_REJECTED?.trim() || null,
      bookingCancelledName: process.env.VEBLIKA_TEMPLATE_BOOKING_CANCELLED?.trim() || null,
      passwordResetName: process.env.VEBLIKA_TEMPLATE_PASSWORD_RESET?.trim() || null,
      adminAlertName: process.env.VEBLIKA_TEMPLATE_ADMIN_ALERT?.trim() || null,
      otpName: process.env.VEBLIKA_TEMPLATE_OTP?.trim() || null,
      paymentReminderName: process.env.VEBLIKA_TEMPLATE_PAYMENT_REMINDER?.trim() || null,
    },
  };
}

/**
 * GET /api/v1/admin/notifications
 * Fetch announcement bar, notification templates, Veblika template mapping, and runtime env status
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (
      !hasAdminPermission(admin, [
        ADMIN_PERMISSIONS.CONTENT_MANAGE,
        ADMIN_PERMISSIONS.ADMINS_MANAGE,
      ])
    ) {
      return apiError("Forbidden: You lack permission to view notification configuration.", 403);
    }

    const [notifications, deviceStats] = await Promise.all([
      getNotificationSettingsAsync(),
      getRegisteredDeviceStats(),
    ]);
    return apiSuccess({
      ...notifications,
      veblikaStatus: getVeblikaRuntimeStatus(),
      deviceStats,
    });
  } catch (err: any) {
    return apiError(err.message || "Failed to fetch notification settings", 500);
  }
}

/**
 * PUT /api/v1/admin/notifications
 * Update announcement bar, message templates, Veblika template mapping, or alert rules
 */
export async function PUT(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Insufficient permission to modify notification settings.", 403);
    }

    const rawBody = await req.json().catch(() => ({}));
    const payload: Record<string, any> = {};
    if (rawBody && typeof rawBody === "object") {
      if (rawBody.announcementBar !== undefined) payload.announcementBar = rawBody.announcementBar;
      else if (rawBody.banner !== undefined) payload.announcementBar = rawBody.banner;
      if (rawBody.mobilePush !== undefined) payload.mobilePush = rawBody.mobilePush;
      if (rawBody.mobileApp !== undefined) payload.mobileApp = rawBody.mobileApp;
      if (rawBody.adminAlerts !== undefined) payload.adminAlerts = rawBody.adminAlerts;
      if (rawBody.customerRouting !== undefined) payload.customerRouting = rawBody.customerRouting;
      if (rawBody.veblikaTemplates !== undefined) payload.veblikaTemplates = rawBody.veblikaTemplates;
      if (rawBody.templates !== undefined) payload.templates = rawBody.templates;
    }
    const updated = await saveNotificationSettingsAsync(payload);

    return apiSuccess(
      {
        ...updated,
        veblikaStatus: getVeblikaRuntimeStatus(),
      },
      "Notification settings saved successfully."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to save notification settings", 500);
  }
}
