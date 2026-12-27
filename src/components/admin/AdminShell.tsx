"use client";

import React from "react";
import { usePathname } from "next/navigation";
import Sidebar from "./Sidebar";
import AdminHeader from "./AdminHeader";
import SlideToast from "./SlideToast";
import ForbiddenCard from "./ForbiddenCard";
import { PageContainer } from "./ui";
import { useAdminLayout } from "./AdminLayoutContext";
import { getAdminRouteRule, hasAdminPermissionClient } from "@/lib/adminRbac";

export interface AdminShellProfile {
  name: string;
  role: string;
  username: string;
  permissions: string[];
  allowedLocationIds?: number[] | null;
}

export default function AdminShell({
  children,
  adminProfile = null,
}: {
  children: React.ReactNode;
  adminProfile?: AdminShellProfile | null;
}) {
  const pathname = usePathname();
  const { isCollapsed } = useAdminLayout();
  const isLoginPage = pathname === "/admin/login";

  if (isLoginPage) {
    return (
      <div className="auth-wrapper admin-panel-shell min-vh-100 px-2 d-flex align-items-center justify-content-center bg-light">
        {children}
      </div>
    );
  }

  const routeRule = getAdminRouteRule(pathname);
  const isRouteAllowed =
    !routeRule ||
    !adminProfile ||
    hasAdminPermissionClient(adminProfile, routeRule.permissions);

  return (
    <div className="page-layout admin-panel-shell" data-app-sidebar={isCollapsed ? "mini" : "full"}>
      <SlideToast />
      <AdminHeader adminProfile={adminProfile} />
      <Sidebar adminProfile={adminProfile} />
      <main className={`app-wrapper${isCollapsed ? " sidebar-collapsed" : ""}`}>
        {isRouteAllowed ? (
          children
        ) : (
          <PageContainer>
            <ForbiddenCard
              permissionRequired={routeRule?.permissions.join(" or ") || "superadmin"}
              moduleName={routeRule?.moduleName || "Operations Module"}
            />
          </PageContainer>
        )}
      </main>
    </div>
  );
}
