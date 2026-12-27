export const ADMIN_PERMISSIONS = {
  FLEET_MANAGE: "fleet.manage",
  BOOKINGS_MANAGE: "bookings.manage",
  BOOKINGS_VIEW: "bookings.view",
  DOCUMENTS_MANAGE: "documents.manage",
  LEADS_MANAGE: "leads.manage",
  CONTENT_MANAGE: "content.manage",
  PRICING_MANAGE: "pricing.manage",
  ADMINS_MANAGE: "admins.manage",
  CUSTOMERS_VIEW: "customers.view",
  PAYMENTS_VIEW: "payments.view",
  PAYMENTS_MANAGE: "payments.manage",
  COUPONS_VIEW: "coupons.view",
  COUPONS_MANAGE: "coupons.manage",
  AUDIT_VIEW: "audit.view",
} as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[keyof typeof ADMIN_PERMISSIONS];

export const ALL_PERMISSIONS: {
  key: AdminPermission;
  label: string;
  description: string;
  group: string;
}[] = [
  {
    key: ADMIN_PERMISSIONS.FLEET_MANAGE,
    label: "Fleet Management",
    description: "Create, edit, and delete vehicles, specs, hubs, and availability",
    group: "Fleet & Hubs",
  },
  {
    key: ADMIN_PERMISSIONS.PRICING_MANAGE,
    label: "Pricing & Tariffs",
    description: "Modify daily rates, monthly packages, and security deposit settings",
    group: "Fleet & Hubs",
  },
  {
    key: ADMIN_PERMISSIONS.BOOKINGS_VIEW,
    label: "Bookings Read-Only",
    description: "View reservations, customer itineraries, and trip details without editing",
    group: "Reservations & Handover",
  },
  {
    key: ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
    label: "Bookings Management",
    description: "Confirm, record handovers, add extra charges, cancel, and modify reservations",
    group: "Reservations & Handover",
  },
  {
    key: ADMIN_PERMISSIONS.PAYMENTS_VIEW,
    label: "Accounts & Financial Reports",
    description: "View payment ledger, revenue analytics, cash/POS collections, and mode reports",
    group: "Accounts, Payments & Coupons",
  },
  {
    key: ADMIN_PERMISSIONS.PAYMENTS_MANAGE,
    label: "Payments & Accounting Operations",
    description: "Issue refunds, verify UTRs, record offline settlements, and reconcile ledger",
    group: "Accounts, Payments & Coupons",
  },
  {
    key: ADMIN_PERMISSIONS.COUPONS_VIEW,
    label: "Coupons & Offers (View)",
    description: "View promotional coupons, discounts, usage limits, and redemption stats",
    group: "Accounts, Payments & Coupons",
  },
  {
    key: ADMIN_PERMISSIONS.COUPONS_MANAGE,
    label: "Coupons & Discounts (Manage)",
    description: "Create, edit, toggle active status, and retire promo coupon codes",
    group: "Accounts, Payments & Coupons",
  },
  {
    key: ADMIN_PERMISSIONS.CUSTOMERS_VIEW,
    label: "Customers & Directory",
    description: "View registered customer profiles, contact info, and booking history",
    group: "Customers, KYC & Leads",
  },
  {
    key: ADMIN_PERMISSIONS.DOCUMENTS_MANAGE,
    label: "KYC & Identity Documents",
    description: "Review, verify, and reject customer driving licenses, Aadhaar, and passports",
    group: "Customers, KYC & Leads",
  },
  {
    key: ADMIN_PERMISSIONS.LEADS_MANAGE,
    label: "Inquiries & Leads",
    description: "Manage contact inquiries, callback requests, and corporate CRM leads",
    group: "Customers, KYC & Leads",
  },
  {
    key: ADMIN_PERMISSIONS.CONTENT_MANAGE,
    label: "Content, SEO & Notifications",
    description: "Manage homepage/CMS, blogs, FAQs, reviews, policies, SEO, and WhatsApp/Push",
    group: "CMS & Governance",
  },
  {
    key: ADMIN_PERMISSIONS.AUDIT_VIEW,
    label: "Audit Activity & Live Logs",
    description: "Inspect immutable audit trails, payment captures, and forensic event logs",
    group: "CMS & Governance",
  },
  {
    key: ADMIN_PERMISSIONS.ADMINS_MANAGE,
    label: "Staff & RBAC Administration",
    description: "Create staff accounts, assign permissions/hubs, and manage site settings",
    group: "CMS & Governance",
  },
];

export const STAFF_ROLE_PRESETS: {
  id: string;
  label: string;
  description: string;
  permissions: AdminPermission[];
}[] = [
  {
    id: "hub_manager",
    label: "Hub Operations Manager",
    description: "Manage assigned hub fleet, bookings, handovers, KYC, payments & leads",
    permissions: [
      ADMIN_PERMISSIONS.FLEET_MANAGE,
      ADMIN_PERMISSIONS.BOOKINGS_VIEW,
      ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
      ADMIN_PERMISSIONS.CUSTOMERS_VIEW,
      ADMIN_PERMISSIONS.DOCUMENTS_MANAGE,
      ADMIN_PERMISSIONS.PAYMENTS_VIEW,
      ADMIN_PERMISSIONS.PAYMENTS_MANAGE,
      ADMIN_PERMISSIONS.LEADS_MANAGE,
    ],
  },
  {
    id: "desk_executive",
    label: "Handover & Desk Staff",
    description: "View reservations, process handovers, verify KYC documents, view fleet",
    permissions: [
      ADMIN_PERMISSIONS.BOOKINGS_VIEW,
      ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
      ADMIN_PERMISSIONS.DOCUMENTS_MANAGE,
      ADMIN_PERMISSIONS.CUSTOMERS_VIEW,
    ],
  },
  {
    id: "finance_accounts",
    label: "Finance & Accounts",
    description: "Full access to accounts ledger, UTR verification, refunds, coupons & bookings view",
    permissions: [
      ADMIN_PERMISSIONS.PAYMENTS_VIEW,
      ADMIN_PERMISSIONS.PAYMENTS_MANAGE,
      ADMIN_PERMISSIONS.COUPONS_VIEW,
      ADMIN_PERMISSIONS.COUPONS_MANAGE,
      ADMIN_PERMISSIONS.BOOKINGS_VIEW,
      ADMIN_PERMISSIONS.CUSTOMERS_VIEW,
    ],
  },
  {
    id: "content_seo",
    label: "Content & Notifications",
    description: "Manage website CMS, SEO, blogs, FAQs, reviews, WhatsApp & mobile push",
    permissions: [
      ADMIN_PERMISSIONS.CONTENT_MANAGE,
      ADMIN_PERMISSIONS.LEADS_MANAGE,
    ],
  },
];

export const ADMIN_ROUTE_PERMISSION_RULES: Array<{
  prefix: string;
  exact?: boolean;
  permissions: AdminPermission[];
  moduleName: string;
}> = [
  { prefix: "/admin", exact: true, permissions: [], moduleName: "Executive Dashboard" },
  { prefix: "/admin/cars", permissions: [ADMIN_PERMISSIONS.FLEET_MANAGE], moduleName: "Fleet & Luxury Vehicles" },
  {
    prefix: "/admin/locations",
    permissions: [ADMIN_PERMISSIONS.FLEET_MANAGE, ADMIN_PERMISSIONS.BOOKINGS_VIEW, ADMIN_PERMISSIONS.CONTENT_MANAGE],
    moduleName: "Rental Hubs",
  },
  {
    prefix: "/admin/bookings",
    permissions: [ADMIN_PERMISSIONS.BOOKINGS_VIEW, ADMIN_PERMISSIONS.BOOKINGS_MANAGE],
    moduleName: "Reservations & Bookings",
  },
  {
    prefix: "/admin/accounts",
    permissions: [
      ADMIN_PERMISSIONS.PAYMENTS_VIEW,
      ADMIN_PERMISSIONS.PAYMENTS_MANAGE,
      ADMIN_PERMISSIONS.BOOKINGS_VIEW,
      ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
    ],
    moduleName: "Accounts & Reports",
  },
  {
    prefix: "/admin/coupons",
    permissions: [ADMIN_PERMISSIONS.COUPONS_VIEW, ADMIN_PERMISSIONS.COUPONS_MANAGE, ADMIN_PERMISSIONS.PRICING_MANAGE],
    moduleName: "Coupons & Offers",
  },
  {
    prefix: "/admin/customers",
    permissions: [ADMIN_PERMISSIONS.CUSTOMERS_VIEW, ADMIN_PERMISSIONS.BOOKINGS_VIEW, ADMIN_PERMISSIONS.BOOKINGS_MANAGE],
    moduleName: "Customer Directory",
  },
  {
    prefix: "/admin/documents",
    permissions: [ADMIN_PERMISSIONS.DOCUMENTS_MANAGE, ADMIN_PERMISSIONS.BOOKINGS_VIEW],
    moduleName: "KYC Documents",
  },
  { prefix: "/admin/leads", permissions: [ADMIN_PERMISSIONS.LEADS_MANAGE], moduleName: "Leads & CRM" },
  {
    prefix: "/admin/cms/media",
    permissions: [ADMIN_PERMISSIONS.CONTENT_MANAGE, ADMIN_PERMISSIONS.FLEET_MANAGE],
    moduleName: "Media Library",
  },
  { prefix: "/admin/cms", permissions: [ADMIN_PERMISSIONS.CONTENT_MANAGE], moduleName: "CMS & Content" },
  { prefix: "/admin/testimonials", permissions: [ADMIN_PERMISSIONS.CONTENT_MANAGE], moduleName: "Customer Reviews" },
  {
    prefix: "/admin/notifications",
    permissions: [ADMIN_PERMISSIONS.CONTENT_MANAGE, ADMIN_PERMISSIONS.ADMINS_MANAGE],
    moduleName: "Notifications & WhatsApp",
  },
  { prefix: "/admin/staff", permissions: [ADMIN_PERMISSIONS.ADMINS_MANAGE], moduleName: "Staff & RBAC" },
  { prefix: "/admin/settings", permissions: [ADMIN_PERMISSIONS.ADMINS_MANAGE], moduleName: "Site Settings" },
  {
    prefix: "/admin/audit",
    permissions: [ADMIN_PERMISSIONS.AUDIT_VIEW, ADMIN_PERMISSIONS.ADMINS_MANAGE],
    moduleName: "Audit Activity",
  },
];

export function getAdminRouteRule(pathname: string) {
  const clean = pathname.split("?")[0].replace(/\/+$/, "") || "/admin";
  for (const rule of ADMIN_ROUTE_PERMISSION_RULES) {
    if (rule.exact) {
      if (clean === rule.prefix) return rule;
    } else if (clean === rule.prefix || clean.startsWith(`${rule.prefix}/`)) {
      return rule;
    }
  }
  return null;
}

export function normalizeAllowedLocationIds(raw: unknown, role?: string): number[] | null {
  if (role === "superadmin") return null;
  if (raw === null || raw === undefined) return null;
  let arr: unknown = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === "null") return null;
    try {
      arr = JSON.parse(trimmed);
    } catch {
      arr = trimmed.split(",").map((s) => s.trim());
    }
  }
  if (!Array.isArray(arr)) return null;
  const nums = Array.from(
    new Set(
      arr
        .map((v) => Number(v))
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  ).sort((a, b) => a - b);
  return nums;
}

export function hasAdminPermissionClient(
  profile: { role: string; permissions?: string[] } | null | undefined,
  required?: string[] | string
): boolean {
  if (!profile) return false;
  if (profile.role === "superadmin") return true;
  const userPerms = Array.isArray(profile.permissions) ? profile.permissions : [];
  if (userPerms.includes("*")) return true;
  if (!required || (Array.isArray(required) && required.length === 0)) return true;
  if (Array.isArray(required)) {
    return required.some((p) => userPerms.includes(p));
  }
  return userPerms.includes(required);
}
