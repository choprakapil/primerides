import { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized, apiNotFound } from "@/server/utils/api-response";

function slugifyCategory(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 100);
}

/**
 * PUT /api/v1/admin/categories/[id]
 * Updates an existing fleet category's name, slug, order, or visibility.
 */
export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.FLEET_MANAGE)) {
      return apiError("Forbidden: You lack fleet.manage permission to update categories.", 403);
    }

    const { id } = await context.params;
    const categoryId = parseInt(id, 10);
    if (isNaN(categoryId)) return apiError("Invalid category ID.", 400);

    const existing = await prisma.carCategory.findUnique({ where: { id: categoryId } });
    if (!existing || existing.deleted_at) {
      return apiNotFound("Fleet category not found.");
    }

    const body = await req.json().catch(() => ({}));
    const nextName =
      typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 100) : existing.name;
    const nextSlug =
      typeof body.slug === "string" && body.slug.trim()
        ? slugifyCategory(body.slug)
        : existing.slug;

    if (!nextSlug) {
      return apiError("Category slug cannot be empty.", 400);
    }

    if (nextSlug !== existing.slug) {
      const dup = await prisma.carCategory.findUnique({ where: { slug: nextSlug } });
      if (dup && dup.id !== categoryId) {
        return apiError(`A category with slug '${nextSlug}' already exists.`, 409);
      }
    }

    const nextDescription =
      body.description !== undefined
        ? typeof body.description === "string" && body.description.trim()
          ? body.description.trim()
          : null
        : existing.description;
    const nextSortOrder =
      body.sort_order !== undefined && Number.isFinite(Number(body.sort_order))
        ? parseInt(String(body.sort_order), 10)
        : existing.sort_order;
    const nextIsActive =
      body.is_active !== undefined ? Boolean(body.is_active) : existing.is_active;

    const updated = await prisma.$transaction(async (tx) => {
      const cat = await tx.carCategory.update({
        where: { id: categoryId },
        data: {
          name: nextName,
          slug: nextSlug,
          description: nextDescription,
          sort_order: nextSortOrder,
          is_active: nextIsActive,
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
          action: "CATEGORY_UPDATED",
          entity: "CarCategory",
          entity_id: categoryId,
          before_state: {
            name: existing.name,
            slug: existing.slug,
            sort_order: existing.sort_order,
            is_active: existing.is_active,
          },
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

    return apiSuccess(updated, "Fleet category updated successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to update category.", 500);
  }
}

/**
 * DELETE /api/v1/admin/categories/[id]
 * Soft-deletes a fleet category only if no active cars are assigned to it.
 */
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.FLEET_MANAGE)) {
      return apiError("Forbidden: You lack fleet.manage permission to delete categories.", 403);
    }

    const { id } = await context.params;
    const categoryId = parseInt(id, 10);
    if (isNaN(categoryId)) return apiError("Invalid category ID.", 400);

    const existing = await prisma.carCategory.findUnique({ where: { id: categoryId } });
    if (!existing || existing.deleted_at) {
      return apiNotFound("Fleet category not found.");
    }

    const assignedCarsCount = await prisma.car.count({
      where: { category_id: categoryId, deleted_at: null },
    });
    if (assignedCarsCount > 0) {
      return apiError(
        `Cannot delete '${existing.name}' while ${assignedCarsCount} vehicle(s) are assigned to it. Reassign those vehicles first or mark the category Hidden.`,
        409
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.carCategory.update({
        where: { id: categoryId },
        data: {
          is_active: false,
          deleted_at: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "CATEGORY_DELETED",
          entity: "CarCategory",
          entity_id: categoryId,
          before_state: {
            name: existing.name,
            slug: existing.slug,
            is_active: existing.is_active,
          },
          after_state: {
            is_active: false,
            deleted: true,
          },
        },
      });
    });

    revalidatePath("/");
    revalidatePath("/cars");
    revalidatePath("/admin/cars");

    return apiSuccess({ deletedId: categoryId }, "Fleet category deleted successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to delete category.", 500);
  }
}
