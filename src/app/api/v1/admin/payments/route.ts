import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, getLocationScopeWhere, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (
      !hasAdminPermission(admin, [
        ADMIN_PERMISSIONS.PAYMENTS_VIEW,
        ADMIN_PERMISSIONS.PAYMENTS_MANAGE,
        ADMIN_PERMISSIONS.BOOKINGS_VIEW,
        ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
      ])
    ) {
      return apiError("Forbidden: Missing permission to view payment ledger.", 403);
    }

    const locScope = getLocationScopeWhere(admin);

    const [payments, bookings] = await Promise.all([
      prisma.payment.findMany({
        ...(Object.keys(locScope).length > 0
          ? { where: { booking: { deleted_at: null, ...locScope } } }
          : {}),
        include: {
          booking: {
            include: {
              car: {
                select: {
                  id: true,
                  name: true,
                  brand: true,
                },
              },
              location: {
                select: {
                  id: true,
                  name: true,
                  city: true,
                },
              },
              rental_plan: {
                select: {
                  id: true,
                  name: true,
                  free_km: true,
                },
              },
              price_snapshot: {
                select: {
                  plan_name: true,
                  free_km: true,
                  extra_km_rate: true,
                  security_deposit: true,
                  tax_amount: true,
                },
              },
              customer: {
                select: {
                  id: true,
                  full_name: true,
                  phone: true,
                  email: true,
                },
              },
              trip: {
                select: {
                  start_odometer: true,
                  start_fuel_level: true,
                  inspection_notes: true,
                },
              },
            },
          },
        },
        orderBy: { created_at: "desc" },
      }),
      prisma.booking.findMany({
        where: { deleted_at: null, ...locScope },
        select: {
          id: true,
          booking_code: true,
          full_name: true,
          phone: true,
          base_amount: true,
          discount_amount: true,
          coupon_code: true,
          total_amount: true,
          status: true,
          created_at: true,
          payments: {
            select: {
              id: true,
              booking_id: true,
              amount: true,
              status: true,
              payment_method: true,
              gateway: true,
              transaction_ref: true,
              metadata: true,
            },
          },
        },
        orderBy: { created_at: "desc" },
      }),
    ]);

    return apiSuccess({
      payments: JSON.parse(JSON.stringify(payments)),
      bookings: JSON.parse(JSON.stringify(bookings)),
    });
  } catch (err: any) {
    console.error("[AdminPayments:GET]", err);
    return apiError(err?.message || "Failed to fetch payments ledger", 500);
  }
}
