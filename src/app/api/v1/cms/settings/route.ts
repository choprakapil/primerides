import { NextRequest } from "next/server";
import {
  getSiteSettingsAsync,
  getFooterConfigAsync,
  getNotificationSettingsAsync,
  getContactConfigAsync,
  getPoliciesConfigAsync,
  getFaqChatbotConfigAsync,
  getHomepageConfigAsync,
  getLocationsPageCmsConfigAsync,
} from "@/server/settings";
import { prisma } from "@/server/db/client";
import { apiError, apiSuccess } from "@/server/utils/api-response";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * GET /api/v1/cms/settings
 * Public endpoint providing branding, phone numbers, WhatsApp, addresses, footer, contact,
 * commercial terms, payment config, homepage wedding/hub WhatsApps, active promo codes & policies.
 */
export async function GET(req: NextRequest) {
  try {
    const reqUrl = new URL(req.url);
    const requestedPlatform = (
      reqUrl.searchParams.get("platform") ||
      req.headers.get("x-client-platform") ||
      ""
    )
      .trim()
      .toLowerCase();
    const now = new Date();

    const [
      siteSettings,
      footerConfig,
      notificationSettings,
      contactConfig,
      policiesConfig,
      faqChatbotConfig,
      homepageConfig,
      locationsCmsConfig,
      rawCoupons,
    ] = await Promise.all([
      getSiteSettingsAsync(),
      getFooterConfigAsync(),
      getNotificationSettingsAsync(),
      getContactConfigAsync(),
      getPoliciesConfigAsync(),
      getFaqChatbotConfigAsync(),
      getHomepageConfigAsync(),
      getLocationsPageCmsConfigAsync(),
      prisma.coupon
        .findMany({
          where: {
            is_active: true,
            deleted_at: null,
            show_in_slider: true,
            AND: [
              { OR: [{ valid_from: null }, { valid_from: { lte: now } }] },
              { OR: [{ valid_until: null }, { valid_until: { gte: now } }] },
            ],
          },
          orderBy: { id: "desc" },
          take: 25,
          select: {
            id: true,
            code: true,
            description: true,
            discount_type: true,
            discount_value: true,
            min_booking_amount: true,
            max_discount_amount: true,
            usage_limit: true,
            used_count: true,
            applicable_platforms: true,
          },
        })
        .catch(() => []),
    ]);

    const activeCoupons = rawCoupons
      .filter((c) => {
        if (c.usage_limit !== null && c.usage_limit !== undefined && c.used_count >= c.usage_limit) {
          return false;
        }
        if (requestedPlatform && ["web", "android", "ios"].includes(requestedPlatform)) {
          const allowed = (c.applicable_platforms || "web,android,ios")
            .split(",")
            .map((p) => p.trim().toLowerCase());
          if (!allowed.includes(requestedPlatform)) return false;
        }
        return true;
      })
      .slice(0, 10);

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
          socialLinks: siteSettings.socialLinks,
          gstRatePercentage: siteSettings.gstRatePercentage ?? 18,
          defaultChauffeurRatePerDay: siteSettings.defaultChauffeurRatePerDay ?? 1500,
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
        homepage: {
          weddingChauffeur: homepageConfig.sections?.weddingSection
            ? {
                enabled: homepageConfig.sections.weddingSection.enabled,
                eyebrow: homepageConfig.sections.weddingSection.eyebrow,
                title: `${homepageConfig.sections.weddingSection.title || ""} ${homepageConfig.sections.weddingSection.titleHighlight || ""}`.trim(),
                subtitle: homepageConfig.sections.weddingSection.subtitle,
                ctaText: homepageConfig.sections.weddingSection.secondaryCtaText || "Book on WhatsApp",
                whatsappNumber: homepageConfig.sections.weddingSection.whatsappNumber,
                whatsappMessage: homepageConfig.sections.weddingSection.whatsappMessage,
              }
            : null,
          destinations: {
            items: (homepageConfig.hubs || []).map((h) => ({
              city: h.city || h.tag || "",
              whatsappNumber: h.whatsappNumber || "",
              whatsappMessage: h.whatsappMessage || "",
            })),
          },
        },
        hubMetaBySlug: locationsCmsConfig.hubMetaBySlug || {},
        promotions: activeCoupons.map((c) => ({
          id: c.id,
          code: c.code,
          description: c.description || "",
          discountType: c.discount_type,
          discountValue: Number(c.discount_value || 0),
          minBookingAmount: Number(c.min_booking_amount || 0),
          maxDiscountAmount: c.max_discount_amount ? Number(c.max_discount_amount) : null,
          applicablePlatforms: c.applicable_platforms || "web,android,ios",
        })),
        announcementBar: {
          enabled: Boolean(notificationSettings.announcementBar?.enabled),
          badgeText: notificationSettings.announcementBar?.badgeText || "",
          text: notificationSettings.announcementBar?.text || "",
          linkText: notificationSettings.announcementBar?.linkText || "",
          linkUrl: notificationSettings.announcementBar?.linkUrl || "/cars",
        },
        mobileApp: notificationSettings.mobileApp || {
          androidStoreUrl: "",
          iosStoreUrl: "",
          minSupportedVersion: "1.0.0",
          latestVersion: "1.0.0",
          forceUpdate: false,
          maintenanceMode: false,
          maintenanceMessage: "",
        },
      },
      "Site settings retrieved successfully."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to load site settings", 500);
  }
}
