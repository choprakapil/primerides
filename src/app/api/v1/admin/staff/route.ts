import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS, ALL_PERMISSIONS } from "@/server/auth/rbac";
import { normalizeAllowedLocationIds } from "@/lib/adminRbac";
import { hashPassword } from "@/server/auth/passwords";
import { apiCreated, apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";

/**
 * GET /api/v1/admin/staff
 * Lists all staff accounts (Admins with admins.manage only)
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.ADMINS_MANAGE)) {
      return apiError("Forbidden: You lack admins.manage permission.", 403);
    }

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "20", 10)));
    const skip = (page - 1) * limit;

    const [rawStaffList] = await Promise.all([
      prisma.adminUser.findMany({
        where: { deleted_at: null },
        select: {
          id: true,
          username: true,
          email: true,
          name: true,
          role: true,
          permissions: true,
          allowed_location_ids: true,
          is_active: true,
          created_at: true,
          updated_at: true,
        },
        orderBy: { created_at: "desc" },
      }),
    ]);

    const staffListAll = rawStaffList.map((u) => ({
      ...u,
      allowed_location_ids: normalizeAllowedLocationIds(u.allowed_location_ids, u.role),
    }));

    const scopedStaffList =
      admin.role !== "superadmin" && Array.isArray(admin.allowedLocationIds)
        ? staffListAll.filter(
            (u) =>
              u.role !== "superadmin" &&
              Array.isArray(u.allowed_location_ids) &&
              u.allowed_location_ids.length > 0 &&
              u.allowed_location_ids.every((id) => admin.allowedLocationIds!.includes(id))
          )
        : staffListAll;

    const total = scopedStaffList.length;
    const pagedStaff = scopedStaffList.slice(skip, skip + limit);

    return apiSuccess({ staffList: pagedStaff, pagination: { total, page, limit, pages: Math.ceil(total / limit) } }, "Staff accounts retrieved successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to fetch staff accounts", 500);
  }
}

/**
 * POST /api/v1/admin/staff
 * Creates a new staff AdminUser with chosen permissions & writes AuditLog.
 */
export async function POST(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.ADMINS_MANAGE)) {
      return apiError("Forbidden: You lack admins.manage permission.", 403);
    }

    const body = await req.json().catch(() => ({}));
    const { name, email, username, password, permissions, allowedLocationIds, role = "staff" } = body;

    if (!name?.trim() || !email?.trim() || !username?.trim() || !password) {
      return apiError("Name, email, username, and temporary password are required.", 400);
    }

    if (typeof password !== "string" || password.length < 8) {
      return apiError("Temporary password must be at least 8 characters long.", 400);
    }

    const cleanUsername = username.trim().toLowerCase();
    const cleanEmail = email.trim().toLowerCase();

    // Check duplicate
    const existing = await prisma.adminUser.findFirst({
      where: {
        OR: [{ username: cleanUsername }, { email: cleanEmail }],
        deleted_at: null,
      },
    });

    if (existing) {
      return apiError(
        existing.username === cleanUsername
          ? "An administrator with this username already exists."
          : "An administrator with this email already exists.",
        409
      );
    }

    const resolvedRole = role === "superadmin" && admin.role === "superadmin" ? "superadmin" : "staff";
    let resolvedLocations: number[] | null = null;
    if (resolvedRole !== "superadmin") {
      if (Array.isArray(allowedLocationIds)) {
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
        resolvedLocations = parsedIds;
      } else if (allowedLocationIds === null && admin.allowedLocationIds !== null) {
        return apiError("Forbidden: Scoped admins cannot create unrestricted all-hub accounts.", 403);
      } else if (admin.allowedLocationIds !== null) {
        resolvedLocations = [...admin.allowedLocationIds];
      }
    }

    // Hash with Argon2id
    const hashedPassword = await hashPassword(password);
    const allowedPermissionSet = new Set<string>(ALL_PERMISSIONS.map((p) => p.key));
    const validPermissions = Array.isArray(permissions)
      ? Array.from(new Set(permissions.filter((p): p is string => typeof p === "string" && allowedPermissionSet.has(p))))
      : [];

    const newStaff = await prisma.$transaction(async (tx) => {
      const created = await tx.adminUser.create({
        data: {
          name: name.trim(),
          email: cleanEmail,
          username: cleanUsername,
          password: hashedPassword,
          role: resolvedRole,
          permissions: validPermissions,
          allowed_location_ids: resolvedLocations === null ? Prisma.DbNull : resolvedLocations,
          is_active: true,
        },
        select: {
          id: true,
          name: true,
          email: true,
          username: true,
          role: true,
          permissions: true,
          allowed_location_ids: true,
          is_active: true,
          created_at: true,
        },
      });

      // Write AuditLog
      const ipAddress = req.headers.get("x-forwarded-for") || undefined;
      const userAgent = req.headers.get("user-agent") || undefined;

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "STAFF_ACCOUNT_CREATED",
          entity: "AdminUser",
          entity_id: created.id,
          after_state: {
            username: created.username,
            email: created.email,
            role: created.role,
            permissions: validPermissions,
            allowedLocationIds: resolvedLocations,
            createdByAdminId: admin.id,
          },
          ip_address: ipAddress,
          user_agent: userAgent,
        },
      });

      return {
        ...created,
        allowed_location_ids: normalizeAllowedLocationIds(created.allowed_location_ids, created.role),
      };
    });

    return apiCreated(newStaff, "Staff account created successfully with assigned RBAC permissions.");
  } catch (err: any) {
    console.error("Create staff error:", err);
    return apiError(err.message || "Failed to create staff account", 500);
  }
}
