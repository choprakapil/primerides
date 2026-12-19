import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";

/**
 * PATCH /api/v1/admin/bookings/[id]/driver
 * Assign or unassign a chauffeur to a Chauffeur-Driven booking (bookings.manage required).
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.BOOKINGS_MANAGE)) {
      return apiError("Forbidden: You lack bookings.manage permission to assign drivers.", 403);
    }

    const { id } = await context.params;
    const bookingId = /^\d+$/.test(id.trim()) ? parseInt(id.trim(), 10) : NaN;
    if (!Number.isSafeInteger(bookingId) || bookingId <= 0) {
      return apiError("Invalid booking ID.", 400);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return apiError("Malformed payload.", 400);
    }

    const rawDriverId = (body as Record<string, unknown>).driverId;
    const notes =
      typeof (body as Record<string, unknown>).notes === "string"
        ? String((body as Record<string, unknown>).notes).trim()
        : undefined;

    let targetDriverId: number | null = null;
    if (rawDriverId !== null && rawDriverId !== undefined && rawDriverId !== "") {
      const parsed = typeof rawDriverId === "number" ? rawDriverId : parseInt(String(rawDriverId), 10);
      if (!Number.isSafeInteger(parsed) || parsed <= 0) {
        return apiError("Invalid driverId.", 400);
      }
      targetDriverId = parsed;
    }

    const txResult = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tbl_bookings WHERE id = ${bookingId} FOR UPDATE`;

      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { driver: true },
      });

      if (!booking || booking.deleted_at) {
        return { error: "Booking not found.", status: 404 as const };
      }

      if (booking.status === "cancelled" || booking.status === "completed") {
        return {
          error: `Cannot modify driver assignment for a booking in "${booking.status}" status.`,
          status: 400 as const,
        };
      }

      if (targetDriverId !== null) {
        if (!booking.with_chauffeur) {
          return {
            error: "Cannot assign a chauffeur to a Self-Drive booking.",
            status: 400 as const,
          };
        }

        const driver = await tx.driver.findUnique({ where: { id: targetDriverId } });
        if (!driver || driver.deleted_at || !driver.is_active) {
          return { error: "Selected driver is inactive or does not exist.", status: 404 as const };
        }

        if (!driver.is_available && booking.driver_id !== targetDriverId) {
          return {
            error: `Driver ${driver.name} is currently marked unavailable. Mark them available in Chauffeurs & Drivers before assigning.`,
            status: 409 as const,
          };
        }

        const conflictingBooking = await tx.booking.findFirst({
          where: {
            id: { not: bookingId },
            driver_id: targetDriverId,
            deleted_at: null,
            status: { in: ["confirmed", "active"] },
            AND: [
              { start_date: { lt: booking.end_date } },
              { end_date: { gt: booking.start_date } },
            ],
          },
          select: { booking_code: true, start_date: true, end_date: true },
        });

        if (conflictingBooking) {
          return {
            error: `Driver ${driver.name} is already assigned to ${conflictingBooking.booking_code} for overlapping dates.`,
            status: 409 as const,
          };
        }
      }

      const updated = await tx.booking.update({
        where: { id: bookingId },
        data: {
          driver_id: targetDriverId,
        },
        include: {
          driver: {
            select: { id: true, name: true, phone: true, license_number: true },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: targetDriverId ? "BOOKING_DRIVER_ASSIGNED" : "BOOKING_DRIVER_UNASSIGNED",
          entity: "Booking",
          entity_id: bookingId,
          before_state: {
            driver_id: booking.driver_id,
            driver_name: booking.driver?.name || null,
          },
          after_state: {
            driver_id: updated.driver_id,
            driver_name: updated.driver?.name || null,
            notes: notes || null,
          },
        },
      });

      return { booking: updated };
    });

    if ("error" in txResult && txResult.error) {
      return apiError(txResult.error, txResult.status);
    }

    const assignedBooking = "booking" in txResult ? txResult.booking : null;
    if (!assignedBooking) {
      return apiError("Failed to update driver assignment.", 500);
    }

    return apiSuccess(
      {
        id: assignedBooking.id,
        driver_id: assignedBooking.driver_id,
        driver: assignedBooking.driver,
      },
      targetDriverId ? "Chauffeur assigned to booking." : "Chauffeur unassigned from booking."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to update booking driver assignment", 500);
  }
}
