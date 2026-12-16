import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";

/**
 * PUT /api/v1/admin/drivers/[id]
 * Update chauffeur details, availability toggle, or active status.
 */
export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (
      !hasAdminPermission(admin, [
        ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
        ADMIN_PERMISSIONS.FLEET_MANAGE,
      ])
    ) {
      return apiError("Forbidden: You lack bookings.manage or fleet.manage permission to update drivers.", 403);
    }

    const { id } = await context.params;
    const driverId = /^\d+$/.test(id.trim()) ? parseInt(id.trim(), 10) : NaN;
    if (!Number.isSafeInteger(driverId) || driverId <= 0) {
      return apiError("Invalid driver ID.", 400);
    }

    const existing = await prisma.driver.findUnique({ where: { id: driverId } });
    if (!existing || existing.deleted_at) {
      return apiError("Driver not found.", 404);
    }

    const body = await req.json().catch(() => ({}));
    const nextName = body.name !== undefined ? String(body.name).trim() : existing.name;
    const nextPhone = body.phone !== undefined ? String(body.phone).trim() : existing.phone;
    const nextEmail =
      body.email !== undefined
        ? body.email && String(body.email).trim()
          ? String(body.email).trim()
          : null
        : existing.email;
    const nextLicense =
      body.license_number !== undefined
        ? String(body.license_number).trim().toUpperCase()
        : existing.license_number;
    const nextAvailable =
      body.is_available !== undefined ? Boolean(body.is_available) : existing.is_available;
    const nextActive =
      body.is_active !== undefined ? Boolean(body.is_active) : existing.is_active;

    if (!nextName || nextName.length < 2) {
      return apiError("Driver full name must be at least 2 characters.", 400);
    }
    if (!nextPhone || nextPhone.replace(/[^0-9]/g, "").length < 10) {
      return apiError("A valid phone number (at least 10 digits) is required.", 400);
    }
    if (!nextLicense || nextLicense.length < 5) {
      return apiError("A valid driving license number is required.", 400);
    }

    if (nextPhone !== existing.phone) {
      const duplicate = await prisma.driver.findUnique({ where: { phone: nextPhone } });
      if (duplicate && duplicate.id !== driverId) {
        return apiError(`Phone number '${nextPhone}' is already registered to another driver.`, 409);
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const driver = await tx.driver.update({
        where: { id: driverId },
        data: {
          name: nextName,
          phone: nextPhone,
          email: nextEmail,
          license_number: nextLicense,
          is_available: nextAvailable,
          is_active: nextActive,
        },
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
      });

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "DRIVER_UPDATED",
          entity: "Driver",
          entity_id: driverId,
          before_state: {
            name: existing.name,
            phone: existing.phone,
            license_number: existing.license_number,
            is_available: existing.is_available,
            is_active: existing.is_active,
          },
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

    return apiSuccess(
      {
        id: updated.id,
        name: updated.name,
        phone: updated.phone,
        email: updated.email,
        license_number: updated.license_number,
        is_available: updated.is_available,
        is_active: updated.is_active,
        rating: Number(updated.rating),
        active_bookings_count: updated._count.bookings,
        created_at: updated.created_at.toISOString(),
        updated_at: updated.updated_at.toISOString(),
      },
      "Driver updated successfully."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to update driver", 500);
  }
}

/**
 * DELETE /api/v1/admin/drivers/[id]
 * Soft-delete a driver if they have no active/upcoming bookings.
 */
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (
      !hasAdminPermission(admin, [
        ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
        ADMIN_PERMISSIONS.FLEET_MANAGE,
      ])
    ) {
      return apiError("Forbidden: You lack bookings.manage or fleet.manage permission to remove drivers.", 403);
    }

    const { id } = await context.params;
    const driverId = /^\d+$/.test(id.trim()) ? parseInt(id.trim(), 10) : NaN;
    if (!Number.isSafeInteger(driverId) || driverId <= 0) {
      return apiError("Invalid driver ID.", 400);
    }

    const existing = await prisma.driver.findUnique({ where: { id: driverId } });
    if (!existing || existing.deleted_at) {
      return apiError("Driver not found.", 404);
    }

    const activeAssignments = await prisma.booking.count({
      where: {
        driver_id: driverId,
        deleted_at: null,
        status: { in: ["pending", "confirmed", "active"] },
      },
    });
    if (activeAssignments > 0) {
      return apiError(
        `Cannot remove driver: currently assigned to ${activeAssignments} active/upcoming booking(s). Unassign the driver first.`,
        409
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.driver.update({
        where: { id: driverId },
        data: {
          deleted_at: new Date(),
          is_active: false,
          is_available: false,
        },
      });

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "DRIVER_DELETED",
          entity: "Driver",
          entity_id: driverId,
          before_state: { name: existing.name, phone: existing.phone },
        },
      });
    });

    return apiSuccess({ id: driverId }, "Driver removed successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to remove driver", 500);
  }
}
