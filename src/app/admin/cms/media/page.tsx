import React from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import MediaManager from "@/components/admin/MediaManager";

export const dynamic = "force-dynamic";

export default async function AdminMediaPage() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    redirect("/admin/login");
  }

  if (
    !hasAdminPermission(admin, [
      ADMIN_PERMISSIONS.CONTENT_MANAGE,
      ADMIN_PERMISSIONS.FLEET_MANAGE,
    ])
  ) {
    redirect("/admin");
  }

  return <MediaManager />;
}
