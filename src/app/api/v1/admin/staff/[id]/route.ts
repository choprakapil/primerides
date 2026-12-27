import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/server/db/client";
import {
  getCurrentAdmin,
  hasAdminPermission,
  ADMIN_PERMISSIONS,
} from "@/server/auth/rbac";
import { normalizeAllowedLocationIds } from "@/lib/adminRbac";
import { hashPassword } from "@/server/auth/passwords";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";

const ALLOWED_PERMISSION_SET = new Set<string>(Object.values(ADMIN_PERMISSIONS));

function parseStaffId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * PATCH /api/v1/admin/staff/[id]
 * Updates an admin staff account's name, role, scoped permissions, active status, or password.
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.ADMINS_MANAGE)) {
      return apiError("Forbidden: You lack admins.manage permission.", 403);
    }

    const { id: rawId } = await context.params;
    const targetId = parseStaffId(rawId);
    if (!targetId) {
      return apiError("Valid staff user ID is required.", 400);
    }

    const target = await prisma.adminUser.findFirst({
      where: { id: targetId, deleted_at: null },
    });
    if (!target) {
      return apiError("Staff user not found.", 404);
    }

    const body = await req.json().catch(() => ({}));
    const { name, role, permissions, allowedLocationIds, is_active, password } = body;

    if (target.role === "superadmin" && admin.role !== "superadmin") {
      return apiError("Forbidden: Only a Superadmin can modify another Superadmin account.", 403);
    }

    const targetLocations = normalizeAllowedLocationIds((target as any).allowed_location_ids, target.role);
    if (admin.role !== "superadmin" && admin.allowedLocationIds !== null) {
      if (
        !Array.isArray(targetLocations) ||
        targetLocations.length === 0 ||
        targetLocations.some((id) => !admin.allowedLocationIds!.includes(id))
      ) {
        return apiError("Forbidden: You cannot modify staff assigned to hubs outside your location scope.", 403);
      }
    }

    if (
      target.id === admin.id &&
      admin.role !== "superadmin" &&
      (permissions !== undefined || allowedLocationIds !== undefined)
    ) {
      return apiError("Forbidden: Staff managers cannot modify their own permissions or hub scope.", 403);
    }

    const updateData: Record<string, any> = {};

    if (name !== undefined) {
      const trimmedName = String(name).trim();
      if (!trimmedName) {
        return apiError("Full name cannot be empty.", 400);
      }
      updateData.name = trimmedName;
    }

    const nextRole = role !== undefined ? String(role).trim().toLowerCase() : target.role;

    if (role !== undefined) {
      const requestedRole = nextRole;
      if (requestedRole !== "staff" && requestedRole !== "superadmin") {
        return apiError("Role must be 'staff' or 'superadmin'.", 400);
      }
      if (requestedRole === "superadmin" && admin.role !== "superadmin") {
        return apiError("Forbidden: Only a Superadmin can assign the Superadmin role.", 403);
      }
      if (target.id === admin.id && target.role === "superadmin" && requestedRole !== "superadmin") {
        return apiError("You cannot demote your own Superadmin account.", 400);
      }
      updateData.role = requestedRole;
      if (requestedRole === "superadmin") {
        updateData.allowed_location_ids = Prisma.DbNull;
      }
    }

    if (allowedLocationIds !== undefined && nextRole !== "superadmin") {
      if (allowedLocationIds === null) {
        if (admin.allowedLocationIds !== null) {
          return apiError("Forbidden: Scoped admins cannot grant unrestricted all-hub access.", 403);
        }
        updateData.allowed_location_ids = Prisma.DbNull;
      } else if (Array.isArray(allowedLocationIds)) {
        const parsedIds = normalizeAllowedLocationIds(allowedLocationIds, "staff") || [];
        if (parsedIds.length === 0) {
          return apiError("Select at least one hub when restricting staff by location.", 400);
        }
        if (admin.allowedLocationIds !== null) {
          const outside = parsedIds.filter((id) => !admin.allowedLocationIds!.includes(id));
          if (outside.length > 0) {
            return apiError("Forbidden: You cannot assign hubs outside your own access scope.", 403);
          }
        }
        const existingLocs = await prisma.location.count({
          where: { id: { in: parsedIds }, deleted_at: null },
        });
        if (existingLocs !== parsedIds.length) {
          return apiError("One or more selected location IDs do not exist.", 400);
        }
        updateData.allowed_location_ids = parsedIds;
      } else {
        return apiError("allowedLocationIds must be an array of hub IDs or null.", 400);
      }
    }

    if (permissions !== undefined) {
      if (!Array.isArray(permissions)) {
        return apiError("Permissions must be an array of permission keys.", 400);
      }
      const validPermissions = Array.from(
        new Set(
          permissions
            .filter((p): p is string => typeof p === "string")
            .filter((p) => ALLOWED_PERMISSION_SET.has(p))
        )
      );
      if (validPermissions.length !== permissions.length) {
        return apiError("One or more invalid permission keys were provided.", 400);
      }
      updateData.permissions = validPermissions;
    }

    if (is_active !== undefined) {
      const nextActive = Boolean(is_active);
      if (target.id === admin.id && !nextActive) {
        return apiError("You cannot deactivate your own currently active admin session.", 400);
      }
      updateData.is_active = nextActive;
    }

    if (password !== undefined && String(password).length > 0) {
      const rawPassword = String(password);
      if (rawPassword.length < 8) {
        return apiError("Replacement password must be at least 8 characters.", 400);
      }
      updateData.password = await hashPassword(rawPassword);
    }

    if (Object.keys(updateData).length === 0) {
      return apiError("No valid fields provided for update.", 400);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.adminUser.update({
        where: { id: targetId },
        data: updateData,
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          role: true,
          permissions: true,
          allowed_location_ids: true,
          is_active: true,
          created_at: true,
        },
      });

      if (
        updateData.password ||
        updateData.is_active === false ||
        updateData.role !== undefined ||
        updateData.permissions !== undefined ||
        updateData.allowed_location_ids !== undefined
      ) {
        await tx.session.updateMany({
          where: { user_id: targetId, user_type: "admin", is_revoked: false },
          data: { is_revoked: true },
        });
      }

      const auditAfter = { ...updateData };
      if ("password" in auditAfter) {
        auditAfter.password = "[REDACTED_HASH]";
      }
      if (updateData.allowed_location_ids === Prisma.DbNull) {
        auditAfter.allowed_location_ids = null;
      }

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "STAFF_UPDATED",
          entity: "AdminUser",
          entity_id: targetId,
          before_state: {
            name: target.name,
            role: target.role,
            permissions: target.permissions,
            allowed_location_ids: target.allowed_location_ids,
            is_active: target.is_active,
          },
          after_state: auditAfter,
        },
      });

      return row;
    });

    return apiSuccess(
      {
        id: updated.id,
        name: updated.name,
        username: updated.username,
        email: updated.email,
        role: updated.role,
        permissions: Array.isArray(updated.permissions) ? (updated.permissions as string[]) : [],
        allowed_location_ids: normalizeAllowedLocationIds(updated.allowed_location_ids, updated.role),
        is_active: updated.is_active,
        created_at: updated.created_at.toISOString(),
      },
      `Staff account '${updated.username}' updated successfully.`
    );
  } catch (err: any) {
    console.error("Update staff error:", err);
    return apiError(err?.message || "Failed to update staff account.", 500);
  }
}

/**
 * DELETE /api/v1/admin/staff/[id]
 * Soft-deletes a staff admin account and disables login access.
 */
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.ADMINS_MANAGE)) {
      return apiError("Forbidden: You lack admins.manage permission.", 403);
    }

    const { id: rawId } = await context.params;
    const targetId = parseStaffId(rawId);
    if (!targetId) {
      return apiError("Valid staff user ID is required.", 400);
    }

    if (targetId === admin.id) {
      return apiError("You cannot delete your own administrator account.", 400);
    }

    const target = await prisma.adminUser.findFirst({
      where: { id: targetId, deleted_at: null },
    });
    if (!target) {
      return apiError("Staff user not found.", 404);
    }

    if (target.role === "superadmin" && admin.role !== "superadmin") {
      return apiError("Forbidden: Only a Superadmin can remove another Superadmin account.", 403);
    }

    const targetLocationsDel = normalizeAllowedLocationIds((target as any).allowed_location_ids, target.role);
    if (admin.role !== "superadmin" && admin.allowedLocationIds !== null) {
      if (
        !Array.isArray(targetLocationsDel) ||
        targetLocationsDel.length === 0 ||
        targetLocationsDel.some((id) => !admin.allowedLocationIds!.includes(id))
      ) {
        return apiError("Forbidden: You cannot delete staff assigned to hubs outside your location scope.", 403);
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.adminUser.update({
        where: { id: targetId },
        data: {
          is_active: false,
          deleted_at: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "STAFF_DELETED",
          entity: "AdminUser",
          entity_id: targetId,
          before_state: {
            username: target.username,
            email: target.email,
            role: target.role,
            is_active: target.is_active,
          },
          after_state: {
            is_active: false,
            deleted_at: new Date().toISOString(),
          },
        },
      });
    });

    return apiSuccess({ id: targetId }, `Staff account '${target.username}' removed.`);
  } catch (err: any) {
    console.error("Delete staff error:", err);
    return apiError(err?.message || "Failed to delete staff account.", 500);
  }
}
