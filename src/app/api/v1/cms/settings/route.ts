import { NextRequest } from "next/server";
import {
  getSiteSettingsAsync,
  getFooterConfigAsync,
  getNotificationSettingsAsync,
} from "@/server/settings";
import { apiError, apiSuccess } from "@/server/utils/api-response";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * GET /api/v1/cms/settings
 * Public endpoint providing branding, phone numbers, WhatsApp, addresses, footer, and announcement banner.
 */
export async function GET(req: NextRequest) {
  try {
    const [siteSettings, footerConfig, notificationSettings] = await Promise.all([
      getSiteSettingsAsync(),
      getFooterConfigAsync(),
      getNotificationSettingsAsync(),
    ]);

    return apiSuccess(
      {
        site: {
          brandName: siteSettings.brandName,
          tagline: siteSettings.tagline,
          phone: siteSettings.phone,
          phoneRaw: siteSettings.phoneRaw || siteSettings.phone.replace(/[^0-9+]/g, ""),
          whatsapp: siteSettings.whatsapp,
          whatsappRaw: siteSettings.whatsappRaw || siteSettings.whatsapp.replace(/[^0-9]/g, ""),
          email: siteSettings.email,
          supportEmail: siteSettings.supportEmail,
          emergencyPhone: siteSettings.emergencyPhone,
          roadsideAssistancePhone: siteSettings.roadsideAssistancePhone,
          businessHours: siteSettings.businessHours,
          addresses: siteSettings.addresses,
        },
        footer: footerConfig,
        announcementBar: {
          enabled: Boolean(notificationSettings.announcementBar?.enabled),
          badgeText: notificationSettings.announcementBar?.badgeText || "",
          text: notificationSettings.announcementBar?.text || "",
          linkText: notificationSettings.announcementBar?.linkText || "",
          linkUrl: notificationSettings.announcementBar?.linkUrl || "/cars",
        },
      },
      "Site settings retrieved successfully."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to load site settings", 500);
  }
}
