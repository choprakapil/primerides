"use client";

import React, { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import AnnouncementBar from "@/components/AnnouncementBar";
import { ModalProvider } from "@/context/ModalContext";

export default function ConditionalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const prevPathnameRef = useRef<string | null>(null);
  const isDashboard = pathname.startsWith("/admin") || pathname.startsWith("/account");

  // Authoritative route-switch scroll reset: ensures switching pages always
  // opens at the top on both mobile and desktop (even with Suspense or modals),
  // without interfering with same-page anchor links.
  useEffect(() => {
    if (prevPathnameRef.current !== null && prevPathnameRef.current !== pathname) {
      if (typeof window !== "undefined") {
        document.body.style.overflow = "";
        if (!window.location.hash) {
          const scrollToTopInstant = () => {
            window.scrollTo({ top: 0, left: 0, behavior: "auto" });
            document.documentElement.scrollTop = 0;
            document.body.scrollTop = 0;
          };
          scrollToTopInstant();
          requestAnimationFrame(scrollToTopInstant);
        }
      }
    }
    prevPathnameRef.current = pathname;
  }, [pathname]);

  if (isDashboard) {
    return (
      <>
        {/* Nexlink CRM Google Fonts */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Instrument+Sans:ital,wght@0,400..700;1,400..700&display=swap"
          rel="stylesheet"
        />

        {/* Nexlink CRM Authoritative Stylesheets (FontAwesome 6.5.1 is loaded cleanly in RootLayout) */}
        <link rel="stylesheet" href="/nexlink/libs/flaticon/css/all/all.css" />
        <link rel="stylesheet" href="/nexlink/libs/lucide/lucide.css" />
        <link rel="stylesheet" href="/nexlink/css/styles.css" />

        {children}
      </>
    );
  }

  return (
    <ModalProvider>
      {/* Public Website Luxury Stylesheet Isolation */}
      <link rel="stylesheet" href="/assets/css/bootstrap.min.css" />
      <link rel="stylesheet" href="/assets/css/plugins.css" />
      <link rel="stylesheet" href="/assets/css/style.css" />
      <AnnouncementBar />
      <Navbar />
      <main className={`public-main ${pathname === "/" ? "homepage-main" : ""}`.trim()}>{children}</main>
      <Footer />
    </ModalProvider>
  );
}
