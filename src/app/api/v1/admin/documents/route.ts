import { NextRequest } from "next/server";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { getAdminDocumentsWithSignedUrls } from "@/server/kyc";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";

/**
 * GET /api/v1/admin/documents?status=pending|verified|rejected|all
 * Lists identity documents for administrative review.
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, [ADMIN_PERMISSIONS.DOCUMENTS_MANAGE, ADMIN_PERMISSIONS.BOOKINGS_VIEW])) {
      return apiError("Forbidden: You lack documents.manage permission.", 403);
    }

    const url = new URL(req.url);
    const status = url.searchParams.get("status") || "all";
    const customerIdParam = url.searchParams.get("customerId");
    let customerId: number | undefined;
    if (customerIdParam) {
      const parsedId = Number.parseInt(customerIdParam, 10);
      if (Number.isNaN(parsedId) || parsedId <= 0) {
        return apiError("Invalid customerId filter.", 400);
      }
      customerId = parsedId;
    }

    const canManage = hasAdminPermission(admin, ADMIN_PERMISSIONS.DOCUMENTS_MANAGE);
    const documents = await getAdminDocumentsWithSignedUrls(
      status,
      customerId,
      50,
      0,
      admin.role === "superadmin" ? null : admin.allowedLocationIds
    );
    return apiSuccess({ documents, canManage }, "Admin documents retrieved successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to retrieve documents for admin review", 500);
  }
}
