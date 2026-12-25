import React from "react";
import { notFound } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import PolicyDocumentView from "@/components/PolicyDocumentView";
import { buildPageMetadata, getPageMeta } from "@/server/seo";
import { DEFAULT_POLICIES_CONFIG, getPoliciesConfigAsync } from "@/server/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const policies = await getPoliciesConfigAsync();
  const page = (policies.policyPages || []).find((p) => p.slug === "privacy");
  return buildPageMetadata("/privacy", {
    title: page?.title ? `${page.title} — PrimeRides Data Protection` : "Privacy Policy — PrimeRides Data Protection",
    description:
      page?.subtitle ||
      "PrimeRides privacy policy: how we collect, use, store, and protect your personal data including name, phone, ID documents, and payment information.",
  });
}

export default async function PrivacyPage() {
  const [policies, seoMeta] = await Promise.all([
    getPoliciesConfigAsync(),
    getPageMeta("/privacy"),
  ]);

  const allPages = policies.policyPages || DEFAULT_POLICIES_CONFIG.policyPages || [];
  const page = allPages.find((p) => p.slug === "privacy") || allPages[1] || allPages[0];
  if (!page || page.isActive === false) {
    notFound();
  }

  return (
    <>
      <CustomHeadTags html={seoMeta?.custom_head_html} />
      <PageHeader
        title={seoMeta?.page_title?.trim() || page.title || "Privacy Policy"}
        breadcrumb={seoMeta?.breadcrumb_label?.trim() || page.breadcrumb || page.title || "Privacy Policy"}
        containerClassName="pt-20 md:pt-28 pb-2"
      />
      <PolicyDocumentView page={page} allPages={allPages} />
      <BottomSeoSection html={seoMeta?.bottom_seo_html} />
    </>
  );
}
