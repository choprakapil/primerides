import React from "react";
import { notFound } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import PolicyDocumentView from "@/components/PolicyDocumentView";
import { buildPageMetadata, getPageMeta } from "@/server/seo";
import { getPoliciesConfigAsync, normalizePolicySlug } from "@/server/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const cleanSlug = normalizePolicySlug(slug, "policy");
  const policies = await getPoliciesConfigAsync();
  const page = (policies.policyPages || []).find(
    (p) => normalizePolicySlug(p.slug) === cleanSlug && p.isActive !== false
  );

  if (!page) {
    return buildPageMetadata(`/policy/${cleanSlug}`, {
      title: "Policy Not Found — PrimeRides",
      description: "The requested policy document could not be found.",
    });
  }

  return buildPageMetadata(`/policy/${cleanSlug}`, {
    title: `${page.title} — PrimeRides`,
    description: page.subtitle || `Read ${page.title} from PrimeRides Self Drive.`,
  });
}

export default async function DynamicPolicyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const cleanSlug = normalizePolicySlug(slug, "policy");
  const [policies, seoMeta] = await Promise.all([
    getPoliciesConfigAsync(),
    getPageMeta(`/policy/${cleanSlug}`),
  ]);

  const allPages = policies.policyPages || [];
  const page = allPages.find(
    (p) => normalizePolicySlug(p.slug) === cleanSlug && p.isActive !== false
  );

  if (!page) {
    notFound();
  }

  return (
    <>
      <CustomHeadTags html={seoMeta?.custom_head_html} />
      <PageHeader
        title={seoMeta?.page_title?.trim() || page.title}
        breadcrumb={seoMeta?.breadcrumb_label?.trim() || page.breadcrumb || page.title}
        containerClassName="pt-20 md:pt-28 pb-2"
      />
      <PolicyDocumentView page={page} allPages={allPages} />
      <BottomSeoSection html={seoMeta?.bottom_seo_html} />
    </>
  );
}
