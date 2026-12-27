import { MetadataRoute } from "next";
import { prisma } from "@/server/db/client";
import { getPublicSiteUrl } from "@/lib/public-url";
import { getPoliciesConfigAsync, getPolicyPageHref } from "@/server/settings";

const BASE_URL = getPublicSiteUrl();
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  // Static Core Landing Routes
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${BASE_URL}/`, lastModified: now, changeFrequency: "weekly", priority: 1.0 },
    { url: `${BASE_URL}/cars`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/locations`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE_URL}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/blogs`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${BASE_URL}/faq`, lastModified: now, changeFrequency: "weekly", priority: 0.6 },
  ];

  // Dynamic Policy Pages (respect active flag and custom slugs)
  let policyRoutes: MetadataRoute.Sitemap = [];
  const seen = new Set<string>();
  try {
    const policies = await getPoliciesConfigAsync();
    for (const p of policies.policyPages || []) {
      if (p.isActive === false || !p.slug) continue;
      const href = getPolicyPageHref(p.slug);
      if (seen.has(href)) continue;
      seen.add(href);
      policyRoutes.push({
        url: `${BASE_URL}${href}`,
        lastModified: now,
        changeFrequency: "yearly",
        priority: 0.4,
      });
    }
  } catch (err) {
    console.error("[Sitemap Generator] Failed to query policy pages:", err);
  }
  for (const fallbackSlug of ["privacy-policy", "terms-and-conditions", "refund-cancellation-policy"]) {
    const href = `/${fallbackSlug}`;
    if (!seen.has(href)) {
      seen.add(href);
      policyRoutes.push({
        url: `${BASE_URL}${href}`,
        lastModified: now,
        changeFrequency: "yearly",
        priority: 0.4,
      });
    }
  }

  // Dynamic Car Fleet Routes
  let carRoutes: MetadataRoute.Sitemap = [];
  try {
    const cars = await prisma.car.findMany({
      where: { deleted_at: null, is_available: true },
      select: { slug: true, updated_at: true },
    });
    carRoutes = cars
      .filter((c) => c.slug)
      .map((c) => ({
        url: `${BASE_URL}/cars/${c.slug}`,
        lastModified: c.updated_at ?? now,
        changeFrequency: "weekly" as const,
        priority: 0.85,
      }));
  } catch (err) {
    console.error("[Sitemap Generator] Failed to query dynamic cars:", err);
  }

  // Dynamic Blog & Itinerary Routes
  let blogRoutes: MetadataRoute.Sitemap = [];
  try {
    const blogs = await prisma.blog.findMany({
      where: { deleted_at: null, is_published: true },
      select: { slug: true, updated_at: true },
    });
    blogRoutes = blogs
      .filter((b) => b.slug)
      .map((b) => ({
        url: `${BASE_URL}/blogs/${b.slug}`,
        lastModified: b.updated_at ?? now,
        changeFrequency: "monthly" as const,
        priority: 0.65,
      }));
  } catch (err) {
    console.error("[Sitemap Generator] Failed to query dynamic blogs:", err);
  }

  return [...staticRoutes, ...policyRoutes, ...carRoutes, ...blogRoutes];
}
