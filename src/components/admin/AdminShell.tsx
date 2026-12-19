"use client";

import React from "react";
import { usePathname } from "next/navigation";
import Sidebar from "./Sidebar";
import AdminHeader from "./AdminHeader";
import SlideToast from "./SlideToast";
import { useAdminLayout } from "./AdminLayoutContext";

export interface AdminShellProfile {
  name: string;
  role: string;
  username: string;
  permissions: string[];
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

  return (
    <div className="page-layout admin-panel-shell" data-app-sidebar={isCollapsed ? "mini" : "full"}>
      <SlideToast />
      <AdminHeader adminProfile={adminProfile} />
      <Sidebar adminProfile={adminProfile} />
      <main className={`app-wrapper${isCollapsed ? " sidebar-collapsed" : ""}`}>
          {children}
      </main>
    </div>
  );
}
