import React from "react";
import { AdminLayoutProvider } from "@/components/admin/AdminLayoutContext";
import AdminShell from "@/components/admin/AdminShell";
import { getCurrentAdmin } from "@/server/auth/rbac";

export default async function AdminRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await getCurrentAdmin().catch(() => null);
  const adminProfile = admin
    ? {
        name: admin.name || admin.username || "Administrator",
        role: admin.role || "staff",
        username: admin.username || "",
        permissions: Array.isArray(admin.permissions) ? admin.permissions : [],
        allowedLocationIds: admin.allowedLocationIds ?? null,
      }
    : null;

  return (
    <AdminLayoutProvider>
      <AdminShell adminProfile={adminProfile}>{children}</AdminShell>
    </AdminLayoutProvider>
  );
}
