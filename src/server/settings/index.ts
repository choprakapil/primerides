import "server-only";
import fs from "fs";
import path from "path";
import { prisma } from "../db/client";
import {
  ExtendedSiteSettings,
  HeaderConfig,
  FooterConfig,
  NotificationSettings,
  HomepageConfig,
  AboutConfig,
  PoliciesConfig,
  PolicyPageItem,
  ContactConfig,
  LocationsPageCmsConfig,
  FaqChatbotConfig,
  DEFAULT_SITE_SETTINGS,
  DEFAULT_HEADER_CONFIG,
  DEFAULT_FOOTER_CONFIG,
  DEFAULT_NOTIFICATION_SETTINGS,
  DEFAULT_HOMEPAGE_CONFIG,
  DEFAULT_ABOUT_CONFIG,
  DEFAULT_POLICIES_CONFIG,
  DEFAULT_CONTACT_CONFIG,
  DEFAULT_LOCATIONS_PAGE_CMS_CONFIG,
  DEFAULT_FAQ_CHATBOT_CONFIG,
  normalizePolicySlug,
  policySectionsToHtml,
} from "@/types/siteSettings";

export * from "@/types/siteSettings";

const SETTINGS_FILE = path.join(process.cwd(), "src/data/persistedSiteSettings.json");
const NOTIFICATIONS_FILE = path.join(process.cwd(), "src/data/persistedNotifications.json");
const HEADER_FILE = path.join(process.cwd(), "src/data/persistedHeader.json");
const FOOTER_FILE = path.join(process.cwd(), "src/data/persistedFooter.json");
const HOMEPAGE_FILE = path.join(process.cwd(), "src/data/persistedHomepage.json");
const ABOUT_FILE = path.join(process.cwd(), "src/data/persistedAbout.json");
const POLICIES_FILE = path.join(process.cwd(), "src/data/persistedPolicies.json");
const CONTACT_FILE = path.join(process.cwd(), "src/data/persistedContact.json");
const LOCATIONS_CMS_FILE = path.join(process.cwd(), "src/data/persistedLocationsCms.json");
const CHATBOT_FILE = path.join(process.cwd(), "src/data/persistedFaqChatbot.json");

/**
 * Persists configuration snapshot to MySQL tbl_site_settings table for serverless safety.
 */
async function persistToDb(key: string, value: any): Promise<void> {
  try {
    await (prisma as any).siteSetting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
  } catch (err) {
    // Graceful fallback: database might be disconnected or initializing
  }
}

function readConfigFile<T>(filePath: string, defaultVal: T): T {
  try {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, "utf8");
      return { ...defaultVal, ...JSON.parse(content) };
    }
  } catch (err) {
    console.error(`Error reading config file ${filePath}:`, err);
  }
  return defaultVal;
}

async function readConfigDbOrFile<T>(key: string, filePath: string, defaultVal: T): Promise<T> {
  try {
    const record = await (prisma as any).siteSetting.findUnique({ where: { key } });
    if (record && record.value) return { ...defaultVal, ...(record.value as object) };
  } catch {}
  return readConfigFile(filePath, defaultVal);
}

function writeConfigFileAndDb<T extends object>(key: string, filePath: string, data: Partial<T>, current: T): T {
  const updated = { ...current, ...data };
  try {
    fs.writeFileSync(filePath, JSON.stringify(updated, null, 2), "utf8");
  } catch (err) {
    console.error(`Error saving config ${key}:`, err);
  }
  persistToDb(key, updated).catch(() => {});
  return updated;
}

async function writeConfigFileAndDbAsync<T extends object>(
  key: string,
  filePath: string,
  data: Partial<T>,
  current: T
): Promise<T> {
  const updated = { ...current, ...data };
  try {
    fs.writeFileSync(filePath, JSON.stringify(updated, null, 2), "utf8");
  } catch (err) {
    console.error(`Error saving config ${key}:`, err);
  }
  await persistToDb(key, updated);
  return updated;
}

export async function getSiteSettingsAsync(): Promise<ExtendedSiteSettings> {
  return readConfigDbOrFile<ExtendedSiteSettings>("site_settings", SETTINGS_FILE, DEFAULT_SITE_SETTINGS);
}

export function getSiteSettings(): ExtendedSiteSettings {
  return readConfigFile<ExtendedSiteSettings>(SETTINGS_FILE, DEFAULT_SITE_SETTINGS);
}

export function saveSiteSettings(data: Partial<ExtendedSiteSettings> & { siteName?: string }): ExtendedSiteSettings {
  const current = getSiteSettings();
  
  // Format raw phone numbers for tel: and wa.me links
  const phone = data.phone || current.phone;
  const phoneRaw = phone ? phone.replace(/[^0-9+]/g, "") : current.phoneRaw;
  const whatsapp = data.whatsapp || current.whatsapp || phone;
  const whatsappRaw = whatsapp ? whatsapp.replace(/[^0-9]/g, "") : current.whatsappRaw;
  const brandName = data.siteName || data.brandName || current.brandName;

  const updated: ExtendedSiteSettings = {
    ...current,
    ...data,
    brandName,
    phone,
    phoneRaw,
    whatsapp,
    whatsappRaw,
  };

  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(updated, null, 2), "utf8");

    // Synchronize Header Config with new phone number & concierge triggers
    try {
      const header = getHeaderConfig();
      if (header.buttons) {
        if (header.buttons.phoneButton) {
          header.buttons.phoneButton.phoneNumber = phoneRaw;
          if (/^\+?\d[\d\s-]{6,}$/.test((header.buttons.phoneButton.label || "").trim())) {
            header.buttons.phoneButton.label = phone;
          }
        }
        if (header.buttons.whatsappButton) {
          header.buttons.whatsappButton.number = whatsappRaw;
        }
      }
      fs.writeFileSync(HEADER_FILE, JSON.stringify(header, null, 2), "utf8");
    } catch (hErr) {
      console.error("Error syncing header with site settings:", hErr);
    }

    // Synchronize Footer Config
    try {
      const footer = getFooterConfig();
      footer.supportPhone = phone;
      if (data.email || data.supportEmail) {
        footer.supportEmail = data.email || data.supportEmail || footer.supportEmail;
      }
      fs.writeFileSync(FOOTER_FILE, JSON.stringify(footer, null, 2), "utf8");
    } catch (fErr) {
      console.error("Error syncing footer with site settings:", fErr);
    }

    // Synchronize Contact Concierge Config
    try {
      const contact = getContactConfig();
      const syncedContact: ContactConfig = {
        ...contact,
        phone,
        whatsapp,
        ...(data.email ? { email: data.email } : {}),
        ...(data.supportEmail ? { supportEmail: data.supportEmail } : {}),
      };
      fs.writeFileSync(CONTACT_FILE, JSON.stringify(syncedContact, null, 2), "utf8");
    } catch (cErr) {
      console.error("Error syncing contact config with site settings:", cErr);
    }

    // Synchronize Notification alerts (only fill empty values; preserve custom admin WhatsApp/alert phones)
    try {
      const notifs = getNotificationSettings();
      if (notifs.adminAlerts) {
        if ((data.email || data.supportEmail) && !notifs.adminAlerts.alertEmail) {
          notifs.adminAlerts.alertEmail = data.email || data.supportEmail || notifs.adminAlerts.alertEmail;
        }
        if (phoneRaw && !notifs.adminAlerts.alertPhone) {
          notifs.adminAlerts.alertPhone = phoneRaw;
        }
      }
      fs.writeFileSync(NOTIFICATIONS_FILE, JSON.stringify(notifs, null, 2), "utf8");
    } catch (nErr) {
      console.error("Error syncing notifications with site settings:", nErr);
    }
  } catch (err) {
    console.error("Error saving site settings:", err);
  }
  persistToDb("site_settings", updated).catch(() => {});
  return updated;
}

export async function saveSiteSettingsAsync(data: Partial<ExtendedSiteSettings> & { siteName?: string }): Promise<ExtendedSiteSettings> {
  const updated = saveSiteSettings(data);
  await persistToDb("site_settings", updated);
  try {
    const header = await getHeaderConfigAsync();
    if (header.buttons) {
      if (header.buttons.phoneButton) {
        header.buttons.phoneButton.label = updated.phone;
        header.buttons.phoneButton.phoneNumber = updated.phoneRaw;
      }
      if (header.buttons.whatsappButton) {
        header.buttons.whatsappButton.number = updated.whatsappRaw;
      }
    }
    await persistToDb("header", header);
  } catch (err) {
    console.error("Failed to sync header to DB:", err);
  }
  try {
    const footer = await getFooterConfigAsync();
    footer.supportPhone = updated.phone;
    if (updated.email || updated.supportEmail) {
      footer.supportEmail = updated.email || updated.supportEmail || footer.supportEmail;
    }
    await persistToDb("footer", footer);
  } catch (err) {
    console.error("Failed to sync footer to DB:", err);
  }
  try {
    const notifs = await getNotificationSettingsAsync();
    await persistToDb("notifications", notifs);
  } catch {}
  return updated;
}

// Header
export const getHeaderConfigAsync = (): Promise<HeaderConfig> =>
  readConfigDbOrFile<HeaderConfig>("header", HEADER_FILE, DEFAULT_HEADER_CONFIG);
export const getHeaderConfig = (): HeaderConfig =>
  readConfigFile<HeaderConfig>(HEADER_FILE, DEFAULT_HEADER_CONFIG);
export const saveHeaderConfig = (data: Partial<HeaderConfig>): HeaderConfig =>
  writeConfigFileAndDb<HeaderConfig>("header", HEADER_FILE, data, getHeaderConfig());
export const saveHeaderConfigAsync = async (data: Partial<HeaderConfig>): Promise<HeaderConfig> =>
  writeConfigFileAndDbAsync<HeaderConfig>("header", HEADER_FILE, data, await getHeaderConfigAsync());

// Footer
export const getFooterConfigAsync = (): Promise<FooterConfig> =>
  readConfigDbOrFile<FooterConfig>("footer", FOOTER_FILE, DEFAULT_FOOTER_CONFIG);
export const getFooterConfig = (): FooterConfig =>
  readConfigFile<FooterConfig>(FOOTER_FILE, DEFAULT_FOOTER_CONFIG);
export const saveFooterConfig = (data: Partial<FooterConfig>): FooterConfig => {
  const updated = writeConfigFileAndDb<FooterConfig>("footer", FOOTER_FILE, data, getFooterConfig());
  return updated;
};
export const saveFooterConfigAsync = async (data: Partial<FooterConfig>): Promise<FooterConfig> => {
  const updated = await writeConfigFileAndDbAsync<FooterConfig>(
    "footer",
    FOOTER_FILE,
    data,
    await getFooterConfigAsync()
  );
  if (data.supportPhone || data.supportEmail) {
    try {
      const site = await getSiteSettingsAsync();
      const phone = data.supportPhone || site.phone;
      const phoneRaw = phone ? phone.replace(/[^0-9+]/g, "") : site.phoneRaw;
      const email = data.supportEmail || site.email;
      await writeConfigFileAndDbAsync<ExtendedSiteSettings>(
        "site_settings",
        SETTINGS_FILE,
        { phone, phoneRaw, email, supportEmail: data.supportEmail || site.supportEmail },
        site
      );
    } catch {
      // ignore non-fatal sync error
    }
  }
  return updated;
};

function mergeNotificationSettings(raw: Partial<NotificationSettings> | null | undefined): NotificationSettings {
  const input = raw || {};
  return {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...input,
    announcementBar: {
      ...DEFAULT_NOTIFICATION_SETTINGS.announcementBar,
      ...(input.announcementBar || {}),
    },
    templates: {
      ...DEFAULT_NOTIFICATION_SETTINGS.templates,
      ...(input.templates || {}),
    },
    adminAlerts: {
      ...DEFAULT_NOTIFICATION_SETTINGS.adminAlerts,
      ...(input.adminAlerts || {}),
      events: {
        ...(DEFAULT_NOTIFICATION_SETTINGS.adminAlerts.events || ({} as any)),
        ...(input.adminAlerts?.events || {}),
      },
    },
    customerRouting: {
      ...DEFAULT_NOTIFICATION_SETTINGS.customerRouting!,
      ...(input.customerRouting || {}),
      events: {
        ...DEFAULT_NOTIFICATION_SETTINGS.customerRouting!.events,
        ...(input.customerRouting?.events || {}),
      },
    },
    veblikaTemplates: {
      ...DEFAULT_NOTIFICATION_SETTINGS.veblikaTemplates!,
      ...(input.veblikaTemplates || {}),
    },
    mobilePush: {
      ...DEFAULT_NOTIFICATION_SETTINGS.mobilePush!,
      ...(input.mobilePush || {}),
    },
    mobileApp: {
      ...DEFAULT_NOTIFICATION_SETTINGS.mobileApp!,
      ...(input.mobileApp || {}),
    },
  };
}

// Notifications
export const getNotificationSettingsAsync = async (): Promise<NotificationSettings> => {
  const loaded = await readConfigDbOrFile<NotificationSettings>(
    "notifications",
    NOTIFICATIONS_FILE,
    DEFAULT_NOTIFICATION_SETTINGS
  );
  return mergeNotificationSettings(loaded);
};
export const getNotificationSettings = (): NotificationSettings => {
  const loaded = readConfigFile<NotificationSettings>(NOTIFICATIONS_FILE, DEFAULT_NOTIFICATION_SETTINGS);
  return mergeNotificationSettings(loaded);
};
export const saveNotificationSettings = (data: Partial<NotificationSettings>): NotificationSettings => {
  const current = getNotificationSettings();
  const merged = mergeNotificationSettings({
    ...current,
    ...data,
    announcementBar: {
      ...current.announcementBar,
      ...(data.announcementBar || {}),
    },
    adminAlerts: {
      ...current.adminAlerts,
      ...(data.adminAlerts || {}),
      events: {
        ...(current.adminAlerts.events || ({} as any)),
        ...(data.adminAlerts?.events || {}),
      },
    },
    customerRouting: {
      ...(current.customerRouting || DEFAULT_NOTIFICATION_SETTINGS.customerRouting!),
      ...(data.customerRouting || {}),
      events: {
        ...(current.customerRouting?.events || DEFAULT_NOTIFICATION_SETTINGS.customerRouting!.events),
        ...(data.customerRouting?.events || {}),
      },
    },
    veblikaTemplates: {
      ...(current.veblikaTemplates || DEFAULT_NOTIFICATION_SETTINGS.veblikaTemplates!),
      ...(data.veblikaTemplates || {}),
    },
    mobilePush: {
      ...(current.mobilePush || DEFAULT_NOTIFICATION_SETTINGS.mobilePush!),
      ...(data.mobilePush || {}),
    },
    mobileApp: {
      ...(current.mobileApp || DEFAULT_NOTIFICATION_SETTINGS.mobileApp!),
      ...(data.mobileApp || {}),
    },
  });
  return writeConfigFileAndDb<NotificationSettings>("notifications", NOTIFICATIONS_FILE, merged, current);
};

export const saveNotificationSettingsAsync = async (
  data: Partial<NotificationSettings>
): Promise<NotificationSettings> => {
  const current = await getNotificationSettingsAsync();
  const merged = mergeNotificationSettings({
    ...current,
    ...data,
    announcementBar: {
      ...current.announcementBar,
      ...(data.announcementBar || {}),
    },
    adminAlerts: {
      ...current.adminAlerts,
      ...(data.adminAlerts || {}),
      events: {
        ...(current.adminAlerts.events || ({} as any)),
        ...(data.adminAlerts?.events || {}),
      },
    },
    customerRouting: {
      ...(current.customerRouting || DEFAULT_NOTIFICATION_SETTINGS.customerRouting!),
      ...(data.customerRouting || {}),
      events: {
        ...(current.customerRouting?.events || DEFAULT_NOTIFICATION_SETTINGS.customerRouting!.events),
        ...(data.customerRouting?.events || {}),
      },
    },
    veblikaTemplates: {
      ...(current.veblikaTemplates || DEFAULT_NOTIFICATION_SETTINGS.veblikaTemplates!),
      ...(data.veblikaTemplates || {}),
    },
    mobilePush: {
      ...(current.mobilePush || DEFAULT_NOTIFICATION_SETTINGS.mobilePush!),
      ...(data.mobilePush || {}),
    },
    mobileApp: {
      ...(current.mobileApp || DEFAULT_NOTIFICATION_SETTINGS.mobileApp!),
      ...(data.mobileApp || {}),
    },
  });
  return writeConfigFileAndDbAsync<NotificationSettings>("notifications", NOTIFICATIONS_FILE, merged, current);
};

function mergeHomepageConfig(raw: Partial<HomepageConfig> | null | undefined): HomepageConfig {
  const input = raw || {};
  return {
    ...DEFAULT_HOMEPAGE_CONFIG,
    ...input,
    heroData: {
      ...DEFAULT_HOMEPAGE_CONFIG.heroData,
      ...(input.heroData || {}),
      cityStops:
        input.heroData?.cityStops && Object.keys(input.heroData.cityStops).length > 0
          ? input.heroData.cityStops
          : DEFAULT_HOMEPAGE_CONFIG.heroData.cityStops,
      monthlyDurations:
        Array.isArray(input.heroData?.monthlyDurations) && input.heroData.monthlyDurations.length > 0
          ? input.heroData.monthlyDurations
          : DEFAULT_HOMEPAGE_CONFIG.heroData.monthlyDurations,
    },
    seoGuide: {
      ...DEFAULT_HOMEPAGE_CONFIG.seoGuide!,
      ...(input.seoGuide || {}),
    },
    sections: {
      locationsSection: {
        ...DEFAULT_HOMEPAGE_CONFIG.sections!.locationsSection!,
        ...(input.sections?.locationsSection || {}),
      },
      fleetSection: {
        ...DEFAULT_HOMEPAGE_CONFIG.sections!.fleetSection!,
        ...(input.sections?.fleetSection || {}),
      },
      offersSection: {
        ...DEFAULT_HOMEPAGE_CONFIG.sections!.offersSection!,
        ...(input.sections?.offersSection || {}),
      },
      weddingSection: {
        ...DEFAULT_HOMEPAGE_CONFIG.sections!.weddingSection!,
        ...(input.sections?.weddingSection || {}),
      },
      aboutSection: {
        ...DEFAULT_HOMEPAGE_CONFIG.sections!.aboutSection!,
        ...(input.sections?.aboutSection || {}),
      },
      testimonialsSection: {
        ...DEFAULT_HOMEPAGE_CONFIG.sections!.testimonialsSection!,
        ...(input.sections?.testimonialsSection || {}),
      },
      blogSection: {
        ...DEFAULT_HOMEPAGE_CONFIG.sections!.blogSection!,
        ...(input.sections?.blogSection || {}),
      },
      faqSection: {
        ...DEFAULT_HOMEPAGE_CONFIG.sections!.faqSection!,
        ...(input.sections?.faqSection || {}),
      },
      seoSection: {
        ...DEFAULT_HOMEPAGE_CONFIG.sections!.seoSection!,
        ...(input.sections?.seoSection || {}),
      },
    },
    pages: {
      locationsPage: {
        ...DEFAULT_HOMEPAGE_CONFIG.pages!.locationsPage!,
        ...(input.pages?.locationsPage || {}),
      },
    },
  };
}

// Homepage
export const getHomepageConfigAsync = async (): Promise<HomepageConfig> =>
  mergeHomepageConfig(
    await readConfigDbOrFile<HomepageConfig>("homepage", HOMEPAGE_FILE, DEFAULT_HOMEPAGE_CONFIG)
  );
export const getHomepageConfig = (): HomepageConfig =>
  mergeHomepageConfig(readConfigFile<HomepageConfig>(HOMEPAGE_FILE, DEFAULT_HOMEPAGE_CONFIG));
export const saveHomepageConfig = (data: Partial<HomepageConfig>): HomepageConfig => {
  const merged = mergeHomepageConfig({ ...getHomepageConfig(), ...data });
  return writeConfigFileAndDb<HomepageConfig>("homepage", HOMEPAGE_FILE, merged, getHomepageConfig());
};
export const saveHomepageConfigAsync = async (data: Partial<HomepageConfig>): Promise<HomepageConfig> => {
  const current = await getHomepageConfigAsync();
  const merged = mergeHomepageConfig({ ...current, ...data });
  return writeConfigFileAndDbAsync<HomepageConfig>("homepage", HOMEPAGE_FILE, merged, current);
};

// About
export const getAboutConfigAsync = async (): Promise<AboutConfig> => {
  const loaded = await readConfigDbOrFile<AboutConfig>("about", ABOUT_FILE, DEFAULT_ABOUT_CONFIG);
  return {
    ...DEFAULT_ABOUT_CONFIG,
    ...loaded,
    videoBanner: {
      ...DEFAULT_ABOUT_CONFIG.videoBanner!,
      ...(loaded.videoBanner || {}),
    },
  };
};
export const getAboutConfig = (): AboutConfig => {
  const loaded = readConfigFile<AboutConfig>(ABOUT_FILE, DEFAULT_ABOUT_CONFIG);
  return {
    ...DEFAULT_ABOUT_CONFIG,
    ...loaded,
    videoBanner: {
      ...DEFAULT_ABOUT_CONFIG.videoBanner!,
      ...(loaded.videoBanner || {}),
    },
  };
};
export const saveAboutConfig = (data: Partial<AboutConfig>): AboutConfig =>
  writeConfigFileAndDb<AboutConfig>("about", ABOUT_FILE, data, getAboutConfig());
export const saveAboutConfigAsync = async (data: Partial<AboutConfig>): Promise<AboutConfig> =>
  writeConfigFileAndDbAsync<AboutConfig>("about", ABOUT_FILE, data, await getAboutConfigAsync());

// Policies
function normalizePoliciesConfig(raw: Partial<PoliciesConfig> | null | undefined): PoliciesConfig {
  const input = raw || {};
  const fallbackPages = DEFAULT_POLICIES_CONFIG.policyPages || [];

  let policyPages: PolicyPageItem[];
  if (Array.isArray(input.policyPages) && input.policyPages.length > 0) {
    const seenSlugs = new Set<string>();
    policyPages = input.policyPages.map((p, idx) => {
      const baseSlug = normalizePolicySlug(p?.slug || p?.title || `policy-${idx + 1}`, `policy-${idx + 1}`);
      let uniqueSlug = baseSlug;
      let suffix = 2;
      while (seenSlugs.has(uniqueSlug)) {
        uniqueSlug = `${baseSlug}-${suffix++}`;
      }
      seenSlugs.add(uniqueSlug);
      return {
        id: String(p?.id || `policy-${uniqueSlug}`).trim(),
        title: String(p?.title || "Untitled Policy").trim(),
        slug: uniqueSlug,
        breadcrumb: String(p?.breadcrumb || p?.title || "Policy").trim(),
        subtitle: typeof p?.subtitle === "string" ? p.subtitle.trim() : "",
        htmlContent: String(p?.htmlContent || ""),
        isActive: p?.isActive !== false,
        updatedAt: typeof p?.updatedAt === "string" && p.updatedAt ? p.updatedAt : new Date().toISOString().slice(0, 10),
        sortOrder: Number.isFinite(Number(p?.sortOrder)) ? Number(p?.sortOrder) : idx + 1,
      };
    });
  } else {
    // Seamless migration from legacy sectioned policies config (preserves live DB terms/privacy content)
    const migratedTermsHtml =
      Array.isArray(input.termsSections) && input.termsSections.length > 0
        ? policySectionsToHtml(input.termsSections, Array.isArray(input.clauses) ? input.clauses : undefined)
        : fallbackPages[0]?.htmlContent || "";
    const migratedPrivacyHtml =
      Array.isArray(input.privacySections) && input.privacySections.length > 0
        ? policySectionsToHtml(input.privacySections, undefined, {
            title: input.privacyBannerTitle,
            body: input.privacyBannerBody,
          })
        : fallbackPages[1]?.htmlContent || "";

    policyPages = [
      {
        id: "policy-terms",
        title: input.termsPageTitle || fallbackPages[0]?.title || "Terms & Conditions",
        slug: "terms",
        breadcrumb: input.termsBreadcrumb || fallbackPages[0]?.breadcrumb || "Terms & Conditions",
        subtitle: fallbackPages[0]?.subtitle || "",
        htmlContent: migratedTermsHtml,
        isActive: true,
        sortOrder: 1,
        updatedAt: new Date().toISOString().slice(0, 10),
      },
      {
        id: "policy-privacy",
        title: input.privacyPageTitle || fallbackPages[1]?.title || "Privacy Policy",
        slug: "privacy",
        breadcrumb: input.privacyBreadcrumb || fallbackPages[1]?.breadcrumb || "Privacy Policy",
        subtitle: fallbackPages[1]?.subtitle || "",
        htmlContent: migratedPrivacyHtml,
        isActive: true,
        sortOrder: 2,
        updatedAt: new Date().toISOString().slice(0, 10),
      },
    ];
  }

  return {
    ...DEFAULT_POLICIES_CONFIG,
    ...input,
    policyPages,
    commercialTerms: {
      ...DEFAULT_POLICIES_CONFIG.commercialTerms!,
      ...(input.commercialTerms || {}),
    },
    bookingPayment: {
      ...DEFAULT_POLICIES_CONFIG.bookingPayment!,
      ...(input.bookingPayment || {}),
    },
  };
}

export const getPoliciesConfigAsync = async (): Promise<PoliciesConfig> =>
  normalizePoliciesConfig(
    await readConfigDbOrFile<PoliciesConfig>("policies", POLICIES_FILE, DEFAULT_POLICIES_CONFIG)
  );
export const getPoliciesConfig = (): PoliciesConfig =>
  normalizePoliciesConfig(readConfigFile<PoliciesConfig>(POLICIES_FILE, DEFAULT_POLICIES_CONFIG));
export const savePoliciesConfig = (data: Partial<PoliciesConfig>): PoliciesConfig => {
  const merged = normalizePoliciesConfig({ ...getPoliciesConfig(), ...data });
  return writeConfigFileAndDb<PoliciesConfig>("policies", POLICIES_FILE, merged, getPoliciesConfig());
};
export const savePoliciesConfigAsync = async (data: Partial<PoliciesConfig>): Promise<PoliciesConfig> => {
  const current = await getPoliciesConfigAsync();
  const merged = normalizePoliciesConfig({ ...current, ...data });
  return writeConfigFileAndDbAsync<PoliciesConfig>("policies", POLICIES_FILE, merged, current);
};

function normalizeContactConfig(raw: any): ContactConfig {
  const input = raw || {};
  let offices = Array.isArray(input.offices) ? input.offices : null;
  if (!offices) {
    offices = [];
    if (input.addressDelhi) {
      offices.push({ id: "office-delhi", title: "Delhi Hub", address: String(input.addressDelhi), icon: "PlaneLanding" });
    }
    if (input.addressGurgaon) {
      offices.push({ id: "office-gurugram", title: "Gurugram Hub", address: String(input.addressGurgaon), icon: "Building2" });
    }
    if (input.addressLucknow) {
      offices.push({ id: "office-lucknow", title: "Lucknow Hub", address: String(input.addressLucknow), icon: "MapPin" });
    }
    if (offices.length === 0) {
      offices = DEFAULT_CONTACT_CONFIG.offices;
    }
  }
  offices = offices.map((o: any, idx: number) => ({
    id: String(o?.id || `office-${idx + 1}`),
    title: String(o?.title || ""),
    address: String(o?.address || ""),
    phones: Array.isArray(o?.phones)
      ? o.phones.map((p: any) => String(p).trim()).filter(Boolean)
      : [],
    icon: o?.icon || "MapPin",
  }));

  return {
    eyebrowIcon: input.eyebrowIcon ?? DEFAULT_CONTACT_CONFIG.eyebrowIcon,
    eyebrow: input.eyebrow ?? DEFAULT_CONTACT_CONFIG.eyebrow,
    title: input.title ?? DEFAULT_CONTACT_CONFIG.title,
    subtitle: input.subtitle ?? DEFAULT_CONTACT_CONFIG.subtitle,
    hubsHeading: input.hubsHeading ?? DEFAULT_CONTACT_CONFIG.hubsHeading,
    hubsCardIcon: input.hubsCardIcon ?? DEFAULT_CONTACT_CONFIG.hubsCardIcon,
    formTitle: input.formTitle ?? DEFAULT_CONTACT_CONFIG.formTitle,
    formSubtitle: input.formSubtitle ?? DEFAULT_CONTACT_CONFIG.formSubtitle,
    submitButtonText: input.submitButtonText ?? DEFAULT_CONTACT_CONFIG.submitButtonText,
    submitIcon: input.submitIcon ?? DEFAULT_CONTACT_CONFIG.submitIcon,
    formFooterNote: input.formFooterNote ?? DEFAULT_CONTACT_CONFIG.formFooterNote,
    phone: input.phone ?? DEFAULT_CONTACT_CONFIG.phone,
    phoneIcon: input.phoneIcon ?? DEFAULT_CONTACT_CONFIG.phoneIcon,
    whatsapp: input.whatsapp ?? DEFAULT_CONTACT_CONFIG.whatsapp,
    whatsappIcon: input.whatsappIcon ?? DEFAULT_CONTACT_CONFIG.whatsappIcon,
    email: input.email ?? DEFAULT_CONTACT_CONFIG.email,
    emailIcon: input.emailIcon ?? DEFAULT_CONTACT_CONFIG.emailIcon,
    supportEmail: input.supportEmail ?? DEFAULT_CONTACT_CONFIG.supportEmail,
    offices,
  };
}

// Contact
export const getContactConfigAsync = async (): Promise<ContactConfig> =>
  normalizeContactConfig(
    await readConfigDbOrFile<ContactConfig>("contact", CONTACT_FILE, DEFAULT_CONTACT_CONFIG)
  );
export const getContactConfig = (): ContactConfig =>
  normalizeContactConfig(readConfigFile<ContactConfig>(CONTACT_FILE, DEFAULT_CONTACT_CONFIG));
export const saveContactConfig = (data: Partial<ContactConfig>): ContactConfig =>
  writeConfigFileAndDb<ContactConfig>(
    "contact",
    CONTACT_FILE,
    normalizeContactConfig({ ...getContactConfig(), ...data }),
    getContactConfig()
  );
export const saveContactConfigAsync = async (data: Partial<ContactConfig>): Promise<ContactConfig> => {
  const current = await getContactConfigAsync();
  const normalized = normalizeContactConfig({ ...current, ...data });
  return writeConfigFileAndDbAsync<ContactConfig>("contact", CONTACT_FILE, normalized, current);
};

// Locations Page Frontend CMS (/locations)
function normalizeLocationsPageCmsConfig(
  raw: Partial<LocationsPageCmsConfig> | null | undefined
): LocationsPageCmsConfig {
  const input = raw || {};
  return {
    ...DEFAULT_LOCATIONS_PAGE_CMS_CONFIG,
    ...input,
    hubMetaBySlug: {
      ...DEFAULT_LOCATIONS_PAGE_CMS_CONFIG.hubMetaBySlug,
      ...(input.hubMetaBySlug || {}),
    },
    assistanceSection: {
      ...DEFAULT_LOCATIONS_PAGE_CMS_CONFIG.assistanceSection,
      ...(input.assistanceSection || {}),
      bullets: Array.isArray(input.assistanceSection?.bullets)
        ? input.assistanceSection.bullets
        : DEFAULT_LOCATIONS_PAGE_CMS_CONFIG.assistanceSection.bullets,
      faqCards: Array.isArray(input.assistanceSection?.faqCards)
        ? input.assistanceSection.faqCards
        : DEFAULT_LOCATIONS_PAGE_CMS_CONFIG.assistanceSection.faqCards,
    },
  };
}

export const getLocationsPageCmsConfigAsync = async (): Promise<LocationsPageCmsConfig> =>
  normalizeLocationsPageCmsConfig(
    await readConfigDbOrFile<LocationsPageCmsConfig>(
      "locations_page_cms",
      LOCATIONS_CMS_FILE,
      DEFAULT_LOCATIONS_PAGE_CMS_CONFIG
    )
  );

export const saveLocationsPageCmsConfigAsync = async (
  data: Partial<LocationsPageCmsConfig>
): Promise<LocationsPageCmsConfig> => {
  const current = await getLocationsPageCmsConfigAsync();
  const merged = normalizeLocationsPageCmsConfig({
    ...current,
    ...data,
    hubMetaBySlug: data.hubMetaBySlug ?? current.hubMetaBySlug,
    assistanceSection: data.assistanceSection
      ? { ...current.assistanceSection, ...data.assistanceSection }
      : current.assistanceSection,
  });
  return writeConfigFileAndDbAsync<LocationsPageCmsConfig>(
    "locations_page_cms",
    LOCATIONS_CMS_FILE,
    merged,
    current
  );
};

// Public FAQ Assistant Chatbot Widget Config
export const getFaqChatbotConfigAsync = async (): Promise<FaqChatbotConfig> =>
  readConfigDbOrFile<FaqChatbotConfig>(
    "faq_chatbot_config",
    CHATBOT_FILE,
    DEFAULT_FAQ_CHATBOT_CONFIG
  );

export const saveFaqChatbotConfigAsync = async (
  data: Partial<FaqChatbotConfig>
): Promise<FaqChatbotConfig> => {
  const current = await getFaqChatbotConfigAsync();
  const cleaned: Partial<FaqChatbotConfig> = {
    ...(typeof data.enabled === "boolean" ? { enabled: data.enabled } : {}),
    ...(typeof data.launcherLabel === "string" ? { launcherLabel: data.launcherLabel.trim() || DEFAULT_FAQ_CHATBOT_CONFIG.launcherLabel } : {}),
    ...(typeof data.botName === "string" ? { botName: data.botName.trim() || DEFAULT_FAQ_CHATBOT_CONFIG.botName } : {}),
    ...(typeof data.subtitle === "string" ? { subtitle: data.subtitle.trim() } : {}),
    ...(typeof data.welcomeMessage === "string" ? { welcomeMessage: data.welcomeMessage.trim() || DEFAULT_FAQ_CHATBOT_CONFIG.welcomeMessage } : {}),
    ...(typeof data.whatsappCtaLabel === "string" ? { whatsappCtaLabel: data.whatsappCtaLabel.trim() || DEFAULT_FAQ_CHATBOT_CONFIG.whatsappCtaLabel } : {}),
    ...(typeof data.whatsappNumber === "string" ? { whatsappNumber: data.whatsappNumber.trim() } : {}),
    ...(typeof data.whatsappPrefillPrefix === "string" ? { whatsappPrefillPrefix: data.whatsappPrefillPrefix.trim() } : {}),
    ...(typeof data.askAnotherLabel === "string" ? { askAnotherLabel: data.askAnotherLabel.trim() || DEFAULT_FAQ_CHATBOT_CONFIG.askAnotherLabel } : {}),
  };
  return writeConfigFileAndDbAsync<FaqChatbotConfig>(
    "faq_chatbot_config",
    CHATBOT_FILE,
    cleaned,
    current
  );
};
