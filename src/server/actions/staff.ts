"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { prisma } from "../db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "../auth/rbac";
import { hashPassword } from "../auth/passwords";

export async function createStaffAction(formData: FormData) {
  const admin = await getCurrentAdmin();
  if (!admin || !hasAdminPermission(admin, ADMIN_PERMISSIONS.ADMINS_MANAGE)) {
    redirect("/admin/staff?error=Forbidden:+You+lack+admins.manage+permission.");
  }

  const name = (formData.get("name") as string)?.trim();
  const email = (formData.get("email") as string)?.trim()?.toLowerCase();
  const username = (formData.get("username") as string)?.trim()?.toLowerCase();
  const password = formData.get("password") as string;
  const rawRole = ((formData.get("role") as string) || "staff").trim().toLowerCase();
  const role = rawRole === "superadmin" && admin.role === "superadmin" ? "superadmin" : "staff";

  // Parse checked permissions
  const selectedPermissions: string[] = [];
  for (const permKey of Object.values(ADMIN_PERMISSIONS)) {
    if (formData.get(`perm_${permKey}`) === "on") {
      selectedPermissions.push(permKey);
    }
  }

  // Parse location-wise access scope (null = all hubs; number[] = scoped hubs)
  const locationMode = ((formData.get("locationScopeMode") as string) || "all").trim();
  const checkedLocationIds = Array.from(
    new Set(
      formData
        .getAll("locationIds")
        .map((v) => Number(v))
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  ).sort((a, b) => a - b);

  let resolvedLocationIds: number[] | null = null;
  if (role !== "superadmin") {
    if (locationMode === "scoped") {
      if (checkedLocationIds.length === 0) {
        redirect("/admin/staff?error=Select+at+least+one+hub+when+using+Location-Restricted+access.");
      }
      if (admin.allowedLocationIds !== null) {
        const outside = checkedLocationIds.filter((id) => !admin.allowedLocationIds!.includes(id));
        if (outside.length > 0) {
          redirect("/admin/staff?error=You+cannot+assign+hubs+outside+your+own+access+scope.");
        }
      }
      resolvedLocationIds = checkedLocationIds;
    } else if (admin.allowedLocationIds !== null) {
      // A location-scoped admin cannot provision unrestricted global admins
      resolvedLocationIds = [...admin.allowedLocationIds];
    }
  }

  if (!name || !email || !username || !password) {
    redirect("/admin/staff?error=All+fields+are+required.");
  }

  let success = false;
  try {
    const existing = await prisma.adminUser.findFirst({
      where: {
        OR: [{ username }, { email }],
        deleted_at: null,
      },
    });

    if (existing) {
      redirect("/admin/staff?error=An+account+with+this+username+or+email+already+exists.");
    }

    const hashedPassword = await hashPassword(password);
    const headerList = await headers();
    const ipAddress = headerList.get("x-forwarded-for") || undefined;
    const userAgent = headerList.get("user-agent") || undefined;

    await prisma.$transaction(async (tx) => {
      const created = await tx.adminUser.create({
        data: {
          name,
          email,
          username,
          password: hashedPassword,
          role,
          permissions: selectedPermissions,
          allowed_location_ids: resolvedLocationIds === null ? undefined : resolvedLocationIds,
          is_active: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "STAFF_ACCOUNT_CREATED",
          entity: "AdminUser",
          entity_id: created.id,
          after_state: {
            username,
            email,
            role,
            permissions: selectedPermissions,
            allowedLocationIds: resolvedLocationIds,
            createdByAdmin: admin.username,
          },
          ip_address: ipAddress,
          user_agent: userAgent,
        },
      });
    });

    revalidatePath("/admin/staff");
    success = true;
  } catch (err: any) {
    if (err?.message?.includes("NEXT_REDIRECT")) throw err;
    redirect(`/admin/staff?error=${encodeURIComponent(err.message || "Failed to create staff")}`);
  }

  if (success) {
    redirect("/admin/staff?success=Staff+account+created+successfully.");
  }
}
