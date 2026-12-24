import React from "react";
import PageHeader from "@/components/PageHeader";
import FaqSection from "@/components/FaqSection";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import { buildPageMetadata, getPageMeta } from "@/server/seo";
import { prisma } from "@/server/db/client";
import { getHomepageConfigAsync } from "@/server/settings";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata() {
  return buildPageMetadata("/faq", {
    title: "Rental FAQs & Policies - PrimeRides Self Drive Delhi NCR",
    description:
      "Find answers to all frequently asked questions regarding documents, deposits, outstation permits, unlimited KMs, and roadside assistance.",
  });
}

export default async function FaqPage() {
  const [rawFaqs, homepage, seoMeta] = await Promise.all([
    prisma.fAQ
      .findMany({
        where: { deleted_at: null, is_active: true },
        orderBy: { sort_order: "asc" },
        select: { id: true, question: true, answer: true, category: true },
      })
      .catch((error) => {
        console.error("[FAQ Page] Failed to query live FAQs:", error);
        return [];
      }),
    getHomepageConfigAsync(),
    getPageMeta("/faq"),
  ]);

  return (
    <>
      <CustomHeadTags html={seoMeta?.custom_head_html} />
      <PageHeader
        title={seoMeta?.page_title?.trim() || "Frequently Asked Questions"}
        breadcrumb={seoMeta?.breadcrumb_label?.trim() || "FAQs & Rental Policies"}
      />
      <FaqSection
        showAll={true}
        items={rawFaqs}
        sectionConfig={homepage.sections?.faqSection}
      />
      <BottomSeoSection html={seoMeta?.bottom_seo_html} />
    </>
  );
}
