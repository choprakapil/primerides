import { NextRequest } from "next/server";
import { getCurrentCustomer } from "@/server/auth/customer";
import { hashPassword, verifyPassword } from "@/server/auth/passwords";
import { prisma } from "@/server/db/client";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { recordForensicEvent } from "@/server/logging/forensic";

export async function GET(req: NextRequest) {
  const customer = await getCurrentCustomer(req);
  if (!customer) {
    return apiUnauthorized("You are not authenticated. Please log in.");
  }

  return apiSuccess({ customer }, "Profile retrieved successfully.");
}

/**
 * PATCH /api/v1/auth/me
 * Allows signed-in customer to update fullName, email, or password.
 */
export async function PATCH(req: NextRequest) {
  try {
    const current = await getCurrentCustomer(req);
    if (!current) {
      return apiUnauthorized("Please log in to update your profile.");
    }

    const body = await req.json().catch(() => ({}));
    const { fullName, email, currentPassword, newPassword } = body;

    const existing = await prisma.customerUser.findUnique({
      where: { id: current.id },
      select: {
        id: true,
        phone: true,
        email: true,
        full_name: true,
        password: true,
        avatar_url: true,
        is_verified: true,
      },
    });

    if (!existing) {
      return apiUnauthorized("Account not found.");
    }

    const updateData: Record<string, any> = {};

    if (typeof fullName === "string") {
      const cleanedName = fullName.trim();
      if (cleanedName.length < 2) {
        return apiError("Full name must be at least 2 characters.", 400);
      }
      updateData.full_name = cleanedName;
    }

    if (email !== undefined) {
      const cleanedEmail =
        typeof email === "string" && email.trim().length > 0 ? email.trim().toLowerCase() : null;
      if (cleanedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
        return apiError("Please enter a valid email address.", 400);
      }
      if (cleanedEmail && cleanedEmail !== (existing.email || "").toLowerCase()) {
        const conflict = await prisma.customerUser.findFirst({
          where: {
            email: cleanedEmail,
            id: { not: current.id },
            deleted_at: null,
          },
          select: { id: true },
        });
        if (conflict) {
          return apiError("This email address is already linked to another account.", 400);
        }
      }
      updateData.email = cleanedEmail;
    }

    let passwordUpdated = false;
    if (typeof newPassword === "string" && newPassword.length > 0) {
      if (newPassword.length < 8) {
        return apiError("New password must be at least 8 characters long.", 400);
      }
      // If account already has a password, verify current password first
      if (existing.password) {
        if (!currentPassword || typeof currentPassword !== "string") {
          return apiError("Please enter your current password.", 400);
        }
        const ok = await verifyPassword(currentPassword, existing.password);
        if (!ok) {
          return apiError("Current password is incorrect.", 400);
        }
      }
      updateData.password = await hashPassword(newPassword);
      passwordUpdated = true;
    }

    if (Object.keys(updateData).length === 0) {
      return apiError("No profile changes provided.", 400);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.customerUser.update({
        where: { id: current.id },
        data: updateData,
        select: {
          id: true,
          phone: true,
          email: true,
          full_name: true,
          avatar_url: true,
          is_verified: true,
        },
      });
      if (passwordUpdated) {
        await tx.session.updateMany({
          where: { user_id: current.id, user_type: "customer", is_revoked: false },
          data: { is_revoked: true },
        });
      }
      return row;
    });

    if (passwordUpdated) {
      recordForensicEvent({
        category: "AUTH",
        action: "CUSTOMER_PASSWORD_CHANGED",
        severity: "warn",
        actorType: "customer",
        actorId: current.id,
        entity: "CustomerUser",
        entityId: current.id,
        summary: `Customer #${current.id} updated password and revoked active sessions.`,
      });
    }

    return apiSuccess(
      {
        customer: {
          id: updated.id,
          phone: updated.phone,
          email: updated.email,
          fullName: updated.full_name,
          avatarUrl: updated.avatar_url,
          isVerified: updated.is_verified,
        },
      },
      typeof newPassword === "string" && newPassword.length > 0 && Object.keys(updateData).length === 1
        ? "Password updated successfully."
        : "Profile updated successfully."
    );
  } catch (err: any) {
    console.error("Update customer profile error:", err);
    return apiError(err.message || "Failed to update profile.", 500);
  }
}
