import { MetadataRoute } from "next";
import { prisma } from "@/server/db/client";
import { getPublicSiteUrl } from "@/lib/public-url";

const BASE_URL = getPublicSiteUrl();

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
    { url: `${BASE_URL}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
    { url: `${BASE_URL}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
  ];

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

  return [...staticRoutes, ...carRoutes, ...blogRoutes];
}
