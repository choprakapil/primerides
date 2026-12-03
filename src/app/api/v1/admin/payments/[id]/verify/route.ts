import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";

/**
 * POST /api/v1/admin/payments/[id]/verify
 * Allows an authorized administrator (payments.manage) to independently verify or reject
 * a customer-submitted pending_verification payment (e.g., UPI UTR transfer).
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.PAYMENTS_MANAGE)) {
      return apiError("Forbidden: payments.manage permission required.", 403);
    }

    const { id } = await context.params;
    const paymentId = parseInt(id, 10);
    if (!Number.isSafeInteger(paymentId) || paymentId <= 0) {
      return apiError("Invalid payment ID.", 400);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return apiError("Invalid verification request payload.", 400);
    }

    const decision = body.decision === "reject" ? "reject" : body.decision === "approve" ? "approve" : null;
    if (!decision) {
      return apiError("Decision must be 'approve' or 'reject'.", 400);
    }

    const notes = typeof body.notes === "string" ? body.notes.trim() : "";

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: { booking: true },
    });

    if (!payment || !payment.booking || payment.booking.deleted_at) {
      return apiError("Payment record not found.", 404);
    }

    if (payment.status !== "pending_verification") {
      return apiError(
        `Payment cannot be verified from current status "${payment.status}".`,
        409
      );
    }

    const targetStatus = decision === "approve" ? "captured" : "failed";

    const result = await prisma.$transaction(async (tx) => {
      const claim = await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: "pending_verification",
        },
        data: {
          status: targetStatus,
          metadata: {
            ...(payment.metadata as object),
            verified_by_admin_id: admin.id,
            verified_by_admin_username: admin.username,
            verification_decision: decision,
            verification_notes: notes || undefined,
            verified_at: new Date().toISOString(),
          },
        },
      });

      if (claim.count === 0) {
        return { conflict: true };
      }

      if (decision === "approve" && payment.booking.status === "pending") {
        const bookingClaim = await tx.booking.updateMany({
          where: { id: payment.booking_id, status: "pending" },
          data: { status: "confirmed" },
        });
        if (bookingClaim.count > 0) {
          await tx.bookingStatusHistory.create({
            data: {
              booking_id: payment.booking_id,
              from_status: "pending",
              to_status: "confirmed",
              changed_by_user_id: admin.id,
              changed_by_role: `admin (${admin.username})`,
              reason: `UPI UTR ${payment.transaction_ref} independently verified by admin.`,
            },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: decision === "approve" ? "ADMIN_UTR_PAYMENT_APPROVED" : "ADMIN_UTR_PAYMENT_REJECTED",
          entity: "Payment",
          entity_id: payment.id,
          before_state: { status: "pending_verification", bookingStatus: payment.booking.status },
          after_state: { status: targetStatus, notes: notes || null },
          ip_address: req.headers.get("x-forwarded-for") || "unknown",
          user_agent: req.headers.get("user-agent") || "unknown",
        },
      });

      return { conflict: false };
    });

    if (result.conflict) {
      return apiError("Payment verification state changed concurrently.", 409);
    }

    return apiSuccess(
      {
        paymentId: payment.id,
        status: targetStatus,
        bookingId: payment.booking_id,
      },
      decision === "approve"
        ? "Payment verified and booking confirmed."
        : "Pending payment verification rejected."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to verify payment", 500);
  }
}
