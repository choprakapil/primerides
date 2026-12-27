import { NextRequest } from "next/server";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { getPoliciesConfigAsync, savePoliciesConfigAsync } from "@/server/settings";

/**
 * GET /api/v1/admin/cms/policies
 * Fetch rental policies, cancellation rules, deposit SLAs, and travel guidelines
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");
    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Forbidden: Missing cms/content permission.", 403);
    }

    const config = await getPoliciesConfigAsync();
    return apiSuccess(config);
  } catch (err: any) {
    return apiError(err.message || "Failed to fetch policies configuration", 500);
  }
}

/**
 * PUT /api/v1/admin/cms/policies
 * Update rental policies, cancellation rules, deposit SLAs, and travel guidelines
 */
export async function PUT(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");
    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Forbidden: Missing cms/content permission.", 403);
    }

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Insufficient permission to modify rental policies.", 403);
    }

    const body = await req.json().catch(() => ({}));
    const updated = await savePoliciesConfigAsync(body);

    return apiSuccess(updated, "Rental policies and compliance disclosures saved successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to save policies configuration", 500);
  }
}
