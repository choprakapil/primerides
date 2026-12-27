import { prisma } from "@/server/db/client";
import { roundCurrency } from "@/server/payments/accounting";
import { getSiteSettings, getSiteSettingsAsync } from "@/server/settings";
import { recordCriticalAuditDb, recordForensicEvent } from "@/server/logging/forensic";

export type ExtraChargeCategory =
  | "damage"
  | "challan"
  | "extra_km"
  | "late_return"
  | "fuel"
  | "cleaning"
  | "other";

export interface BookingExtraCharge {
  id: string;
  category: ExtraChargeCategory;
  title: string;
  baseAmount: number;
  applyGst: boolean;
  gstRate: number;
  gstAmount: number;
  totalCharge: number;
  notes?: string;
  addedById: number;
  addedByName: string;
  createdAt: string;
}

const VALID_CATEGORIES = new Set<ExtraChargeCategory>([
  "damage",
  "challan",
  "extra_km",
  "late_return",
  "fuel",
  "cleaning",
  "other",
]);

function fallbackChargesKey(bookingId: number) {
  return `booking_charges:${bookingId}`;
}

export function extractExtraChargesFromSnapshot(snapshotData: unknown): BookingExtraCharge[] {
  if (!snapshotData || typeof snapshotData !== "object") return [];
  const raw = (snapshotData as Record<string, any>).extraCharges;
  return Array.isArray(raw) ? raw : [];
}

export async function getBookingExtraCharges(bookingId: number): Promise<BookingExtraCharge[]> {
  const snap = await prisma.priceSnapshot.findUnique({
    where: { booking_id: bookingId },
    select: { snapshot_data: true },
  });
  const fromSnap = extractExtraChargesFromSnapshot(snap?.snapshot_data);
  if (fromSnap.length > 0) return fromSnap;

  const fallback = await (prisma as any).siteSetting
    .findUnique({ where: { key: fallbackChargesKey(bookingId) } })
    .catch(() => null);
  return Array.isArray(fallback?.value) ? fallback.value : [];
}

export async function addBookingExtraCharge(params: {
  bookingId: number;
  category: string;
  title: string;
  amount: number;
  applyGst?: boolean;
  notes?: string;
  adminActor: { id: number; name: string };
  ipAddress?: string | null;
}) {
  const cleanCategory = (
    VALID_CATEGORIES.has(params.category as ExtraChargeCategory) ? params.category : "other"
  ) as ExtraChargeCategory;
  const cleanTitle = String(params.title || "").trim().slice(0, 140);
  const baseAmount = roundCurrency(Number(params.amount));

  if (!cleanTitle || cleanTitle.length < 2) {
    return { success: false, error: "Charge description is required.", statusCode: 400 };
  }
  if (!Number.isFinite(baseAmount) || baseAmount <= 0 || baseAmount > 1000000) {
    return { success: false, error: "Charge amount must be between ₹1 and ₹10,00,000.", statusCode: 400 };
  }

  const siteSettings = await getSiteSettingsAsync().catch(() => getSiteSettings());
  const gstRate = params.applyGst ? Number(siteSettings.gstRatePercentage ?? 18) : 0;
  const gstAmount = params.applyGst ? roundCurrency((baseAmount * gstRate) / 100) : 0;
  const totalCharge = roundCurrency(baseAmount + gstAmount);

  const chargeRecord: BookingExtraCharge = {
    id: `chg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    category: cleanCategory,
    title: cleanTitle,
    baseAmount,
    applyGst: Boolean(params.applyGst),
    gstRate,
    gstAmount,
    totalCharge,
    notes: params.notes?.trim() ? params.notes.trim().slice(0, 300) : undefined,
    addedById: params.adminActor.id,
    addedByName: params.adminActor.name,
    createdAt: new Date().toISOString(),
  };

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tbl_bookings WHERE id = ${params.bookingId} FOR UPDATE`;

      const booking = await tx.booking.findUnique({
        where: { id: params.bookingId },
        include: { price_snapshot: true },
      });

      if (!booking || booking.deleted_at) {
        throw Object.assign(new Error("Booking not found."), { statusCode: 404 });
      }
      if (booking.status === "cancelled" || booking.status === "expired") {
        throw Object.assign(
          new Error(`Cannot add charges to a ${booking.status} booking.`),
          { statusCode: 400 }
        );
      }

      const prevTotal = Number(booking.total_amount || 0);
      const nextTotal = roundCurrency(prevTotal + totalCharge);

      let nextCharges: BookingExtraCharge[] = [];
      if (booking.price_snapshot) {
        const snapObj =
          booking.price_snapshot.snapshot_data &&
          typeof booking.price_snapshot.snapshot_data === "object"
            ? { ...(booking.price_snapshot.snapshot_data as Record<string, any>) }
            : {};
        const prevCharges = extractExtraChargesFromSnapshot(snapObj);
        nextCharges = [...prevCharges, chargeRecord];
        snapObj.extraCharges = nextCharges;
        snapObj.extraChargesTotal = roundCurrency(
          nextCharges.reduce((s, c) => s + Number(c.totalCharge || 0), 0)
        );

        await tx.priceSnapshot.update({
          where: { booking_id: booking.id },
          data: {
            snapshot_data: snapObj,
            total_calculated: nextTotal,
          },
        });
      } else {
        const existingSetting = await (tx as any).siteSetting
          .findUnique({ where: { key: fallbackChargesKey(booking.id) } })
          .catch(() => null);
        const prevCharges: BookingExtraCharge[] = Array.isArray(existingSetting?.value)
          ? existingSetting.value
          : [];
        nextCharges = [...prevCharges, chargeRecord];
        await (tx as any).siteSetting.upsert({
          where: { key: fallbackChargesKey(booking.id) },
          update: { value: nextCharges },
          create: { key: fallbackChargesKey(booking.id), value: nextCharges },
        });
      }

      const updatedBooking = await tx.booking.update({
        where: { id: booking.id },
        data: { total_amount: nextTotal },
      });

      await tx.bookingStatusHistory.create({
        data: {
          booking_id: booking.id,
          from_status: booking.status,
          to_status: booking.status,
          changed_by_user_id: params.adminActor.id,
          changed_by_role: "admin",
          reason: `Added ${cleanCategory.toUpperCase()} charge (${cleanTitle}): +₹${totalCharge.toLocaleString("en-IN")}${chargeRecord.notes ? ` — ${chargeRecord.notes}` : ""}`,
        },
      });

      return {
        bookingCode: updatedBooking.booking_code,
        prevTotal,
        nextTotal,
        charge: chargeRecord,
        extraCharges: nextCharges,
      };
    });

    recordCriticalAuditDb({
      actorId: params.adminActor.id,
      actorType: "admin",
      action: "BOOKING_CHARGE_ADDED",
      entity: "Booking",
      entityId: params.bookingId,
      beforeState: { total_amount: result.prevTotal },
      afterState: { total_amount: result.nextTotal, addedCharge: result.charge },
      ipAddress: params.ipAddress,
    });

    recordForensicEvent({
      category: "CHARGE",
      action: "BOOKING_CHARGE_ADDED",
      severity: "warn",
      actorType: "admin",
      actorId: params.adminActor.id,
      actorLabel: params.adminActor.name,
      entity: "Booking",
      entityId: params.bookingId,
      bookingCode: result.bookingCode,
      amount: result.charge.totalCharge,
      ipAddress: params.ipAddress,
      summary: `Admin ${params.adminActor.name} added ${cleanCategory} charge "${cleanTitle}" (+₹${result.charge.totalCharge}) to ${result.bookingCode}`,
      meta: { charge: result.charge, prevTotal: result.prevTotal, nextTotal: result.nextTotal },
    });

    return { success: true, data: result, statusCode: 201 };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to add booking charge.",
      statusCode: err?.statusCode || 500,
    };
  }
}

export async function removeBookingExtraCharge(params: {
  bookingId: number;
  chargeId: string;
  adminActor: { id: number; name: string };
  ipAddress?: string | null;
}) {
  if (!params.chargeId?.trim()) {
    return { success: false, error: "Charge ID is required.", statusCode: 400 };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tbl_bookings WHERE id = ${params.bookingId} FOR UPDATE`;

      const booking = await tx.booking.findUnique({
        where: { id: params.bookingId },
        include: { price_snapshot: true },
      });
      if (!booking || booking.deleted_at) {
        throw Object.assign(new Error("Booking not found."), { statusCode: 404 });
      }
      if (booking.status === "cancelled" || booking.status === "expired") {
        throw Object.assign(
          new Error(`Cannot remove charges from a ${booking.status} reservation.`),
          { statusCode: 400 }
        );
      }

      let existingCharges: BookingExtraCharge[] = [];
      let usingSnapshot = false;

      if (booking.price_snapshot) {
        const snapCharges = extractExtraChargesFromSnapshot(booking.price_snapshot.snapshot_data);
        if (snapCharges.some((c) => c.id === params.chargeId)) {
          existingCharges = snapCharges;
          usingSnapshot = true;
        }
      }

      if (!usingSnapshot) {
        const fallback = await (tx as any).siteSetting
          .findUnique({ where: { key: fallbackChargesKey(booking.id) } })
          .catch(() => null);
        existingCharges = Array.isArray(fallback?.value) ? fallback.value : [];
      }

      const target = existingCharges.find((c) => c.id === params.chargeId);
      if (!target) {
        throw Object.assign(new Error("Extra charge entry not found."), { statusCode: 404 });
      }

      const remaining = existingCharges.filter((c) => c.id !== params.chargeId);
      const prevTotal = Number(booking.total_amount || 0);
      const nextTotal = Math.max(0, roundCurrency(prevTotal - Number(target.totalCharge || 0)));

      if (usingSnapshot && booking.price_snapshot) {
        const snapObj = { ...(booking.price_snapshot.snapshot_data as Record<string, any>) };
        snapObj.extraCharges = remaining;
        snapObj.extraChargesTotal = roundCurrency(
          remaining.reduce((s, c) => s + Number(c.totalCharge || 0), 0)
        );
        await tx.priceSnapshot.update({
          where: { booking_id: booking.id },
          data: { snapshot_data: snapObj, total_calculated: nextTotal },
        });
      } else {
        await (tx as any).siteSetting.upsert({
          where: { key: fallbackChargesKey(booking.id) },
          update: { value: remaining },
          create: { key: fallbackChargesKey(booking.id), value: remaining },
        });
      }

      await tx.booking.update({
        where: { id: booking.id },
        data: { total_amount: nextTotal },
      });

      await tx.bookingStatusHistory.create({
        data: {
          booking_id: booking.id,
          from_status: booking.status,
          to_status: booking.status,
          changed_by_user_id: params.adminActor.id,
          changed_by_role: "admin",
          reason: `Removed extra charge "${target.title}" (-₹${Number(target.totalCharge).toLocaleString("en-IN")})`,
        },
      });

      return {
        bookingCode: booking.booking_code,
        removedCharge: target,
        prevTotal,
        nextTotal,
        extraCharges: remaining,
      };
    });

    recordCriticalAuditDb({
      actorId: params.adminActor.id,
      actorType: "admin",
      action: "BOOKING_CHARGE_REMOVED",
      entity: "Booking",
      entityId: params.bookingId,
      beforeState: { total_amount: result.prevTotal, removedCharge: result.removedCharge },
      afterState: { total_amount: result.nextTotal },
      ipAddress: params.ipAddress,
    });

    recordForensicEvent({
      category: "CHARGE",
      action: "BOOKING_CHARGE_REMOVED",
      severity: "warn",
      actorType: "admin",
      actorId: params.adminActor.id,
      actorLabel: params.adminActor.name,
      entity: "Booking",
      entityId: params.bookingId,
      bookingCode: result.bookingCode,
      amount: -Number(result.removedCharge.totalCharge || 0),
      ipAddress: params.ipAddress,
      summary: `Admin ${params.adminActor.name} removed extra charge "${result.removedCharge.title}" (-₹${result.removedCharge.totalCharge}) from ${result.bookingCode}`,
    });

    return { success: true, data: result, statusCode: 200 };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to remove booking charge.",
      statusCode: err?.statusCode || 500,
    };
  }
}
