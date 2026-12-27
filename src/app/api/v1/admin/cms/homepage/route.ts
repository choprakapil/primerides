import { NextRequest } from "next/server";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { getHomepageConfigAsync, saveHomepageConfigAsync } from "@/server/settings";

/**
 * GET /api/v1/admin/cms/homepage
 * Fetch persisted homepage hero, hubs, trust highlights, offers, reviews, and SEO guide
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");
    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Forbidden: Missing cms/content permission.", 403);
    }

    const config = await getHomepageConfigAsync();
    return apiSuccess(config);
  } catch (err: any) {
    return apiError(err.message || "Failed to fetch homepage configuration", 500);
  }
}

/**
 * PUT /api/v1/admin/cms/homepage
 * Update persisted homepage configuration
 */
export async function PUT(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");
    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Forbidden: Missing cms/content permission.", 403);
    }

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Insufficient permission to modify homepage content.", 403);
    }

    const body = await req.json().catch(() => ({}));
    const updated = await saveHomepageConfigAsync(body);

    return apiSuccess(updated, "Homepage content and propositions saved successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to save homepage configuration", 500);
  }
}
