import { NextRequest } from "next/server";
import { getPublicCategories } from "@/server/fleet";
import { apiError, apiSuccess } from "@/server/utils/api-response";

/**
 * GET /api/v1/categories
 * Public endpoint returning active fleet vehicle categories ordered by sort_order.
 */
export async function GET(_req: NextRequest) {
  try {
    const categories = await getPublicCategories();
    return apiSuccess({ categories }, "Categories retrieved successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to fetch categories", 500);
  }
}
