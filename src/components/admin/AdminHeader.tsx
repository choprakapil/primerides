"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAdminLayout } from "./AdminLayoutContext";
import {
  Search,
  ExternalLink,
  Bell,
  X,
  Menu,
} from "lucide-react";

/* ── Search route map ─────────────────────────────── */
const searchRoutes: Array<{ label: string; href: string; keywords: string[]; permissions?: string[] }> = [
  { label: "Dashboard",                  href: "/admin",                 keywords: ["dashboard", "home", "overview"] },
  { label: "Fleet Inventory",            href: "/admin/cars",            keywords: ["car", "fleet", "vehicle", "inventory", "categories"], permissions: ["fleet.manage"] },
  { label: "Rental Hubs",                href: "/admin/locations",       keywords: ["location", "hub", "branch", "city"], permissions: ["fleet.manage", "bookings.view", "content.manage"] },
  { label: "Reservations",               href: "/admin/bookings",        keywords: ["booking", "reservation", "trip", "handover"], permissions: ["bookings.view", "bookings.manage"] },
  { label: "Accounts & Reports",         href: "/admin/accounts",        keywords: ["account", "report", "revenue", "finance", "payment"], permissions: ["payments.view", "payments.manage", "bookings.view", "bookings.manage"] },
  { label: "Coupons & Offers",           href: "/admin/coupons",         keywords: ["coupon", "offer", "discount", "promo"], permissions: ["coupons.view", "coupons.manage", "pricing.manage"] },
  { label: "Customers",                  href: "/admin/customers",       keywords: ["customer", "member", "user"], permissions: ["customers.view", "bookings.view", "bookings.manage"] },
  { label: "KYC Documents",              href: "/admin/documents",       keywords: ["kyc", "document", "identity", "license"], permissions: ["documents.manage", "bookings.view"] },
  { label: "Leads & CRM",                href: "/admin/leads",           keywords: ["lead", "crm", "contact", "enquiry"], permissions: ["leads.manage"] },
  { label: "Media Library",              href: "/admin/cms/media",       keywords: ["media", "image", "upload", "gallery"], permissions: ["content.manage", "fleet.manage"] },
  { label: "Homepage CMS",               href: "/admin/cms/homepage",    keywords: ["cms", "homepage", "hero", "banner"], permissions: ["content.manage"] },
  { label: "Header & Navigation CMS",    href: "/admin/cms/header",      keywords: ["header", "menu", "logo", "navbar"], permissions: ["content.manage"] },
  { label: "Footer CMS",                 href: "/admin/cms/footer",      keywords: ["footer", "links", "cms"], permissions: ["content.manage"] },
  { label: "About Page CMS",             href: "/admin/cms/about",       keywords: ["about", "mission", "vision", "cms"], permissions: ["content.manage"] },
  { label: "Contact Page CMS",           href: "/admin/cms/contact",     keywords: ["contact", "support", "cms"], permissions: ["content.manage"] },
  { label: "FAQs & Knowledge Base",      href: "/admin/cms/faqs",        keywords: ["faq", "question", "cms"], permissions: ["content.manage"] },
  { label: "Blogs & Journal",            href: "/admin/cms/blogs",       keywords: ["blog", "article", "journal", "cms"], permissions: ["content.manage"] },
  { label: "Policies & Legal",           href: "/admin/cms/policies",    keywords: ["policy", "terms", "privacy", "legal"], permissions: ["content.manage"] },
  { label: "SEO Metadata Manager",       href: "/admin/cms/seo",         keywords: ["seo", "meta", "canonical", "title"], permissions: ["content.manage"] },
  { label: "Testimonials & Reviews",     href: "/admin/testimonials",    keywords: ["testimonial", "review", "rating"], permissions: ["content.manage"] },
  { label: "Notifications & WhatsApp",   href: "/admin/notifications",   keywords: ["notification", "whatsapp", "veblika", "sms", "otp"], permissions: ["content.manage", "admins.manage"] },
  { label: "Staff & RBAC",               href: "/admin/staff",           keywords: ["staff", "rbac", "role", "permission"], permissions: ["admins.manage"] },
  { label: "Site Settings",              href: "/admin/settings",        keywords: ["setting", "config", "gst", "tax", "payment"], permissions: ["admins.manage"] },
  { label: "Audit Activity",             href: "/admin/audit",           keywords: ["audit", "log", "activity", "history"], permissions: ["audit.view", "admins.manage"] },
];

interface AdminHeaderProps {
  adminProfile?: {
    name: string;
    role: string;
    username: string;
    permissions?: string[];
  } | null;
}

export default function AdminHeader({ adminProfile }: AdminHeaderProps) {
  const router = useRouter();
  const displayName = adminProfile?.name || "Operations Staff";
  const displayRole =
    adminProfile?.role === "superadmin"
      ? "Superadmin"
      : adminProfile?.role
      ? `${adminProfile.role.charAt(0).toUpperCase()}${adminProfile.role.slice(1)}`
      : "Admin";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("") || "OP";
  const { toggleMobileDrawer, isMobileDrawerOpen } = useAdminLayout();
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  // Filter results strictly against caller permissions
  const isRouteAllowed = (perms?: string[]) => {
    if (!adminProfile) return false;
    if (adminProfile.role === "superadmin" || adminProfile.permissions?.includes("*")) return true;
    if (!perms || perms.length === 0) return true;
    return perms.some((p) => adminProfile.permissions?.includes(p));
  };

  const filteredResults = searchQuery.trim().length > 0
    ? searchRoutes.filter((r) => {
        if (!isRouteAllowed(r.permissions)) return false;
        const q = searchQuery.toLowerCase();
        return r.label.toLowerCase().includes(q) ||
          r.keywords.some((k) => k.includes(q));
      })
    : [];

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleSearchNav = (href: string) => {
    setSearchQuery("");
    setIsSearchFocused(false);
    router.push(href);
  };

  return (
    <header className="topbar">
      <div className="topbar-inner">
        {/* ── Left: Mobile Drawer Toggle & Search ─────── */}
        <div className="topbar-start">
          <button
            type="button"
            onClick={toggleMobileDrawer}
            className="topbar-menu-btn d-xl-none"
            aria-label={isMobileDrawerOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={isMobileDrawerOpen}
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="topbar-search" ref={searchRef}>
            <Search className="topbar-search-icon" />
            <input
              id="admin-global-search"
              name="admin-global-search"
              type="text"
              autoComplete="off"
              className="topbar-search-input"
              placeholder="Search pages, fleet, bookings..."
              aria-label="Search operations, reservations, and fleet"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setIsSearchFocused(true)}
            />
            {searchQuery && (
              <button
                type="button"
                className="topbar-search-clear"
                onClick={() => { setSearchQuery(""); }}
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {/* Dropdown */}
            {isSearchFocused && filteredResults.length > 0 && (
              <div className="topbar-search-dropdown">
                {filteredResults.map((r) => (
                  <button
                    key={r.href}
                    type="button"
                    className="topbar-search-result"
                    onClick={() => handleSearchNav(r.href)}
                  >
                    <Search className="w-3.5 h-3.5 text-muted flex-shrink-0" />
                    <span>{r.label}</span>
                  </button>
                ))}
              </div>
            )}
            {isSearchFocused && searchQuery.trim().length > 0 && filteredResults.length === 0 && (
              <div className="topbar-search-dropdown">
                <div className="topbar-search-empty">No results for &ldquo;{searchQuery}&rdquo;</div>
              </div>
            )}
          </div>
        </div>

        {/* ── Right: Actions ────────────────────────── */}
        <div className="topbar-end">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="topbar-btn"
          >
            <ExternalLink className="w-4 h-4" />
            <span className="d-none d-sm-inline">Live Website</span>
          </a>

          <div className="topbar-divider" />

          <div className="topbar-profile">
            <div className="topbar-profile-text">
              <span className="topbar-profile-name">{displayName}</span>
              <span className="topbar-profile-role">{displayRole}</span>
            </div>
            <div className="topbar-avatar">{initials}</div>
          </div>
        </div>
      </div>
    </header>
  );
}
