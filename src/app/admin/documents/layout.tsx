import React from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import ForbiddenCard from "@/components/admin/ForbiddenCard";
import { PageContainer } from "@/components/admin/ui";

/**
 * WS4-S6: KYC documents workspace requires documents.manage (server-side).
 */
export default async function AdminDocumentsLayout({ children }: { children: React.ReactNode }) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    redirect("/admin/login");
  }
  if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.DOCUMENTS_MANAGE)) {
    return (
      <PageContainer>
        <ForbiddenCard permissionRequired="documents.manage" moduleName="KYC Documents" />
      </PageContainer>
    );
  }
  return <>{children}</>;
}
