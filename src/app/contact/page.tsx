import React from "react";
import ContactPageClient from "@/components/contact/ContactPageClient";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import { buildPageMetadata, getPageMeta } from "@/server/seo";
import { getContactConfigAsync, getSiteSettingsAsync } from "@/server/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return buildPageMetadata("/contact", {
    title: "Contact PrimeRides — 24/7 Self-Drive Concierge in Delhi NCR & Lucknow",
    description:
      "Reach PrimeRides 24/7 booking concierge, WhatsApp support desk, office addresses, and curbside airport handover teams across Delhi NCR and Lucknow.",
  });
}

export default async function ContactPage() {
  const [contactCfg, siteSettings, seoMeta] = await Promise.all([
    getContactConfigAsync(),
    getSiteSettingsAsync(),
    getPageMeta("/contact"),
  ]);

  return (
    <>
      <CustomHeadTags html={seoMeta?.custom_head_html} />
      <ContactPageClient
        initialContact={contactCfg}
        initialSite={{
          phone: siteSettings.phone,
          phoneRaw: siteSettings.phoneRaw,
          whatsapp: siteSettings.whatsapp,
          whatsappRaw: siteSettings.whatsappRaw,
          email: siteSettings.email,
        }}
        pageTitle={seoMeta?.page_title?.trim() || "Contact PrimeRides"}
        breadcrumb={seoMeta?.breadcrumb_label?.trim() || "Contact Concierge"}
      />
      <BottomSeoSection html={seoMeta?.bottom_seo_html} />
    </>
  );
}
