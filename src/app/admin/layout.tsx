import React from "react";
import { AdminLayoutProvider } from "@/components/admin/AdminLayoutContext";
import AdminShell from "@/components/admin/AdminShell";

export default function AdminRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <link rel="stylesheet" href="/nexlink/libs/fontawesome/css/all.min.css" />
      <link rel="stylesheet" href="/nexlink/libs/flaticon/css/uicons-regular-rounded.css" />
      <link rel="stylesheet" href="/nexlink/css/styles.css" />
      <AdminLayoutProvider>
        <AdminShell>{children}</AdminShell>
      </AdminLayoutProvider>
    </>
  );
}
