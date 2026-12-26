import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/server/db/client";
import { getCurrentCustomer } from "@/server/auth/customer";
import { apiSuccess, apiUnauthorized, apiError } from "@/server/utils/api-response";
import { recordCriticalAuditDb, recordForensicEvent } from "@/server/logging/forensic";

/**
 * POST /api/v1/auth/delete-account
 * DELETE /api/v1/auth/delete-account
 * Complies with Apple App Store Guideline 5.1.1(v) for account deletion.
 * Soft deletes the authenticated customer account, revokes all sessions, and clears cookies.
 */
export async function POST(req: NextRequest) {
  return handleDeleteAccount(req);
}

export async function DELETE(req: NextRequest) {
  return handleDeleteAccount(req);
}

async function handleDeleteAccount(req: NextRequest) {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      return apiUnauthorized("Please sign in to delete your account.");
    }

    const now = new Date();
    const anonymizeSuffix = `deleted_${customer.id}_${now.getTime()}`;
    const anonymizedPhone = `${anonymizeSuffix}`.slice(0, 20);
    const anonymizedEmail = `${anonymizeSuffix}@deleted.primerides.local`;

    await prisma.$transaction(async (tx) => {
      // 1. Soft-delete & anonymize the customer user record so phone/email can be re-registered cleanly
      await tx.customerUser.update({
        where: { id: customer.id },
        data: {
          deleted_at: now,
          phone: anonymizedPhone,
          email: anonymizedEmail,
          full_name: "Deleted User",
          password: null,
        },
      });

      // 2. Revoke all active sessions for this customer
      await tx.session.updateMany({
        where: {
          user_id: customer.id,
          user_type: "customer",
        },
        data: {
          is_revoked: true,
        },
      });

      // 3. Deactivate registered push devices
      await tx.userDevice.updateMany({
        where: {
          user_id: customer.id,
        },
        data: {
          is_active: false,
        },
      });
    });

    await recordCriticalAuditDb({
      actorType: "customer",
      actorId: customer.id,
      action: "CUSTOMER_ACCOUNT_DELETED",
      entity: "CustomerUser",
      entityId: customer.id,
      beforeState: {
        phone: customer.phone,
        email: customer.email,
      },
      afterState: {
        deletedAt: now.toISOString(),
        anonymized: true,
      },
    });

    recordForensicEvent({
      category: "DELETION",
      severity: "warn",
      action: "CUSTOMER_ACCOUNT_DELETED",
      actorType: "customer",
      actorId: customer.id,
      entity: "CustomerUser",
      entityId: customer.id,
      summary: `Customer #${customer.id} deleted account and deactivated push devices`,
    });

    // 3. Clear auth cookies if present
    const cookieStore = await cookies();
    cookieStore.delete("primerides_customer_token");
    cookieStore.delete("primerides_customer_refresh");

    return apiSuccess(
      { deleted: true },
      "Your PrimeRides account and personal data have been scheduled for deletion."
    );
  } catch (err: any) {
    console.error("Account deletion failed:", err);
    return apiError(err.message || "Failed to delete account", 500);
  }
}
