import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { computeBookingPaymentSummary } from "@/server/payments/accounting";

/**
 * GET /api/v1/admin/customers
 * Lists customers with their reservation counts, KYC document statuses, and full dossiers.
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    // Accessible to superadmins or anyone with customers.view / bookings.view / bookings.manage
    const canView =
      admin.role === "superadmin" ||
      hasAdminPermission(admin, [
        ADMIN_PERMISSIONS.CUSTOMERS_VIEW,
        ADMIN_PERMISSIONS.BOOKINGS_VIEW,
        ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
      ]);

    if (!canView) {
      return apiError("Forbidden: You lack permissions to view customer profiles.", 403);
    }

    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim();
    const statusFilter = searchParams.get("status")?.trim()?.toLowerCase(); // 'all' | 'verified' | 'pending' | 'unverified'

    const hubLocWhere =
      admin.role !== "superadmin" && Array.isArray(admin.allowedLocationIds)
        ? { location_id: { in: admin.allowedLocationIds } }
        : {};

    const baseWhere: any = {
      deleted_at: null,
      ...(admin.role !== "superadmin" && Array.isArray(admin.allowedLocationIds)
        ? {
            bookings: {
              some: {
                deleted_at: null,
                ...hubLocWhere,
              },
            },
          }
        : {}),
    };

    if (q) {
      baseWhere.OR = [
        { full_name: { contains: q } },
        { phone: { contains: q } },
        { email: { contains: q } },
      ];
    }

    const whereClause: any = { ...baseWhere };
    if (statusFilter === "verified") {
      whereClause.documents = {
        some: { deleted_at: null, status: "verified", type: { startsWith: "driving_license" } },
      };
    } else if (statusFilter === "pending") {
      whereClause.AND = [
        {
          documents: {
            none: { deleted_at: null, status: "verified", type: { startsWith: "driving_license" } },
          },
        },
        {
          documents: {
            some: { deleted_at: null, status: "pending" },
          },
        },
      ];
    } else if (statusFilter === "unverified") {
      whereClause.AND = [
        {
          documents: {
            none: { deleted_at: null, status: "verified", type: { startsWith: "driving_license" } },
          },
        },
        {
          documents: {
            none: { deleted_at: null, status: "pending" },
          },
        },
      ];
    }

    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "20", 10)));
    const skip = (page - 1) * limit;

    const [customers, total, globalTotal, verifiedKycCount, pendingKycCount, activeRentersCount] =
      await Promise.all([
      prisma.customerUser.findMany({
        where: whereClause,
        select: {
          id: true,
          phone: true,
          email: true,
          full_name: true,
          avatar_url: true,
          is_verified: true,
          created_at: true,
          updated_at: true,
          bookings: {
            where: { deleted_at: null, ...hubLocWhere },
            select: {
              id: true,
              booking_code: true,
              status: true,
              start_date: true,
              end_date: true,
              total_amount: true,
              created_at: true,
              car: {
                select: {
                  id: true,
                  brand: true,
                  name: true,
                  primary_image: true,
                },
              },
              payments: {
                select: {
                  id: true,
                  booking_id: true,
                  transaction_ref: true,
                  gateway: true,
                  amount: true,
                  currency: true,
                  status: true,
                  payment_method: true,
                  metadata: true,
                  created_at: true,
                },
              },
            },
            orderBy: { created_at: "desc" },
          },
          documents: {
            where: { deleted_at: null },
            select: {
              id: true,
              type: true,
              status: true,
              storage_key: true,
              mime_type: true,
              file_name: true,
              rejection_reason: true,
              verified_at: true,
              created_at: true,
            },
            orderBy: { created_at: "desc" },
          },
        },
        orderBy: { created_at: "desc" },
        take: limit,
        skip,
      }),
      prisma.customerUser.count({ where: whereClause }),
      prisma.customerUser.count({ where: baseWhere }),
      prisma.customerUser.count({
        where: {
          ...baseWhere,
          documents: {
            some: { deleted_at: null, status: "verified", type: { startsWith: "driving_license" } },
          },
        },
      }),
      prisma.customerUser.count({
        where: {
          ...baseWhere,
          documents: { some: { deleted_at: null, status: "pending" } },
        },
      }),
      prisma.customerUser.count({
        where: {
          ...baseWhere,
          bookings: { some: { deleted_at: null, status: { in: ["active", "confirmed"] }, ...hubLocWhere } },
        },
      }),
    ]);

interface CustomerQueryResult {
  id: number;
  phone: string;
  email: string | null;
  full_name: string;
  avatar_url: string | null;
  is_verified: boolean;
  created_at: Date;
  updated_at: Date;
  bookings: Array<{
    id: number;
    booking_code: string;
    status: string;
    start_date: Date;
    end_date: Date;
    total_amount: any;
    created_at: Date;
    car: { id: number; brand: string; name: string; primary_image: string | null } | null;
    payments: Array<{
      id: number;
      booking_id: number;
      transaction_ref: string | null;
      gateway: string;
      amount: any;
      currency: string;
      status: string;
      payment_method: string | null;
      metadata: any;
      created_at: Date;
    }>;
  }>;
  documents: Array<{
    id: number;
    type: string;
    status: string;
    storage_key: string;
    mime_type: string | null;
    file_name: string | null;
    rejection_reason: string | null;
    verified_at: Date | null;
    created_at: Date;
  }>;
}

    const enrichedCustomers = (customers as unknown as CustomerQueryResult[]).map((c) => {
      const hasPendingDoc = c.documents.some((d) => d.status === "pending");
      const hasVerifiedLicense = c.documents.some(
        (d) => d.status === "verified" && d.type.startsWith("driving_license")
      );
      const isVerified = hasVerifiedLicense;

      const activeBookings = c.bookings.filter((b) => b.status === "active" || b.status === "confirmed");

      const settledPaymentRows = c.bookings
        .filter((b) => b.status !== "expired" && b.status !== "cancelled")
        .flatMap((b) => b.payments || []);
      const totalSpend = computeBookingPaymentSummary(settledPaymentRows, 0).netPaid;

      return {
        ...c,
        bookings: c.bookings.map(({ payments: _payments, ...b }) => b),
        computedKycStatus: isVerified ? "verified" : hasPendingDoc ? "pending" : "unverified",
        totalSpend,
        totalBookings: c.bookings.length,
        activeBookingsCount: activeBookings.length,
      };
    });

    return apiSuccess(
      {
        customers: enrichedCustomers,
        pagination: {
          page,
          limit,
          totalCount: total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
        telemetry: {
          totalCustomers: globalTotal,
          verifiedKycCount,
          pendingKycCount,
          activeRentersCount,
        },
      },
      "Customer directory retrieved successfully."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to fetch customer directory", 500);
  }
}
