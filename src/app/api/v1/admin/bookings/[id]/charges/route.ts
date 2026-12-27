import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, hasLocationAccess, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import {
  addBookingExtraCharge,
  getBookingExtraCharges,
  removeBookingExtraCharge,
} from "@/server/booking/charges";
import { apiCreated, apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";

/**
 * GET /api/v1/admin/bookings/[id]/charges
 * Lists extra/incident charges added to a reservation.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin(req);
  if (!admin) return apiUnauthorized("Admin authentication required.");
  if (
    !hasAdminPermission(admin, [
      ADMIN_PERMISSIONS.BOOKINGS_VIEW,
      ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
    ])
  ) {
    return apiError("Forbidden: Insufficient permissions to view booking charges.", 403);
  }

  const { id } = await context.params;
  const bookingId = parseInt(id, 10);
  if (!bookingId || Number.isNaN(bookingId)) {
    return apiError("Invalid booking ID.", 400);
  }

  const bookingMeta = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { location_id: true, car: { select: { location_id: true } } },
  });
  if (bookingMeta && !hasLocationAccess(admin, bookingMeta.location_id ?? bookingMeta.car?.location_id)) {
    return apiError("Forbidden: Booking belongs to a hub outside your assigned location scope.", 403);
  }

  const charges = await getBookingExtraCharges(bookingId);
  return apiSuccess({ extraCharges: charges });
}

/**
 * POST /api/v1/admin/bookings/[id]/charges
 * Adds an incident/handover/damage/challan/extra-km charge to a booking bill.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin(req);
  if (!admin) return apiUnauthorized("Admin authentication required.");
  if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.BOOKINGS_MANAGE)) {
    return apiError("Forbidden: bookings.manage permission required to add bill charges.", 403);
  }

  const { id } = await context.params;
  const bookingId = parseInt(id, 10);
  if (!bookingId || Number.isNaN(bookingId)) {
    return apiError("Invalid booking ID.", 400);
  }

  const bookingMetaPost = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { location_id: true, car: { select: { location_id: true } } },
  });
  if (bookingMetaPost && !hasLocationAccess(admin, bookingMetaPost.location_id ?? bookingMetaPost.car?.location_id)) {
    return apiError("Forbidden: Booking belongs to a hub outside your assigned location scope.", 403);
  }

  const body = await req.json().catch(() => ({}));
  const ipAddress = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || null;

  const result = await addBookingExtraCharge({
    bookingId,
    category: String(body?.category || "other"),
    title: String(body?.title || ""),
    amount: Number(body?.amount),
    applyGst: Boolean(body?.applyGst),
    notes: typeof body?.notes === "string" ? body.notes : undefined,
    adminActor: { id: admin.id, name: admin.name },
    ipAddress,
  });

  if (!result.success) {
    return apiError(result.error || "Failed to add booking charge.", result.statusCode || 400);
  }

  return apiCreated(
    result.data,
    `Added "${result.data?.charge.title}" (+₹${result.data?.charge.totalCharge.toLocaleString("en-IN")}) to ${result.data?.bookingCode}.`
  );
}

/**
 * DELETE /api/v1/admin/bookings/[id]/charges?chargeId=...
 * Waives/removes an extra charge from a booking bill.
 */
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin(req);
  if (!admin) return apiUnauthorized("Admin authentication required.");
  if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.BOOKINGS_MANAGE)) {
    return apiError("Forbidden: bookings.manage permission required to remove bill charges.", 403);
  }

  const { id } = await context.params;
  const bookingId = parseInt(id, 10);
  if (!bookingId || Number.isNaN(bookingId)) {
    return apiError("Invalid booking ID.", 400);
  }

  const bookingMetaDel = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { location_id: true, car: { select: { location_id: true } } },
  });
  if (bookingMetaDel && !hasLocationAccess(admin, bookingMetaDel.location_id ?? bookingMetaDel.car?.location_id)) {
    return apiError("Forbidden: Booking belongs to a hub outside your assigned location scope.", 403);
  }

  const { searchParams } = new URL(req.url);
  const chargeId = searchParams.get("chargeId") || "";
  const ipAddress = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || null;

  const result = await removeBookingExtraCharge({
    bookingId,
    chargeId,
    adminActor: { id: admin.id, name: admin.name },
    ipAddress,
  });

  if (!result.success) {
    return apiError(result.error || "Failed to remove booking charge.", result.statusCode || 400);
  }

  return apiSuccess(
    result.data,
    `Removed "${result.data?.removedCharge.title}" (-₹${result.data?.removedCharge.totalCharge.toLocaleString("en-IN")}) from ${result.data?.bookingCode}.`
  );
}
