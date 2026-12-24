import { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { getAllPageMetas, upsertPageMeta, getPageMeta, deletePageMeta, normalizeRoutePath } from "@/server/seo";

/**
 * GET /api/v1/admin/seo
 * Retrieves all configured page metadata entries or a specific route via ?route=/path
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Forbidden: Insufficient permissions to view SEO settings.", 403);
    }

    const { searchParams } = new URL(req.url);
    const route = searchParams.get("route");

    if (route) {
      const meta = await getPageMeta(route);
      return apiSuccess(meta);
    }

    const metas = await getAllPageMetas();
    return apiSuccess(metas);
  } catch (error: any) {
    console.error("[API Admin SEO GET] Error:", error);
    return apiError("Internal server error fetching SEO configurations.", 500);
  }
}

/**
 * PUT /api/v1/admin/seo
 * Creates or updates metadata, page title, breadcrumb label, and custom head tags/scripts for a route
 */
export async function PUT(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Forbidden: Insufficient permissions to update SEO settings.", 403);
    }

    const body = await req.json().catch(() => null);
    if (!body || !body.route_path || !body.meta_title) {
      return apiError("Missing required fields: route_path and meta_title are mandatory.", 400);
    }

    const normalizedRoute = normalizeRoutePath(String(body.route_path));
    const updated = await upsertPageMeta({
      route_path: normalizedRoute,
      page_title: body.page_title ? String(body.page_title).trim() : null,
      breadcrumb_label: body.breadcrumb_label ? String(body.breadcrumb_label).trim() : null,
      meta_title: String(body.meta_title).trim(),
      meta_description: body.meta_description ? String(body.meta_description).trim() : null,
      meta_keywords: body.meta_keywords ? String(body.meta_keywords).trim() : null,
      og_title: body.og_title ? String(body.og_title).trim() : null,
      og_description: body.og_description ? String(body.og_description).trim() : null,
      og_image: body.og_image ? String(body.og_image).trim() : null,
      canonical_url: body.canonical_url ? String(body.canonical_url).trim() : null,
      robots: body.robots ? String(body.robots).trim() : "index, follow",
      custom_head_html: body.custom_head_html ? String(body.custom_head_html) : null,
      bottom_seo_html: body.bottom_seo_html ? String(body.bottom_seo_html) : null,
    });

    try {
      revalidatePath(normalizedRoute);
      revalidatePath("/", "layout");
    } catch {
      // Ignore revalidation errors outside Next request cache
    }

    return apiSuccess(updated, "SEO metadata saved and published successfully.");
  } catch (error: any) {
    console.error("[API Admin SEO PUT] Error:", error);
    return apiError(error.message || "Failed to update SEO settings.", 500);
  }
}

/**
 * DELETE /api/v1/admin/seo?route=/path
 * Removes custom SEO override for a route
 */
export async function DELETE(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Forbidden: Insufficient permissions to delete SEO settings.", 403);
    }

    const { searchParams } = new URL(req.url);
    const route = searchParams.get("route");
    if (!route) return apiError("route query parameter is required.", 400);

    const normalizedRoute = normalizeRoutePath(route);
    await deletePageMeta(normalizedRoute);

    try {
      revalidatePath(normalizedRoute);
      revalidatePath("/", "layout");
    } catch {
      // Ignore
    }

    return apiSuccess({ deleted: normalizedRoute }, "SEO entry removed.");
  } catch (error: any) {
    console.error("[API Admin SEO DELETE] Error:", error);
    return apiError(error.message || "Failed to delete SEO setting.", 500);
  }
}
