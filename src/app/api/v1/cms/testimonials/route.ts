import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { apiError, apiSuccess } from "@/server/utils/api-response";

/**
 * GET /api/v1/cms/testimonials
 * Public endpoint for featured customer testimonials and reviews.
 * Returns strictly the live DB items without resurrecting static dummy reviews.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "20", 10)));
    const skip = (page - 1) * limit;

    const testimonials = await prisma.testimonial.findMany({
      where: {
        deleted_at: null,
        is_featured: true,
      },
      orderBy: { created_at: "desc" },
      take: limit,
      skip,
    });

    const total = await prisma.testimonial.count({ where: { deleted_at: null, is_featured: true } });

    return apiSuccess({ testimonials, pagination: { total, page, limit, pages: Math.ceil(total / limit) } }, "Testimonials retrieved successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to load testimonials", 500);
  }
}
