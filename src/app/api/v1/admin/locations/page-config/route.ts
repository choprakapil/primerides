import { NextRequest } from "next/server";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import {
  getLocationsPageCmsConfigAsync,
  saveLocationsPageCmsConfigAsync,
} from "@/server/settings";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";

/**
 * GET /api/v1/admin/locations/page-config
 * Returns full /locations frontend page configuration (strip, per-hub visuals, assistance Q&As).
 */
export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (
      !hasAdminPermission(admin, [
        ADMIN_PERMISSIONS.FLEET_MANAGE,
        ADMIN_PERMISSIONS.CONTENT_MANAGE,
        ADMIN_PERMISSIONS.BOOKINGS_VIEW,
      ])
    ) {
      return apiError("Forbidden: Insufficient permissions.", 403);
    }

    const config = await getLocationsPageCmsConfigAsync();
    return apiSuccess(config, "Locations page CMS retrieved successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to fetch locations page configuration", 500);
  }
}

/**
 * PUT /api/v1/admin/locations/page-config
 * Saves full /locations frontend page configuration to DB + JSON backup.
 */
export async function PUT(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (
      !hasAdminPermission(admin, [
        ADMIN_PERMISSIONS.FLEET_MANAGE,
        ADMIN_PERMISSIONS.CONTENT_MANAGE,
      ])
    ) {
      return apiError("Forbidden: You lack permission to manage locations page settings.", 403);
    }

    const body = await req.json().catch(() => ({}));
    const saved = await saveLocationsPageCmsConfigAsync(body);
    return apiSuccess(saved, "Locations page settings saved successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to save locations page configuration", 500);
  }
}
