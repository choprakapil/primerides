import { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiCreated, apiUnauthorized } from "@/server/utils/api-response";

function slugifyCategory(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 100);
}

/**
 * GET /api/v1/admin/categories
 * Lists all non-deleted fleet categories with assigned active vehicle counts.
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (
      !hasAdminPermission(admin, [
        ADMIN_PERMISSIONS.FLEET_MANAGE,
        ADMIN_PERMISSIONS.BOOKINGS_VIEW,
      ])
    ) {
      return apiError("Forbidden: You lack permission to view fleet categories.", 403);
    }

    const categories = await prisma.carCategory.findMany({
      where: { deleted_at: null },
      include: {
        _count: {
          select: {
            cars: { where: { deleted_at: null } },
          },
        },
      },
      orderBy: [{ sort_order: "asc" }, { id: "asc" }],
    });

    return apiSuccess({ categories }, "Fleet categories retrieved successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to load fleet categories.", 500);
  }
}

/**
 * POST /api/v1/admin/categories
 * Creates a new fleet vehicle category with AuditLog entry and cache revalidation.
 */
export async function POST(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.FLEET_MANAGE)) {
      return apiError("Forbidden: You lack fleet.manage permission to create categories.", 403);
    }

    const body = await req.json().catch(() => ({}));
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const rawSlug = typeof body.slug === "string" ? body.slug.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : null;
    const sortOrder = Number.isFinite(Number(body.sort_order)) ? parseInt(String(body.sort_order), 10) : 0;
    const isActive = body.is_active !== undefined ? Boolean(body.is_active) : true;

    if (!name || name.length < 2) {
      return apiError("Category name must be at least 2 characters.", 400);
    }

    const slug = slugifyCategory(rawSlug || name);
    if (!slug) {
      return apiError("A valid URL slug could not be generated from this category name.", 400);
    }

    const existing = await prisma.carCategory.findUnique({ where: { slug } });
    if (existing) {
      return apiError(`A category with slug '${slug}' already exists.`, 409);
    }

    const created = await prisma.$transaction(async (tx) => {
      const cat = await tx.carCategory.create({
        data: {
          name: name.slice(0, 100),
          slug,
          description: description || null,
          sort_order: sortOrder,
          is_active: isActive,
        },
        include: {
          _count: {
            select: {
              cars: { where: { deleted_at: null } },
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "CATEGORY_CREATED",
          entity: "CarCategory",
          entity_id: cat.id,
          after_state: {
            name: cat.name,
            slug: cat.slug,
            sort_order: cat.sort_order,
            is_active: cat.is_active,
          },
        },
      });

      return cat;
    });

    revalidatePath("/");
    revalidatePath("/cars");
    revalidatePath("/admin/cars");

    return apiCreated(created, "Fleet category created successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to create category.", 500);
  }
}
