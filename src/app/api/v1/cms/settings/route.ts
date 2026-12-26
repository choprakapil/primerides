import { NextRequest } from "next/server";
import {
  getSiteSettingsAsync,
  getFooterConfigAsync,
  getNotificationSettingsAsync,
  getContactConfigAsync,
  getPoliciesConfigAsync,
  getFaqChatbotConfigAsync,
} from "@/server/settings";
import { apiError, apiSuccess } from "@/server/utils/api-response";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * GET /api/v1/cms/settings
 * Public endpoint providing branding, phone numbers, WhatsApp, addresses, footer, contact,
 * commercial terms PDF/points, and minimum advance payment configuration.
 */
export async function GET(req: NextRequest) {
  try {
    const [siteSettings, footerConfig, notificationSettings, contactConfig, policiesConfig, faqChatbotConfig] =
      await Promise.all([
        getSiteSettingsAsync(),
        getFooterConfigAsync(),
        getNotificationSettingsAsync(),
        getContactConfigAsync(),
        getPoliciesConfigAsync(),
        getFaqChatbotConfigAsync(),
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
        contact: contactConfig,
        commercialTerms: policiesConfig.commercialTerms,
        bookingPayment: policiesConfig.bookingPayment,
        policies: (policiesConfig.policyPages || [])
          .filter((p) => p.isActive !== false)
          .map((p) => ({
            id: p.id,
            slug: p.slug,
            title: p.title,
            description: p.subtitle || "",
            contentHtml: p.htmlContent || "",
          })),
        faqChatbot: faqChatbotConfig,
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
