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
  const page = (policies.policyPages || []).find((p) => p.slug === "terms");
  return buildPageMetadata("/terms", {
    title: page?.title ? `${page.title} — PrimeRides Luxury Self Drive` : "Terms & Conditions — PrimeRides Luxury Self Drive",
    description:
      page?.subtitle ||
      "Read PrimeRides rental terms and conditions including eligibility, KM packages, fuel policy, damage liability, cancellation, and interstate travel rules.",
  });
}

export default async function TermsPage() {
  const [policies, seoMeta] = await Promise.all([
    getPoliciesConfigAsync(),
    getPageMeta("/terms"),
  ]);

  const allPages = policies.policyPages || DEFAULT_POLICIES_CONFIG.policyPages || [];
  const page = allPages.find((p) => p.slug === "terms") || allPages[0];
  if (!page || page.isActive === false) {
    notFound();
  }

  return (
    <>
      <CustomHeadTags html={seoMeta?.custom_head_html} />
      <PageHeader
        title={seoMeta?.page_title?.trim() || page.title || "Terms & Conditions"}
        breadcrumb={seoMeta?.breadcrumb_label?.trim() || page.breadcrumb || page.title || "Terms & Conditions"}
        containerClassName="pt-20 md:pt-28 pb-2"
      />
      <PolicyDocumentView page={page} allPages={allPages} />
      <BottomSeoSection html={seoMeta?.bottom_seo_html} />
    </>
  );
}
