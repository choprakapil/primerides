import React from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import ForbiddenCard from "@/components/admin/ForbiddenCard";
import { PageContainer } from "@/components/admin/ui";

/**
 * WS4-S6: settings workspace requires admins.manage (matches its API).
 */
export default async function AdminSettingsLayout({ children }: { children: React.ReactNode }) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    redirect("/admin/login");
  }
  if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.ADMINS_MANAGE)) {
    return (
      <PageContainer>
        <ForbiddenCard permissionRequired="admins.manage" moduleName="Settings" />
      </PageContainer>
    );
  }
  return <>{children}</>;
}
