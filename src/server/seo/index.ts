import type { Metadata } from "next";
import { prisma } from "@/server/db/client";

export interface PageMetaInput {
  route_path: string;
  page_title?: string | null;
  breadcrumb_label?: string | null;
  meta_title: string;
  meta_description?: string | null;
  meta_keywords?: string | null;
  og_title?: string | null;
  og_description?: string | null;
  og_image?: string | null;
  canonical_url?: string | null;
  robots?: string | null;
  custom_head_html?: string | null;
  bottom_seo_html?: string | null;
}

export function normalizeRoutePath(routePath: string): string {
  const trimmed = (routePath || "/").trim();
  if (!trimmed || trimmed === "/") return "/";
  const prefixed = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return prefixed.replace(/\/+$/, "") || "/";
}

export async function getPageMeta(routePath: string) {
  try {
    const normalized = normalizeRoutePath(routePath);
    return await prisma.pageMeta.findUnique({
      where: { route_path: normalized },
    });
  } catch (error) {
    console.error(`[SEO] Failed to fetch metadata for ${routePath}:`, error);
    return null;
  }
}

export async function getAllPageMetas(limit = 100, skip = 0) {
  try {
    return await prisma.pageMeta.findMany({
      orderBy: { route_path: "asc" },
      take: limit,
      skip,
    });
  } catch (error) {
    console.error("[SEO] Failed to fetch all page metadata:", error);
    return [];
  }
}

export async function upsertPageMeta(data: PageMetaInput) {
  const route_path = normalizeRoutePath(data.route_path);
  return await prisma.pageMeta.upsert({
    where: { route_path },
    update: {
      page_title: data.page_title ?? null,
      breadcrumb_label: data.breadcrumb_label ?? null,
      meta_title: data.meta_title,
      meta_description: data.meta_description ?? null,
      meta_keywords: data.meta_keywords ?? null,
      og_title: data.og_title ?? data.meta_title,
      og_description: data.og_description ?? data.meta_description ?? "",
      og_image: data.og_image ?? null,
      canonical_url: data.canonical_url ?? null,
      robots: data.robots ?? "index, follow",
      custom_head_html: data.custom_head_html ?? null,
      bottom_seo_html: data.bottom_seo_html ?? null,
    },
    create: {
      route_path,
      page_title: data.page_title ?? null,
      breadcrumb_label: data.breadcrumb_label ?? null,
      meta_title: data.meta_title,
      meta_description: data.meta_description ?? null,
      meta_keywords: data.meta_keywords ?? null,
      og_title: data.og_title ?? data.meta_title,
      og_description: data.og_description ?? data.meta_description ?? "",
      og_image: data.og_image ?? null,
      canonical_url: data.canonical_url ?? null,
      robots: data.robots ?? "index, follow",
      custom_head_html: data.custom_head_html ?? null,
      bottom_seo_html: data.bottom_seo_html ?? null,
    },
  });
}

export async function deletePageMeta(routePath: string) {
  const route_path = normalizeRoutePath(routePath);
  return await prisma.pageMeta.delete({
    where: { route_path },
  });
}

/**
 * Builds Next.js Metadata from DB PageMeta while falling back cleanly to supplied defaults.
 */
export async function buildPageMetadata(
  routePath: string,
  defaults: {
    title: string;
    description: string;
    keywords?: string;
    ogImage?: string;
  }
): Promise<Metadata> {
  const seo = await getPageMeta(routePath);
  const title = seo?.meta_title?.trim() || defaults.title;
  const description = seo?.meta_description?.trim() || defaults.description;
  const keywordsStr = seo?.meta_keywords?.trim() || defaults.keywords;
  const ogTitle = seo?.og_title?.trim() || title;
  const ogDescription = seo?.og_description?.trim() || description;
  const ogImage = seo?.og_image?.trim() || defaults.ogImage || "/assets/img/PRLogo.png";
  const canonicalUrl = seo?.canonical_url?.trim() || undefined;
  const robotsRaw = (seo?.robots || "index, follow").toLowerCase();

  return {
    title,
    description,
    keywords: keywordsStr
      ? keywordsStr
          .split(",")
          .map((k) => k.trim())
          .filter(Boolean)
      : undefined,
    alternates: canonicalUrl ? { canonical: canonicalUrl } : undefined,
    robots: {
      index: !robotsRaw.includes("noindex"),
      follow: !robotsRaw.includes("nofollow"),
    },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      images: ogImage ? [{ url: ogImage }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: ogDescription,
      images: ogImage ? [ogImage] : undefined,
    },
  };
}
