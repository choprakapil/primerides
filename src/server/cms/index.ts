import { prisma } from "../db/client";

export interface TestimonialItemDTO {
  id: number | string;
  name: string;
  trip: string;
  car: string;
  img: string;
  text: string;
  rating: number;
  isVerified: boolean;
  date?: string;
}

export interface FaqItemDTO {
  id: number | string;
  category: string;
  question: string;
  answer: string;
  sort_order?: number;
}

export interface BlogItemDTO {
  id: number | string;
  slug: string;
  title: string;
  categoryName: string;
  summary: string;
  content: string;
  featuredImage: string;
  authorName: string;
  readTime: string;
  publishedAt: string;
}

/**
 * Fetch all active FAQs from database (no static dummy fallback).
 */
export async function getFaqs(limit = 100, skip = 0): Promise<FaqItemDTO[]> {
  try {
    const dbFaqs = await prisma.fAQ.findMany({
      where: {
        is_active: true,
        deleted_at: null,
      },
      orderBy: {
        sort_order: "asc",
      },
      take: limit,
      skip,
    });

    return dbFaqs.map((f) => ({
      id: f.id,
      category: f.category,
      question: f.question,
      answer: f.answer,
      sort_order: f.sort_order,
    }));
  } catch (error) {
    console.error("Failed to fetch FAQs from DB:", error);
    return [];
  }
}

/**
 * Fetch published blogs from database (no static dummy fallback).
 */
export async function getBlogs(limit = 50, skip = 0): Promise<BlogItemDTO[]> {
  try {
    const dbBlogs = await prisma.blog.findMany({
      where: {
        is_published: true,
        deleted_at: null,
      },
      include: {
        category: true,
      },
      orderBy: {
        published_at: "desc",
      },
      take: limit,
      skip,
    });

    return dbBlogs.map((b) => ({
      id: b.id,
      slug: b.slug,
      title: b.title,
      categoryName: b.category?.name || "Travel Journal",
      summary: b.summary || "",
      content: b.content,
      featuredImage: b.featured_image || "/assets/img/blog/1.jpg",
      authorName: b.author_name,
      readTime: b.read_time || "5 min read",
      publishedAt: b.published_at ? b.published_at.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Recently",
    }));
  } catch (error) {
    console.error("Failed to fetch blogs from DB:", error);
    return [];
  }
}

/**
 * Fetch a single blog by slug from database (no static dummy fallback).
 */
export async function getBlogBySlug(slug: string): Promise<BlogItemDTO | null> {
  try {
    const blog = await prisma.blog.findFirst({
      where: {
        slug,
        is_published: true,
        deleted_at: null,
      },
      include: {
        category: true,
      },
    });

    if (!blog) return null;

    return {
      id: blog.id,
      slug: blog.slug,
      title: blog.title,
      categoryName: blog.category?.name || "Travel Journal",
      summary: blog.summary || "",
      content: blog.content,
      featuredImage: blog.featured_image || "/assets/img/blog/1.jpg",
      authorName: blog.author_name,
      readTime: blog.read_time || "5 min read",
      publishedAt: blog.published_at ? blog.published_at.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Recently",
    };
  } catch (error) {
    console.error(`Failed to fetch blog by slug ${slug}:`, error);
    return null;
  }
}

/**
 * Fetch testimonials from database (no static dummy fallback).
 */
export async function getTestimonials(limit = 20): Promise<TestimonialItemDTO[]> {
  try {
    const dbTestimonials = await prisma.testimonial.findMany({
      where: {
        is_featured: true,
        deleted_at: null,
      },
      orderBy: {
        created_at: "desc",
      },
      take: limit,
    });

    return dbTestimonials.map((t) => ({
      id: `test-${t.id}`,
      name: t.client_name,
      trip: t.role_title || "Verified Customer",
      car: t.role_title || "Verified Self-Drive",
      img: t.avatar_url || "/assets/img/team/1.jpg",
      text: t.comment,
      rating: t.rating || 5,
      isVerified: true,
    }));
  } catch (error) {
    console.error("Failed to fetch testimonials from DB:", error);
    return [];
  }
}

