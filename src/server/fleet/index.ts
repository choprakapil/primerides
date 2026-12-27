import { prisma } from "../db/client";
import { revalidatePath } from "next/cache";
import { requireAdminPermission, ADMIN_PERMISSIONS } from "../auth/rbac";
import { FLEET_CARS } from "@/data/fleet";

const STATIC_CATEGORIES = [
  { id: 1, name: "7-Seater SUVs", slug: "suv" },
  { id: 2, name: "4x4 Adventure", slug: "adventure" },
  { id: 3, name: "Compact SUVs", slug: "compact-suv" },
  { id: 4, name: "Hatchbacks", slug: "hatchback" },
  { id: 5, name: "Luxury Sedans", slug: "luxury" },
];

function buildStaticFallbackCars(options?: GetCarsWithAvailabilityOptions) {
  const defaultLocation = {
    id: 1,
    name: "Delhi NCR Hub",
    slug: "delhi-ncr",
    city: "Delhi NCR",
    address: "IGI Airport Terminal 3 & Aerocity Hub, Delhi NCR",
  };

  let mapped = FLEET_CARS.map((item, idx) => {
    const basePrice = Number(item.priceRaw) || 3999;
    const seatsNum = parseInt(item.seats, 10) || 5;
    const cat =
      STATIC_CATEGORIES.find((c) => c.slug === item.category) || STATIC_CATEGORIES[0];

    return {
      id: idx + 1,
      name: item.name,
      slug: item.id,
      brand: item.brand,
      category_id: cat.id,
      category: cat,
      location_id: 1,
      location: defaultLocation,
      price_per_day: basePrice,
      price_per_hour: Math.round(basePrice / 10),
      security_deposit: 5000,
      transmission: item.transmission,
      seats: seatsNum,
      doors: 4,
      fuel_type: item.fuel,
      engine_hp: 1498,
      acceleration: null,
      top_speed: null,
      model_year: "2025",
      rental_mode: "both",
      chauffeur_rate_per_day: null,
      primary_image: item.img,
      gallery_images: [item.img],
      badge: item.badge || "Prime Certified",
      description: `Verified ${item.name} (${item.transmission}, ${item.fuel}) stationed in Delhi NCR with flexible KM packages and zero hidden fees.`,
      features: [],
      is_available: true,
      is_featured: idx < 6,
      sort_order: idx + 1,
      fleet_count: 2,
      available_units: 2,
      is_sold_out: false,
      deleted_at: null,
      rental_plans: [
        {
          id: (idx + 1) * 10 + 1,
          name: "250 KM / Day",
          plan_type: "daily",
          free_km: 250,
          price: basePrice,
          security_deposit: 5000,
          extra_km_rate: 12,
          duration_days: 1,
          is_active: true,
        },
        {
          id: (idx + 1) * 10 + 2,
          name: "375 KM / Day",
          plan_type: "daily",
          free_km: 375,
          price: Math.round(basePrice * 1.18),
          security_deposit: 5000,
          extra_km_rate: 12,
          duration_days: 1,
          is_active: true,
        },
        {
          id: (idx + 1) * 10 + 3,
          name: "525 KM / Day",
          plan_type: "daily",
          free_km: 525,
          price: Math.round(basePrice * 1.35),
          security_deposit: 5000,
          extra_km_rate: 12,
          duration_days: 1,
          is_active: true,
        },
      ],
    };
  });

  if (options?.categorySlug && options.categorySlug !== "all") {
    const slug = options.categorySlug.toLowerCase();
    mapped = mapped.filter(
      (c) =>
        c.category.slug === slug ||
        (slug.includes("suv") && c.category.slug === "suv") ||
        (slug.includes("hatch") && c.category.slug === "hatchback") ||
        (slug.includes("lux") && c.category.slug === "luxury") ||
        (slug.includes("4x4") && c.category.slug === "adventure")
    );
  }
  if (options?.brand && options.brand !== "all") {
    const b = options.brand.toLowerCase();
    mapped = mapped.filter((c) => c.brand.toLowerCase().includes(b));
  }
  if (options?.transmission && options.transmission !== "all") {
    const t = options.transmission.toLowerCase();
    mapped = mapped.filter((c) => c.transmission.toLowerCase().includes(t));
  }
  if (options?.fuelType && options.fuelType !== "all") {
    const f = options.fuelType.toLowerCase();
    mapped = mapped.filter((c) => c.fuel_type.toLowerCase().includes(f));
  }
  if (options?.seats) {
    mapped = mapped.filter((c) => c.seats >= options.seats!);
  }
  if (options?.minPrice) {
    mapped = mapped.filter((c) => c.price_per_day >= options.minPrice!);
  }
  if (options?.maxPrice) {
    mapped = mapped.filter((c) => c.price_per_day <= options.maxPrice!);
  }
  if (options?.search) {
    const q = options.search.toLowerCase();
    mapped = mapped.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.brand.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
    );
  }
  if (options?.featuredOnly) {
    mapped = mapped.filter((c) => c.is_featured);
  }

  return mapped;
}

export interface GetCarsOptions {
  categoryId?: number;
  categorySlug?: string;
  locationId?: number;
  locationSlug?: string;
  brand?: string;
  featuredOnly?: boolean;
  search?: string;
}

export function buildCategoryWhere(categoryId?: number, categorySlug?: string) {
  if (categoryId) {
    return { category_id: categoryId };
  }
  if (!categorySlug || categorySlug === "all") {
    return {};
  }
  const slug = categorySlug.toLowerCase();
  if (slug === "hatchback" || slug === "hatchbacks" || slug === "premium-hatchbacks") {
    return { category: { slug: { in: ["hatchback", "premium-hatchbacks", "hatchbacks"] } } };
  }
  if (slug === "suv" || slug === "suvs" || slug === "7-seater-suv" || slug === "7-seater-suvs") {
    return { category: { slug: { in: ["suv", "suvs", "7-seater-suv", "7-seater-suvs"] } } };
  }
  if (slug === "compact-suv" || slug === "compact-suvs") {
    return { category: { slug: { in: ["compact-suv", "compact-suvs"] } } };
  }
  if (slug === "adventure" || slug === "4x4" || slug === "adventure-4x4") {
    return { category: { slug: { in: ["adventure", "4x4", "adventure-4x4"] } } };
  }
  if (slug === "luxury" || slug === "sedan" || slug === "sedans" || slug === "luxury-sedans") {
    return { category: { slug: { in: ["luxury", "sedan", "sedans", "luxury-sedans"] } } };
  }
  return { category: { slug } };
}

export async function getPublicCategories(): Promise<
  Array<{ id: number; name: string; slug: string }>
> {
  try {
    return await prisma.carCategory.findMany({
      where: { deleted_at: null, is_active: true },
      select: { id: true, name: true, slug: true },
      orderBy: [{ sort_order: "asc" }, { id: "asc" }],
    });
  } catch (err) {
    console.error("Failed to fetch public car categories:", err);
    return STATIC_CATEGORIES;
  }
}

export interface GetCarsWithAvailabilityOptions extends GetCarsOptions {
  startDate?: string | Date;
  endDate?: string | Date;
  transmission?: string;
  fuelType?: string;
  seats?: number;
  minPrice?: number;
  maxPrice?: number;
  sort?: "price-asc" | "price-desc" | "seats-desc" | "featured";
  limit?: number;
  skip?: number;
}

export async function getFleetCarsWithAvailability(options?: GetCarsWithAvailabilityOptions) {
  try {
    const categoryClause = buildCategoryWhere(options?.categoryId, options?.categorySlug);

    const cars = await prisma.car.findMany({
      where: {
        deleted_at: null,
        is_available: true,
        ...(options?.locationId ? { location_id: options.locationId } : {}),
        ...(options?.locationSlug ? { location: { slug: options.locationSlug } } : {}),
        ...categoryClause,
        ...(options?.featuredOnly ? { is_featured: true } : {}),
        ...(options?.brand ? { brand: { contains: options.brand } } : {}),
        ...(options?.transmission ? { transmission: options.transmission } : {}),
        ...(options?.fuelType ? { fuel_type: options.fuelType } : {}),
        ...(options?.seats ? { seats: options.seats } : {}),
        ...(options?.minPrice || options?.maxPrice
          ? {
              price_per_day: {
                ...(options?.minPrice ? { gte: options.minPrice } : {}),
                ...(options?.maxPrice ? { lte: options.maxPrice } : {}),
              },
            }
          : {}),
        ...(options?.search
          ? {
              OR: [
                { name: { contains: options.search } },
                { brand: { contains: options.search } },
                { description: { contains: options.search } },
              ],
            }
          : {}),
      },
      include: {
        category: true,
        location: true,
        rental_plans: {
          where: { is_active: true },
          orderBy: { price: "asc" },
        },
      },
      orderBy:
        options?.sort === "price-asc"
          ? { price_per_day: "asc" }
          : options?.sort === "price-desc"
          ? { price_per_day: "desc" }
          : options?.sort === "seats-desc"
          ? { seats: "desc" }
          : { sort_order: "asc" },
      ...(options?.skip ? { skip: options.skip } : {}),
      ...(options?.limit ? { take: options.limit } : {}),
    });

    if (options?.startDate && options?.endDate) {
      const start = new Date(options.startDate);
      const end = new Date(options.endDate);
      if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
        return cars.map((c) => {
          const fleetCount = (c as any).fleet_count ?? 1;
          return {
            ...c,
            fleet_count: fleetCount,
            available_units: c.is_available ? fleetCount : 0,
            is_sold_out: !c.is_available,
          };
        });
      }

      const activeBookings = await prisma.booking.findMany({
        where: {
          deleted_at: null,
          status: { in: ["pending", "confirmed", "active"] },
          start_date: { lt: end },
          end_date: { gt: start },
        },
        select: { car_id: true },
      });

      const bookedCountMap: Record<number, number> = {};
      for (const b of activeBookings) {
        if (b.car_id) {
          bookedCountMap[b.car_id] = (bookedCountMap[b.car_id] || 0) + 1;
        }
      }

      return cars.map((c) => {
        const fleetCount = (c as any).fleet_count ?? 1;
        const booked = bookedCountMap[c.id] || 0;
        const availableUnits = Math.max(0, fleetCount - booked);
        return {
          ...c,
          fleet_count: fleetCount,
          available_units: availableUnits,
          is_sold_out: availableUnits <= 0,
        };
      });
    }

    return cars.map((c) => {
      const fleetCount = (c as any).fleet_count ?? 1;
      return {
        ...c,
        fleet_count: fleetCount,
        available_units: fleetCount,
        is_sold_out: false,
      };
    });
  } catch (err) {
    console.error("Failed to fetch fleet with availability:", err);
    return buildStaticFallbackCars(options);
  }
}

/**
 * Public & Admin: Fetches active fleet vehicles from MySQL, optionally filtered by Location.
 */
export async function getFleetCars(options?: GetCarsOptions) {
  try {
    const categoryClause = buildCategoryWhere(options?.categoryId, options?.categorySlug);

    const cars = await prisma.car.findMany({
      where: {
        deleted_at: null,
        is_available: true,
        ...(options?.locationId ? { location_id: options.locationId } : {}),
        ...(options?.locationSlug ? { location: { slug: options.locationSlug } } : {}),
        ...categoryClause,
        ...(options?.featuredOnly ? { is_featured: true } : {}),
        ...(options?.brand ? { brand: { contains: options.brand } } : {}),
        ...(options?.search ? {
          OR: [
            { name: { contains: options.search } },
            { brand: { contains: options.search } },
            { description: { contains: options.search } },
          ],
        } : {}),
      },
      include: {
        category: true,
        location: true,
        rental_plans: {
          where: { is_active: true },
          orderBy: { price: "asc" },
        },
      },
      orderBy: { sort_order: "asc" },
    });

    return cars;
  } catch (err) {
    console.error("Failed to fetch fleet from database:", err);
    return buildStaticFallbackCars(options);
  }
}

/**
 * Public & Admin: Fetches a single car by its slug including Location & RentalPlans.
 */
export async function getCarBySlug(slug: string) {
  try {
    const slugAliases: Record<string, string> = {
      cullinan: "rolls-royce",
      urus: "lamborghini-urus",
    };
    const lookupSlug = slugAliases[slug.toLowerCase()] || slug;

    return await prisma.car.findUnique({
      where: { slug: lookupSlug },
      include: {
        category: true,
        location: true,
        rental_plans: {
          where: { is_active: true },
          orderBy: { price: "asc" },
        },
      },
    });
  } catch (err) {
    console.error(`Failed to fetch car with slug ${slug}:`, err);
    const normalized = slug.toLowerCase();
    return (
      buildStaticFallbackCars().find(
        (c) => c.slug.toLowerCase() === normalized
      ) || null
    );
  }
}

/**
 * Admin Fleet CRUD Operations (Enforces fleet.manage RBAC permission)
 */
export async function createCar(data: any) {
  const admin = await requireAdminPermission(ADMIN_PERMISSIONS.FLEET_MANAGE);

  try {
    const slug = data.slug || data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const car = await prisma.car.create({
      data: {
        ...data,
        slug,
      },
      include: { location: true, rental_plans: true },
    });

    // Write AuditLog
    await prisma.auditLog.create({
      data: {
        actor_id: admin.id,
        actor_type: "admin",
        action: "CAR_CREATED",
        entity: "Car",
        entity_id: car.id,
        after_state: { name: car.name, brand: car.brand, slug: car.slug, location_id: car.location_id },
      },
    });

    revalidatePath("/admin/cars");
    revalidatePath("/cars");
    revalidatePath("/");
    return { success: true, data: car };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function updateCar(id: number, data: any) {
  const admin = await requireAdminPermission(ADMIN_PERMISSIONS.FLEET_MANAGE);

  try {
    const car = await prisma.car.update({
      where: { id },
      data,
      include: { location: true, rental_plans: true },
    });

    // Write AuditLog
    await prisma.auditLog.create({
      data: {
        actor_id: admin.id,
        actor_type: "admin",
        action: "CAR_UPDATED",
        entity: "Car",
        entity_id: car.id,
        after_state: data,
      },
    });

    revalidatePath("/admin/cars");
    revalidatePath(`/cars/${car.slug}`);
    revalidatePath("/cars");
    revalidatePath("/");
    return { success: true, data: car };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function deleteCar(id: number) {
  const admin = await requireAdminPermission(ADMIN_PERMISSIONS.FLEET_MANAGE);

  try {
    const car = await prisma.car.update({
      where: { id },
      data: { deleted_at: new Date(), is_available: false },
    });

    // Write AuditLog
    await prisma.auditLog.create({
      data: {
        actor_id: admin.id,
        actor_type: "admin",
        action: "CAR_DELETED",
        entity: "Car",
        entity_id: car.id,
      },
    });

    revalidatePath("/admin/cars");
    revalidatePath("/cars");
    revalidatePath("/");
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}
