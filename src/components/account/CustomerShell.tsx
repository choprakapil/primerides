"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import CustomerHeader from "./CustomerHeader";
import CustomerSidebar from "./CustomerSidebar";

interface CustomerShellProps {
  children: React.ReactNode;
  customer?: {
    id: number;
    fullName: string;
    phone: string;
    email?: string | null;
    avatarUrl?: string | null;
    isVerified?: boolean;
  } | null;
}

const AUTH_PATHS = [
  "/account/login",
  "/account/register",
  "/account/forgot-password",
  "/account/reset-password",
];

export default function CustomerShell({ children, customer }: CustomerShellProps) {
  const pathname = usePathname();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const isAuthPage = AUTH_PATHS.some(
    (authPath) => pathname === authPath || pathname.startsWith(`${authPath}/`)
  );

  useEffect(() => {
    if (!isSidebarOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsSidebarOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSidebarOpen]);

  // Clean standalone guest shell for login / register / password-recovery routes
  if (isAuthPage) {
    return (
      <div className="min-vh-100 w-100" style={{ backgroundColor: "#f7f5f0" }}>
        {children}
      </div>
    );
  }

  return (
    <div className="page-layout customer-portal-layout">
      <CustomerHeader
        customer={customer}
        isSidebarOpen={isSidebarOpen}
          onToggleSidebar={() => setIsSidebarOpen((open) => !open)}
      />
      <CustomerSidebar
        customer={customer}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />
      <main className="app-wrapper customer-portal-content">
        <div className="container-fluid">
          {children}
        </div>
      </main>
    </div>
  );
}
