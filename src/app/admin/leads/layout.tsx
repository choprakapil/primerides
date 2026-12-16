import React from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import ForbiddenCard from "@/components/admin/ForbiddenCard";
import { PageContainer } from "@/components/admin/ui";

/**
 * WS4-S6: leads workspace requires leads.manage (server-side; matches API).
 */
export default async function AdminLeadsLayout({ children }: { children: React.ReactNode }) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    redirect("/admin/login");
  }
  if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.LEADS_MANAGE)) {
    return (
      <PageContainer>
        <ForbiddenCard permissionRequired="leads.manage" moduleName="Leads & CRM" />
      </PageContainer>
    );
  }
  return <>{children}</>;
}
