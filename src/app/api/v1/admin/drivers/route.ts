import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiCreated, apiUnauthorized } from "@/server/utils/api-response";

/**
 * GET /api/v1/admin/drivers
 * List active/archived chauffeur roster with live assigned booking counts.
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (
      !hasAdminPermission(admin, [
        ADMIN_PERMISSIONS.BOOKINGS_VIEW,
        ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
        ADMIN_PERMISSIONS.FLEET_MANAGE,
      ])
    ) {
      return apiError("Forbidden: You lack permission to view drivers.", 403);
    }

    const { searchParams } = new URL(req.url);
    const availableOnly = searchParams.get("availableOnly") === "true";
    const activeOnly = searchParams.get("activeOnly") === "true";
    const search = searchParams.get("search")?.trim() || "";

    const where: any = {
      deleted_at: null,
      ...(availableOnly ? { is_available: true } : {}),
      ...(activeOnly ? { is_active: true } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search } },
              { phone: { contains: search } },
              { license_number: { contains: search } },
              { email: { contains: search } },
            ],
          }
        : {}),
    };

    const drivers = await prisma.driver.findMany({
      where,
      include: {
        _count: {
          select: {
            bookings: {
              where: {
                deleted_at: null,
                status: { in: ["pending", "confirmed", "active"] },
              },
            },
          },
        },
      },
      orderBy: [{ is_active: "desc" }, { is_available: "desc" }, { name: "asc" }],
    });

    const formatted = drivers.map((d) => ({
      id: d.id,
      name: d.name,
      phone: d.phone,
      email: d.email,
      license_number: d.license_number,
      is_available: d.is_available,
      is_active: d.is_active,
      rating: Number(d.rating),
      active_bookings_count: d._count.bookings,
      created_at: d.created_at.toISOString(),
      updated_at: d.updated_at.toISOString(),
    }));

    return apiSuccess({
      drivers: formatted,
      stats: {
        total: formatted.length,
        active: formatted.filter((d) => d.is_active).length,
        available: formatted.filter((d) => d.is_active && d.is_available).length,
        assigned: formatted.reduce((sum, d) => sum + d.active_bookings_count, 0),
      },
    });
  } catch (err: any) {
    return apiError(err.message || "Failed to fetch drivers", 500);
  }
}

/**
 * POST /api/v1/admin/drivers
 * Register a new chauffeur/driver in tbl_drivers.
 */
export async function POST(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (
      !hasAdminPermission(admin, [
        ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
        ADMIN_PERMISSIONS.FLEET_MANAGE,
      ])
    ) {
      return apiError("Forbidden: You lack bookings.manage or fleet.manage permission to add drivers.", 403);
    }

    const body = await req.json().catch(() => ({}));
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const email = typeof body.email === "string" && body.email.trim() ? body.email.trim() : null;
    const licenseNumber = typeof body.license_number === "string" ? body.license_number.trim().toUpperCase() : "";
    const isAvailable = body.is_available !== undefined ? Boolean(body.is_available) : true;
    const isActive = body.is_active !== undefined ? Boolean(body.is_active) : true;

    if (!name || name.length < 2) {
      return apiError("Driver full name is required (min 2 characters).", 400);
    }
    if (!phone || phone.replace(/[^0-9]/g, "").length < 10) {
      return apiError("A valid phone number (at least 10 digits) is required.", 400);
    }
    if (!licenseNumber || licenseNumber.length < 5) {
      return apiError("A valid driving license number is required.", 400);
    }

    const existingPhone = await prisma.driver.findUnique({ where: { phone } });
    if (existingPhone && !existingPhone.deleted_at) {
      return apiError(`A driver with phone '${phone}' already exists.`, 409);
    }

    const created = await prisma.$transaction(async (tx) => {
      let driver;
      if (existingPhone && existingPhone.deleted_at) {
        driver = await tx.driver.update({
          where: { id: existingPhone.id },
          data: {
            name,
            email,
            license_number: licenseNumber,
            is_available: isAvailable,
            is_active: isActive,
            deleted_at: null,
          },
        });
      } else {
        driver = await tx.driver.create({
          data: {
            name,
            phone,
            email,
            license_number: licenseNumber,
            is_available: isAvailable,
            is_active: isActive,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "DRIVER_CREATED",
          entity: "Driver",
          entity_id: driver.id,
          after_state: {
            name: driver.name,
            phone: driver.phone,
            license_number: driver.license_number,
            is_available: driver.is_available,
            is_active: driver.is_active,
          },
        },
      });

      return driver;
    });

    return apiCreated(
      {
        id: created.id,
        name: created.name,
        phone: created.phone,
        email: created.email,
        license_number: created.license_number,
        is_available: created.is_available,
        is_active: created.is_active,
        rating: Number(created.rating),
        active_bookings_count: 0,
        created_at: created.created_at.toISOString(),
        updated_at: created.updated_at.toISOString(),
      },
      "Driver added successfully."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to add driver", 500);
  }
}
