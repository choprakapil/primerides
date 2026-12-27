import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, hasLocationAccess, getLocationScopeWhere, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiCreated, apiUnauthorized } from "@/server/utils/api-response";
import { RENTAL_MODES } from "@/lib/pricing";

/**
 * GET /api/v1/admin/cars
 * List all cars for admin management
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (
      !hasAdminPermission(admin, [
        ADMIN_PERMISSIONS.FLEET_MANAGE,
        ADMIN_PERMISSIONS.BOOKINGS_VIEW,
        ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
      ])
    ) {
      return apiError("Forbidden: Missing fleet permission.", 403);
    }

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "20", 10)));
    const skip = (page - 1) * limit;

    const carWhere = { deleted_at: null, ...getLocationScopeWhere(admin) };

    const [cars, total] = await Promise.all([
      prisma.car.findMany({
        where: carWhere,
        include: {
          category: true,
          location: true,
          rental_plans: { where: { is_active: true }, orderBy: { free_km: "asc" } },
        },
        orderBy: { sort_order: "asc" },
        take: limit,
        skip,
      }),
      prisma.car.count({ where: carWhere }),
    ]);

    return apiSuccess({ cars, pagination: { total, page, limit, pages: Math.ceil(total / limit) } });
  } catch (err: any) {
    return apiError(err.message || "Failed to fetch cars", 500);
  }
}

/**
 * POST /api/v1/admin/cars
 * Create a new vehicle with rental plans (fleet.manage required)
 */
export async function POST(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.FLEET_MANAGE)) {
      return apiError("Forbidden: You lack fleet.manage permission to add vehicles.", 403);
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

    if (!name || !slug || !brand || !category_id || !location_id || !primary_image) {
      return apiError("Required fields: name, slug, brand, category_id, location_id, primary_image.", 400);
    }

    const parsedLocationId = parseInt(String(location_id), 10);
    if (!hasLocationAccess(admin, parsedLocationId)) {
      return apiError("Forbidden: You can only add vehicles to your assigned rental hubs.", 403);
    }

    const normalizedMode = rental_mode !== undefined ? String(rental_mode).trim().toLowerCase() : "both";
    if (!RENTAL_MODES.includes(normalizedMode as any)) {
      return apiError(`Invalid rental_mode. Allowed: ${RENTAL_MODES.join(", ")}.`, 400);
    }

    let parsedChauffeurRate: number | null = null;
    if (chauffeur_rate_per_day !== undefined && chauffeur_rate_per_day !== null && chauffeur_rate_per_day !== "") {
      const rateNum = Number(chauffeur_rate_per_day);
      if (!Number.isFinite(rateNum) || rateNum < 0) {
        return apiError("chauffeur_rate_per_day must be a valid non-negative number.", 400);
      }
      parsedChauffeurRate = rateNum;
    }

    // Check slug uniqueness
    const existing = await prisma.car.findUnique({ where: { slug } });
    if (existing) {
      return apiError(`A car with slug '${slug}' already exists. Please choose a unique slug.`, 409);
    }

    const result = await prisma.$transaction(async (tx) => {
      const basePrice = price_per_day ? parseFloat(price_per_day) : 2500;
      const deposit = security_deposit ? parseFloat(security_deposit) : 5000;

      const newCar = await tx.car.create({
        data: {
          name,
          slug,
          brand,
          category_id: parseInt(category_id, 10),
          location_id: parseInt(location_id, 10),
          price_per_day: basePrice,
          security_deposit: deposit,
          transmission: transmission || "Automatic",
          seats: seats ? parseInt(seats, 10) : 5,
          doors: doors ? parseInt(doors, 10) : 4,
          fuel_type: fuel_type || "Petrol",
          engine_hp: engine_hp ? parseInt(engine_hp, 10) : 1498,
          model_year: typeof model_year === "string" ? model_year.trim().slice(0, 50) || null : null,
          primary_image,
          badge: badge || null,
          description: description || null,
          is_available: is_available !== undefined ? Boolean(is_available) : true,
          fleet_count: fleet_count ? parseInt(fleet_count, 10) : 1,
          rental_mode: normalizedMode,
          chauffeur_rate_per_day: parsedChauffeurRate,
        },
      });

      // Create standard rental plans if provided or use defaults
      const plansToCreate = Array.isArray(rental_plans) && rental_plans.length > 0
        ? rental_plans
        : [
            { name: "300 km Package", plan_type: "km_package", free_km: 300, price: basePrice, security_deposit: deposit, extra_km_rate: 7, duration_days: 1 },
            { name: "450 km Package", plan_type: "km_package", free_km: 450, price: Math.round(basePrice * 1.2), security_deposit: deposit, extra_km_rate: 7, duration_days: 1 },
            { name: "600 km Package", plan_type: "km_package", free_km: 600, price: Math.round(basePrice * 1.5), security_deposit: deposit, extra_km_rate: 7, duration_days: 1 },
            { name: "Monthly (5,000 km)", plan_type: "monthly", free_km: 5000, price: Math.round(basePrice * 16), security_deposit: deposit, extra_km_rate: 7, duration_days: 30 },
          ];

      for (const p of plansToCreate) {
        await tx.rentalPlan.create({
          data: {
            car_id: newCar.id,
            name: p.name,
            plan_type: p.plan_type || "km_package",
            free_km: parseInt(p.free_km, 10),
            price: parseFloat(p.price),
            security_deposit: p.security_deposit ? parseFloat(p.security_deposit) : deposit,
            extra_km_rate:
              p.extra_km_rate !== undefined && p.extra_km_rate !== null && p.extra_km_rate !== "" && Number.isFinite(Number(p.extra_km_rate))
                ? Math.max(0, Number(p.extra_km_rate))
                : 7,
            duration_days: p.duration_days ? parseInt(p.duration_days, 10) : 1,
            is_active: true,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "CAR_CREATED",
          entity: "Car",
          entity_id: newCar.id,
          after_state: {
            name,
            slug,
            brand,
            location_id,
            rental_mode: normalizedMode,
            chauffeur_rate_per_day: parsedChauffeurRate,
            plansCount: plansToCreate.length,
          },
        },
      });

      return newCar;
    });

    return apiCreated(result, "Vehicle created successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to create vehicle", 500);
  }
}
