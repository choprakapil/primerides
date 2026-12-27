import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, hasLocationAccess, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { recordForensicEvent } from "@/server/logging/forensic";
import { RENTAL_MODES } from "@/lib/pricing";

/**
 * PUT /api/v1/admin/cars/[id]
 * Update car details and rental plans (fleet.manage required)
 */
export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.FLEET_MANAGE)) {
      return apiError("Forbidden: You lack fleet.manage permission to edit vehicles.", 403);
    }

    const { id } = await context.params;
    const carId = parseInt(id, 10);
    if (isNaN(carId)) return apiError("Invalid car ID.", 400);

    const existingCar = await prisma.car.findUnique({
      where: { id: carId },
      include: { rental_plans: true },
    });
    if (!existingCar || existingCar.deleted_at) {
      return apiError("Vehicle not found.", 404);
    }
    if (!hasLocationAccess(admin, existingCar.location_id)) {
      return apiError("Forbidden: Vehicle belongs to a hub outside your assigned location scope.", 403);
    }

    const body = await req.json().catch(() => ({}));
    const {
      name,
      slug,
      brand,
      category_id,
      location_id,
      price_per_day,
      security_deposit,
      transmission,
      seats,
      doors,
      fuel_type,
      engine_hp,
      model_year,
      primary_image,
      badge,
      description,
      is_available,
      fleet_count,
      rental_mode,
      chauffeur_rate_per_day,
      rental_plans,
    } = body;

    let nextRentalMode: string | undefined;
    if (rental_mode !== undefined) {
      const normalized = String(rental_mode).trim().toLowerCase();
      if (!RENTAL_MODES.includes(normalized as any)) {
        return apiError(`Invalid rental_mode. Allowed: ${RENTAL_MODES.join(", ")}.`, 400);
      }
      nextRentalMode = normalized;
    }

    let nextChauffeurRate: number | null | undefined;
    if (chauffeur_rate_per_day !== undefined) {
      if (chauffeur_rate_per_day === null || chauffeur_rate_per_day === "") {
        nextChauffeurRate = null;
      } else {
        const rateNum = Number(chauffeur_rate_per_day);
        if (!Number.isFinite(rateNum) || rateNum < 0) {
          return apiError("chauffeur_rate_per_day must be a valid non-negative number.", 400);
        }
        nextChauffeurRate = rateNum;
      }
    }

    if (location_id !== undefined && !hasLocationAccess(admin, parseInt(String(location_id), 10))) {
      return apiError("Forbidden: Target location is outside your assigned location scope.", 403);
    }

    // Check slug uniqueness if changed
    if (slug && slug !== existingCar.slug) {
      const slugCheck = await prisma.car.findUnique({ where: { slug } });
      if (slugCheck) return apiError("A car with this slug already exists.", 409);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const car = await tx.car.update({
        where: { id: carId },
        data: {
          ...(name ? { name } : {}),
          ...(slug ? { slug } : {}),
          ...(brand ? { brand } : {}),
          ...(category_id ? { category_id: parseInt(category_id, 10) } : {}),
          ...(location_id ? { location_id: parseInt(location_id, 10) } : {}),
          ...(price_per_day ? { price_per_day: parseFloat(price_per_day) } : {}),
          ...(security_deposit ? { security_deposit: parseFloat(security_deposit) } : {}),
          ...(transmission ? { transmission } : {}),
          ...(seats ? { seats: parseInt(seats, 10) } : {}),
          ...(doors ? { doors: parseInt(doors, 10) } : {}),
          ...(fuel_type ? { fuel_type } : {}),
          ...(engine_hp ? { engine_hp: parseInt(engine_hp, 10) } : {}),
          ...(model_year !== undefined
            ? { model_year: typeof model_year === "string" ? model_year.trim().slice(0, 50) || null : null }
            : {}),
          ...(primary_image ? { primary_image } : {}),
          badge: badge !== undefined ? badge : existingCar.badge,
          description: description !== undefined ? description : existingCar.description,
          is_available: is_available !== undefined ? Boolean(is_available) : existingCar.is_available,
          ...(fleet_count !== undefined ? { fleet_count: parseInt(fleet_count, 10) || 1 } : {}),
          ...(nextRentalMode !== undefined ? { rental_mode: nextRentalMode } : {}),
          ...(nextChauffeurRate !== undefined ? { chauffeur_rate_per_day: nextChauffeurRate } : {}),
        },
      });

      // Update rental plans non-destructively so cars with historical bookings
      // or price snapshots never fail FK constraint checks (P2003).
      if (Array.isArray(rental_plans) && rental_plans.length > 0) {
        const existingPlans = await tx.rentalPlan.findMany({
          where: { car_id: carId },
          include: {
            _count: {
              select: { bookings: true, price_snapshots: true },
            },
          },
        });

        const matchedIds = new Set<number>();
        for (const p of rental_plans) {
          const parsedFreeKm = parseInt(p.free_km, 10);
          const parsedPlanType = p.plan_type || "km_package";
          const parsedPrice = parseFloat(p.price);
          const parsedDeposit = p.security_deposit ? parseFloat(p.security_deposit) : 5000;
          const parsedExtraKm =
            p.extra_km_rate !== undefined &&
            p.extra_km_rate !== null &&
            p.extra_km_rate !== "" &&
            Number.isFinite(Number(p.extra_km_rate))
              ? Math.max(0, Number(p.extra_km_rate))
              : 7;
          const parsedDuration = p.duration_days ? parseInt(p.duration_days, 10) : 1;

          const existingMatch =
            existingPlans.find((ep) => p.id && ep.id === Number(p.id)) ||
            existingPlans.find(
              (ep) =>
                !matchedIds.has(ep.id) &&
                ep.plan_type === parsedPlanType &&
                ep.free_km === parsedFreeKm
            );

          if (existingMatch) {
            matchedIds.add(existingMatch.id);
            await tx.rentalPlan.update({
              where: { id: existingMatch.id },
              data: {
                name: p.name,
                plan_type: parsedPlanType,
                free_km: parsedFreeKm,
                price: parsedPrice,
                security_deposit: parsedDeposit,
                extra_km_rate: parsedExtraKm,
                duration_days: parsedDuration,
                is_active: true,
              },
            });
          } else {
            await tx.rentalPlan.create({
              data: {
                car_id: carId,
                name: p.name,
                plan_type: parsedPlanType,
                free_km: parsedFreeKm,
                price: parsedPrice,
                security_deposit: parsedDeposit,
                extra_km_rate: parsedExtraKm,
                duration_days: parsedDuration,
                is_active: true,
              },
            });
          }
        }

        // Safely remove unused unreferenced plans or deactivate referenced ones
        for (const ep of existingPlans) {
          if (matchedIds.has(ep.id)) continue;
          if (ep._count.bookings === 0 && ep._count.price_snapshots === 0) {
            await tx.rentalPlan.delete({ where: { id: ep.id } });
          } else {
            await tx.rentalPlan.update({
              where: { id: ep.id },
              data: { is_active: false },
            });
          }
        }
      }

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "CAR_UPDATED",
          entity: "Car",
          entity_id: carId,
          before_state: {
            name: existingCar.name,
            is_available: existingCar.is_available,
            rental_mode: (existingCar as any).rental_mode,
            chauffeur_rate_per_day: (existingCar as any).chauffeur_rate_per_day,
          },
          after_state: {
            name: car.name,
            is_available: car.is_available,
            rental_mode: (car as any).rental_mode,
            chauffeur_rate_per_day: (car as any).chauffeur_rate_per_day,
          },
        },
      });

      return car;
    });

    return apiSuccess(updated, "Vehicle updated successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to update vehicle", 500);
  }
}

/**
 * DELETE /api/v1/admin/cars/[id]
 * Soft delete a car
 */
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.FLEET_MANAGE)) {
      return apiError("Forbidden: You lack fleet.manage permission to delete vehicles.", 403);
    }

    const { id } = await context.params;
    const carId = parseInt(id, 10);
    if (isNaN(carId)) return apiError("Invalid car ID.", 400);

    const car = await prisma.car.findUnique({ where: { id: carId } });
    if (!car || car.deleted_at) {
      return apiError("Vehicle not found.", 404);
    }
    if (!hasLocationAccess(admin, car.location_id)) {
      return apiError("Forbidden: Vehicle belongs to a hub outside your assigned location scope.", 403);
    }

    // Guard against deleting a car that has active or upcoming reservations
    const now = new Date();
    const blockingBookings = await prisma.booking.findMany({
      where: {
        car_id: carId,
        OR: [
          { status: "active" },
          {
            status: { in: ["confirmed", "pending"] },
            end_date: { gte: now },
          },
        ],
      },
      select: {
        id: true,
        booking_code: true,
        status: true,
        start_date: true,
        end_date: true,
      },
    });

    if (blockingBookings.length > 0) {
      const codes = blockingBookings.map((b) => b.booking_code).slice(0, 3).join(", ");
      const moreCount = blockingBookings.length > 3 ? ` and ${blockingBookings.length - 3} more` : "";
      return apiError(
        `Cannot delete vehicle '${car.name}': It has ${blockingBookings.length} active or upcoming reservation(s) (${codes}${moreCount}). Reassign or complete/cancel existing trips before decommissioning this vehicle.`,
        400
      );
    }

    await prisma.$transaction(async (tx) => {
      // Re-verify inside the transaction to prevent concurrent reservation creation
      const concurrentBooking = await tx.booking.findFirst({
        where: {
          car_id: carId,
          OR: [
            { status: "active" },
            {
              status: { in: ["confirmed", "pending"] },
              end_date: { gte: now },
            },
          ],
        },
        select: { booking_code: true },
      });

      if (concurrentBooking) {
        throw new Error(
          `Cannot delete vehicle '${car.name}': Active or upcoming reservation detected (${concurrentBooking.booking_code}). Reassign or complete/cancel existing trips first.`
        );
      }

      await tx.car.update({
        where: { id: carId },
        data: {
          deleted_at: new Date(),
          is_available: false,
        },
      });

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "CAR_DELETED",
          entity: "Car",
          entity_id: carId,
          before_state: { name: car.name, slug: car.slug },
        },
      });
    });

    recordForensicEvent({
      category: "DELETION",
      severity: "warn",
      action: "CAR_DELETED",
      actorType: "admin",
      actorId: admin.id,
      actorLabel: admin.username,
      entity: "Car",
      entityId: carId,
      summary: `Admin ${admin.username} soft-deleted vehicle '${car.name}' (#${carId})`,
    });

    return apiSuccess({ deletedId: carId }, "Vehicle deleted successfully.");
  } catch (err: any) {
    const isValidationError = err.message?.includes("Cannot delete vehicle");
    return apiError(err.message || "Failed to delete vehicle", isValidationError ? 400 : 500);
  }
}
