import React from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import ForbiddenCard from "@/components/admin/ForbiddenCard";
import { PageContainer } from "@/components/admin/ui";

/**
 * WS4-S6: all CMS pages require content.manage (server-side, before any
 * page/content render). APIs already enforce the same key (defense in depth).
 */
export default async function AdminCmsLayout({ children }: { children: React.ReactNode }) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    redirect("/admin/login");
  }
  if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
    return (
      <PageContainer>
        <ForbiddenCard permissionRequired="content.manage" moduleName="CMS & Content" />
      </PageContainer>
    );
  }
  return <>{children}</>;
}
