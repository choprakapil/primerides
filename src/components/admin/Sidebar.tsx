"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAdminLayout } from "./AdminLayoutContext";
import {
  LayoutDashboard,
  Car,
  MapPin,
  CalendarCheck,
  Receipt,
  BadgePercent,
  Users,
  UserCheck,
  IdCard,
  ShieldCheck,
  MessageSquare,
  Globe,
  Settings,
  Bell,
  History,
  ChevronRight,
  LogOut,
  ChevronLeft,
  ChevronDown,
} from "lucide-react";

interface NavChild {
  name: string;
  href: string;
  permissions?: string[];
}

interface NavItem {
  name: string;
  href: string;
  domain: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  iconColor: string;
  permissions?: string[];
  children?: NavChild[];
}

const navItems: NavItem[] = [
  { name: "Dashboard",            href: "/admin",              domain: "dashboard", icon: LayoutDashboard, iconBg: "bg-amber-100",   iconColor: "text-amber-800",   permissions: [] },
  { name: "Fleet Inventory",      href: "/admin/cars",         domain: "fleet",     icon: Car,             iconBg: "bg-emerald-100", iconColor: "text-emerald-600", permissions: ["fleet.manage"] },
  { name: "Chauffeurs & Drivers", href: "/admin/drivers",      domain: "drivers",   icon: IdCard,          iconBg: "bg-amber-100",   iconColor: "text-amber-700",   permissions: ["fleet.manage", "bookings.manage", "bookings.view"] },
  { name: "Rental Hubs",          href: "/admin/locations",    domain: "locations", icon: MapPin,          iconBg: "bg-sky-100",     iconColor: "text-sky-600",     permissions: ["fleet.manage", "bookings.view"] },
  { name: "Reservations",         href: "/admin/bookings",     domain: "bookings",  icon: CalendarCheck,   iconBg: "bg-rose-100",    iconColor: "text-rose-600",    permissions: ["bookings.view", "bookings.manage"] },
  { name: "Accounts & Reports",   href: "/admin/accounts",     domain: "accounts",  icon: Receipt,         iconBg: "bg-amber-100",   iconColor: "text-amber-600",   permissions: ["payments.view", "payments.manage", "bookings.view", "bookings.manage"] },
  { name: "Coupons & Offers",     href: "/admin/coupons",      domain: "coupons",   icon: BadgePercent,    iconBg: "bg-orange-100",  iconColor: "text-orange-700",  permissions: ["coupons.view", "coupons.manage", "pricing.manage"] },
  { name: "Customers",            href: "/admin/customers",    domain: "customers", icon: Users,           iconBg: "bg-sky-100",     iconColor: "text-sky-700",     permissions: ["customers.view", "customers.manage"] },
  { name: "KYC Documents",        href: "/admin/documents",    domain: "kyc",       icon: ShieldCheck,     iconBg: "bg-teal-100",    iconColor: "text-teal-600",    permissions: ["documents.manage"] },
  { name: "Leads & CRM",          href: "/admin/leads",        domain: "leads",     icon: MessageSquare,   iconBg: "bg-cyan-100",    iconColor: "text-cyan-600",    permissions: ["leads.manage"] },
  {
    name: "CMS & Content", href: "/admin/cms/homepage", domain: "cms", icon: Globe, iconBg: "bg-pink-100", iconColor: "text-pink-600", permissions: ["content.manage"],
    children: [
      { name: "Header & Navigation",    href: "/admin/cms/header",     permissions: ["content.manage"] },
      { name: "Homepage & Hero",        href: "/admin/cms/homepage",   permissions: ["content.manage"] },
      { name: "About PrimeRides",       href: "/admin/cms/about",      permissions: ["content.manage"] },
      { name: "Fleet Showcase",         href: "/admin/cms/fleet",      permissions: ["content.manage"] },
      { name: "Travel Articles & Blogs",href: "/admin/cms/blogs",      permissions: ["content.manage"] },
      { name: "FAQs & Knowledge",       href: "/admin/cms/faqs",       permissions: ["content.manage"] },
      { name: "Customer Reviews",       href: "/admin/testimonials",   permissions: ["content.manage"] },
      { name: "Page SEO & Meta Tags",   href: "/admin/cms/seo",        permissions: ["content.manage"] },
      { name: "Terms & Policies",       href: "/admin/cms/policies",   permissions: ["content.manage"] },
      { name: "Contact & Concierge",    href: "/admin/cms/contact",    permissions: ["content.manage"] },
      { name: "Footer & Legal Strip",   href: "/admin/cms/footer",     permissions: ["content.manage"] },
      { name: "Media Library",          href: "/admin/cms/media",      permissions: ["content.manage", "fleet.manage"] },
    ],
  },
  { name: "Staff & RBAC",       href: "/admin/staff",         domain: "staff",         icon: UserCheck, iconBg: "bg-amber-100",   iconColor: "text-amber-700",   permissions: ["admins.manage"] },
  { name: "Notifications & WA", href: "/admin/notifications", domain: "notifications", icon: Bell,      iconBg: "bg-emerald-100", iconColor: "text-emerald-700", permissions: ["content.manage"] },
  { name: "Site Settings",      href: "/admin/settings",      domain: "settings",      icon: Settings,  iconBg: "bg-slate-100",   iconColor: "text-slate-600",   permissions: ["admins.manage"] },
  { name: "Audit Activity",     href: "/admin/audit",         domain: "audit",         icon: History,   iconBg: "bg-orange-100",  iconColor: "text-orange-600",  permissions: ["audit.view"] },
];

interface SidebarAdminProfile {
  role: string;
  permissions: string[];
}

function hasAnyPerm(profile: SidebarAdminProfile | null | undefined, required?: string[]): boolean {
  if (!profile) return true;
  if (profile.role === "superadmin" || profile.permissions.includes("*")) return true;
  if (!required || required.length === 0) return true;
  return required.some((p) => profile.permissions.includes(p));
}

export default function Sidebar({ adminProfile = null }: { adminProfile?: SidebarAdminProfile | null }) {
  const pathname = usePathname();
  const { isCollapsed, toggleCollapse, isMobileDrawerOpen, toggleMobileDrawer } = useAdminLayout();
  const closeMobileDrawer = () => { if (isMobileDrawerOpen) toggleMobileDrawer(); };

  const visibleNavItems = navItems
    .map((item) => {
      if (item.children?.length) {
        const allowedChildren = item.children.filter((c) =>
          hasAnyPerm(adminProfile, c.permissions ?? item.permissions)
        );
        if (allowedChildren.length === 0) return null;
        return { ...item, children: allowedChildren };
      }
      return hasAnyPerm(adminProfile, item.permissions) ? item : null;
    })
    .filter((x): x is NavItem => x !== null);

  const [openSubmenu, setOpenSubmenu] = useState<string | null>(
    pathname.startsWith("/admin/cms") ||
      pathname.startsWith("/admin/locations") ||
      pathname.startsWith("/admin/testimonials")
      ? "cms"
      : null
  );

  const toggleSubmenu = (domain: string, e: React.MouseEvent) => {
    e.preventDefault();
    if (isCollapsed && !isMobileDrawerOpen) return;
    setOpenSubmenu(openSubmenu === domain ? null : domain);
  };

  return (
    <>
      {/* Mobile Backdrop (above topbar z-150, below sidebar z-200) */}
      {isMobileDrawerOpen && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 bg-dark bg-opacity-50 d-xl-none"
          style={{ zIndex: 195 }}
          onClick={closeMobileDrawer}
        />
      )}

      <aside
        id="appMenubar"
        className={`admin-sidebar ${isMobileDrawerOpen ? "open" : ""} ${isCollapsed ? "collapsed" : ""}`}
      >
        {/* ── Brand / Logo ─────────────────────────────── */}
        <div className="sidebar-brand">
          <Link
            href="/admin"
            className="sidebar-brand-logo"
            onClick={closeMobileDrawer}
          >
            <div
              className="sidebar-brand-icon rounded-3 d-flex align-items-center justify-content-center shrink-0 overflow-hidden"
              style={{
                width: "34px",
                height: "34px",
                background: "#090e1a",
                border: "1px solid rgba(197, 155, 39, 0.45)",
                padding: "3px",
              }}
            >
              <img
                src="/assets/img/PRLogo.png"
                alt="PrimeRides"
                className="w-100 h-100 object-contain"
              />
            </div>
            <div className="sidebar-brand-text">
              <span className="sidebar-brand-name">PrimeRides</span>
              <span className="sidebar-brand-sub">OPERATIONS</span>
            </div>
          </Link>

          {/* Collapse toggle — desktop only */}
          <button
            className="sidebar-collapse-btn d-none d-xl-flex"
            onClick={toggleCollapse}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label="Toggle sidebar"
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* ── Section Label ─────────────────────────────── */}
        {!isCollapsed && (
          <div className="sidebar-section-label">Operations Workspace</div>
        )}

        {/* ── Nav Items ─────────────────────────────────── */}
        <nav className="sidebar-nav">
          <ul className="sidebar-menu">
            {visibleNavItems.map((item) => {
              const isActive =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname.startsWith(item.href);
              const hasChildren = !!item.children?.length;
              const isSubmenuOpen = openSubmenu === item.domain;
              const Icon = item.icon;

              return (
                <li key={item.name} className={`sidebar-item ${isSubmenuOpen ? "open" : ""}`}>
                  {hasChildren ? (
                    <a
                      href="#"
                      className={`sidebar-link ${isActive ? "active" : ""}`}
                      onClick={(e) => toggleSubmenu(item.domain, e)}
                      title={isCollapsed ? item.name : undefined}
                    >
                      <span className={`sidebar-icon ${item.iconBg} ${item.iconColor}`}>
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="sidebar-link-text">{item.name}</span>
                      <ChevronDown
                        className={`sidebar-chevron ${isSubmenuOpen ? "rotated" : ""}`}
                      />
                    </a>
                  ) : (
                    <Link
                      href={item.href}
                      className={`sidebar-link ${isActive ? "active" : ""}`}
                      onClick={closeMobileDrawer}
                      title={isCollapsed ? item.name : undefined}
                    >
                      <span className={`sidebar-icon ${item.iconBg} ${item.iconColor}`}>
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="sidebar-link-text">{item.name}</span>
                    </Link>
                  )}

                  {/* Submenu */}
                  {hasChildren && (!isCollapsed || isMobileDrawerOpen) && (
                    <ul className={`sidebar-submenu ${isSubmenuOpen ? "open" : ""}`}>
                      {item.children!.map((child) => {
                        const childActive = pathname === child.href;
                        return (
                          <li key={child.name}>
                            <Link
                              href={child.href}
                              className={`sidebar-sublink ${childActive ? "active" : ""}`}
                              onClick={closeMobileDrawer}
                            >
                              <span className="sidebar-sublink-dot" />
                              {child.name}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        {/* ── Footer / Sign Out ─────────────────────────── */}
        <div className="sidebar-footer">
          <form action="/admin/api/auth/logout" method="POST" className="w-100 m-0">
            <button
              type="submit"
              className="sidebar-logout-btn w-100 d-flex align-items-center justify-content-center gap-2 py-2 px-3 text-muted hover:text-danger rounded-3 border-0 bg-transparent text-xs font-medium"
              title="Sign Out of Admin Console"
            >
              <LogOut className="w-4 h-4" />
              {!isCollapsed && <span>Sign Out</span>}
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
