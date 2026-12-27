import React from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import ForbiddenCard from "@/components/admin/ForbiddenCard";
import { PageContainer } from "@/components/admin/ui";

/**
 * WS4-S6: notifications workspace requires content.manage or admins.manage (matches its API & Sidebar).
 */
export default async function AdminNotificationsLayout({ children }: { children: React.ReactNode }) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    redirect("/admin/login");
  }
  if (
    !hasAdminPermission(admin, [
      ADMIN_PERMISSIONS.CONTENT_MANAGE,
      ADMIN_PERMISSIONS.ADMINS_MANAGE,
    ])
  ) {
    return (
      <PageContainer>
        <ForbiddenCard permissionRequired="content.manage or admins.manage" moduleName="Notifications" />
      </PageContainer>
    );
  }
  return <>{children}</>;
}
