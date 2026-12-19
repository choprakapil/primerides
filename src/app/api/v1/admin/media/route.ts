import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import {
  getCurrentAdmin,
  hasAdminPermission,
  ADMIN_PERMISSIONS,
} from "@/server/auth/rbac";
import {
  apiError,
  apiSuccess,
  apiUnauthorized,
} from "@/server/utils/api-response";
import {
  deleteUnusedMediaFiles,
  scanMediaLibrary,
} from "@/server/storage/media-library";

/**
 * GET /api/v1/admin/media
 * Lists all uploaded media files under public/uploads/ along with site-wide usage status
 * and duplicate detection.
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Unauthorized. Admin session required.");

    if (
      !hasAdminPermission(admin, [
        ADMIN_PERMISSIONS.CONTENT_MANAGE,
        ADMIN_PERMISSIONS.FLEET_MANAGE,
      ])
    ) {
      return apiError("Forbidden: You lack permission to browse media library.", 403);
    }

    const { searchParams } = new URL(req.url);
    const folder = searchParams.get("folder")?.trim() || undefined;

    const inventory = await scanMediaLibrary(folder);
    return apiSuccess(inventory);
  } catch (err: any) {
    console.error("[AdminMedia:GET] Failed:", err);
    return apiError(err.message || "Failed to load media library.", 500);
  }
}

/**
 * DELETE /api/v1/admin/media
 * Manually deletes one or more verified-unused uploaded files under public/uploads/.
 * Fails closed: any file still referenced in DB, CMS settings, or data files is blocked (409).
 */
export async function DELETE(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Unauthorized. Admin session required.");

    if (
      !hasAdminPermission(admin, [
        ADMIN_PERMISSIONS.CONTENT_MANAGE,
        ADMIN_PERMISSIONS.FLEET_MANAGE,
      ])
    ) {
      return apiError("Forbidden: You lack permission to delete media files.", 403);
    }

    const body = await req.json().catch(() => ({}));
    const mode = body.mode === "all_unused" ? "all_unused" : "selected";
    const urls = Array.isArray(body.urls) ? body.urls : undefined;

    if (mode === "selected" && (!urls || urls.length === 0)) {
      return apiError("Provide at least one media URL to delete, or mode='all_unused'.", 400);
    }

    const result = await deleteUnusedMediaFiles({ mode, urls });

    if (result.blocked.length > 0 && result.deleted.length === 0) {
      return apiError(
        `Cannot delete active file(s) currently used on the site (${result.blocked[0].usedBy.join(", ")}).`,
        409
      );
    }

    if (result.deleted.length > 0) {
      const ipAddress =
        req.headers.get("x-forwarded-for")?.split(",")[0].trim() || undefined;
      await prisma.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: mode === "all_unused" ? "MEDIA_UNUSED_CLEANUP" : "MEDIA_DELETED",
          entity: "MediaLibrary",
          entity_id: null,
          before_state: {
            deletedCount: result.deleted.length,
            files: result.deleted.map((d) => d.url),
          },
          after_state: {
            bytesReclaimed: result.bytesReclaimed,
            blockedCount: result.blocked.length,
          },
          ip_address: ipAddress,
        },
      });
    }

    return apiSuccess(
      result,
      result.deleted.length > 0
        ? `Removed ${result.deleted.length} unused file(s), reclaiming ${(result.bytesReclaimed / 1024).toFixed(1)} KB.`
        : "No unused files were removed."
    );
  } catch (err: any) {
    console.error("[AdminMedia:DELETE] Failed:", err);
    return apiError(err.message || "Failed to clean up unused media.", 500);
  }
}
