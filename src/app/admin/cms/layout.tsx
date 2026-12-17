import React from "react";
import { redirect } from "next/navigation";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import ForbiddenCard from "@/components/admin/ForbiddenCard";
import { PageContainer } from "@/components/admin/ui";

/**
 * WS4-S6: all CMS pages require content.manage (server-side, before any
 * page/content render). Media Library (/admin/cms/media) additionally permits
 * fleet.manage so vehicle editors can access fleet imagery without opening full CMS.
 */
export default async function AdminCmsLayout({ children }: { children: React.ReactNode }) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    redirect("/admin/login");
  }

  let currentPath = "";
  try {
    const { headers } = await import("next/headers");
    const headerList = await headers();
    currentPath = headerList.get("x-admin-pathname") || "";
  } catch {
    currentPath = "";
  }

  const isMediaRoute =
    currentPath === "/admin/cms/media" || currentPath.startsWith("/admin/cms/media/");

  const allowed = isMediaRoute
    ? hasAdminPermission(admin, [ADMIN_PERMISSIONS.CONTENT_MANAGE, ADMIN_PERMISSIONS.FLEET_MANAGE])
    : hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE);

  if (!allowed) {
    return (
      <PageContainer>
        <ForbiddenCard
          permissionRequired={isMediaRoute ? "content.manage or fleet.manage" : "content.manage"}
          moduleName="CMS & Content"
        />
      </PageContainer>
    );
  }
  return <>{children}</>;
}
