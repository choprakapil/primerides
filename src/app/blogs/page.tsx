import React from "react";
import PageHeader from "@/components/PageHeader";
import BlogsCatalog from "@/components/blog/BlogsCatalog";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import { getBlogs } from "@/server/cms";
import { getSiteSettingsAsync } from "@/server/settings";
import { buildPageMetadata, getPageMeta } from "@/server/seo";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata() {
  return buildPageMetadata("/blogs", {
    title: "Road Trip Blogs & Travel Guides - PrimeRides Delhi NCR",
    description:
      "Read inspiring road trip itineraries, mountain expedition guides, vehicle comparisons, and Delhi NCR self-drive travel tips from PrimeRides.",
  });
}

export default async function BlogsPage() {
  const [blogs, seoMeta, siteSettings] = await Promise.all([
    getBlogs(100),
    getPageMeta("/blogs"),
    getSiteSettingsAsync(),
  ]);

  return (
    <>
      <CustomHeadTags html={seoMeta?.custom_head_html} />
      <PageHeader
        title={seoMeta?.page_title?.trim() || "Road Trip Journal & Travel Guides"}
        breadcrumb={seoMeta?.breadcrumb_label?.trim() || "Travel Guides"}
      />
      <BlogsCatalog
        initialBlogs={blogs}
        whatsappRaw={siteSettings.whatsappRaw || siteSettings.phoneRaw || "918800003301"}
      />
      <BottomSeoSection html={seoMeta?.bottom_seo_html} />
    </>
  );
}
