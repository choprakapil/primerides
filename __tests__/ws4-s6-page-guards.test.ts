import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * WS4 S6 — admin page-level authorization (server-side).
 * Mocked session resolver (real hasAdminPermission) + mocked Prisma.
 * Layouts/pages are invoked directly as async server components; returned
 * React elements are inspected without rendering (no DOM needed).
 */
const mocks = vi.hoisted(() => ({
  getCurrentAdmin: vi.fn(),
  auditFindMany: vi.fn(async () => []),
  auditCount: vi.fn(async () => 0),
  faqFindMany: vi.fn(async () => []),
  blogFindMany: vi.fn(async () => []),
  leadCount: vi.fn(async () => 0),
}));

vi.mock("@/server/db/client", () => ({
  prisma: {
    auditLog: { findMany: mocks.auditFindMany, count: mocks.auditCount, groupBy: vi.fn(async () => []) },
    fAQ: { findMany: mocks.faqFindMany },
    blog: { findMany: mocks.blogFindMany },
    contactLead: { count: mocks.leadCount },
  },
}));

vi.mock("@/server/auth/rbac", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return { ...actual, getCurrentAdmin: mocks.getCurrentAdmin };
});

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));

import CmsLayout from "@/app/admin/cms/layout";
import DocumentsLayout from "@/app/admin/documents/layout";
import LeadsLayout from "@/app/admin/leads/layout";
import NotificationsLayout from "@/app/admin/notifications/layout";
import SettingsLayout from "@/app/admin/settings/layout";
import AuditPage from "@/app/admin/audit/page";
import CmsBlogsPage from "@/app/admin/cms/blogs/page";

const asAdmin = (permissions: string[], role = "staff") => ({
  id: 7, username: "tester", email: "t@x.io", name: "Tester",
  role, permissions, isActive: true,
});
const superadmin = () => asAdmin([], "superadmin");

function findForbiddenProps(element: any): any {
  if (!element || typeof element !== "object") return null;
  if (element.props?.permissionRequired) return element.props;
  const kids = element.props?.children;
  const arr = Array.isArray(kids) ? kids : [kids];
  for (const k of arr) {
    const found = findForbiddenProps(k);
    if (found) return found;
  }
  return null;
}

const LAYOUTS: Array<{ name: string; layout: any; permission: string }> = [
  { name: "cms", layout: CmsLayout, permission: "content.manage" },
  { name: "documents", layout: DocumentsLayout, permission: "documents.manage" },
  { name: "leads", layout: LeadsLayout, permission: "leads.manage" },
  { name: "notifications", layout: NotificationsLayout, permission: "content.manage" },
  { name: "settings", layout: SettingsLayout, permission: "admins.manage" },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auditFindMany.mockResolvedValue([]);
  mocks.auditCount.mockResolvedValue(0);
  mocks.faqFindMany.mockResolvedValue([]);
  mocks.blogFindMany.mockResolvedValue([]);
  mocks.leadCount.mockResolvedValue(0);
});

describe("S6: segment layouts enforce their permission server-side", () => {
  for (const { name, layout, permission } of LAYOUTS) {
    it(`${name} layout: unauthenticated → redirect to /admin/login`, async () => {
      mocks.getCurrentAdmin.mockResolvedValue(null);
      await expect(layout({ children: "CHILD" })).rejects.toThrow("NEXT_REDIRECT:/admin/login");
    });

    it(`${name} layout: staff without ${permission} → ForbiddenCard (${permission})`, async () => {
      mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["fleet.manage"]));
      const el = await layout({ children: "CHILD" });
      expect(findForbiddenProps(el)?.permissionRequired).toBe(permission);
    });

    it(`${name} layout: staff with ${permission} → children rendered`, async () => {
      mocks.getCurrentAdmin.mockResolvedValue(asAdmin([permission]));
      const el = await layout({ children: "CHILD" });
      expect(el.props.children).toBe("CHILD");
      expect(findForbiddenProps(el)).toBeNull();
    });

    it(`${name} layout: Superadmin bypass → children rendered`, async () => {
      mocks.getCurrentAdmin.mockResolvedValue(superadmin());
      const el = await layout({ children: "CHILD" });
      expect(el.props.children).toBe("CHILD");
    });
  }
});

describe("S6: audit page requires audit.view before any data fetch (D1)", () => {
  it("staff without audit.view → ForbiddenCard, auditLog queries never run", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["fleet.manage"]));
    const el = await AuditPage();
    expect(findForbiddenProps(el)?.permissionRequired).toBe("audit.view");
    expect(mocks.auditFindMany).not.toHaveBeenCalled();
    expect(mocks.auditCount).not.toHaveBeenCalled();
  });

  it("staff with audit.view → page data fetched and workspace rendered", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["audit.view"]));
    const el = await AuditPage();
    expect(findForbiddenProps(el)).toBeNull();
    expect(mocks.auditFindMany).toHaveBeenCalledTimes(1);
  });

  it("Superadmin → workspace rendered (bypass preserved)", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(superadmin());
    const el = await AuditPage();
    expect(findForbiddenProps(el)).toBeNull();
    expect(mocks.auditFindMany).toHaveBeenCalledTimes(1);
  });
});

describe("S6: CMS blogs server page requires content.manage before data fetch", () => {
  it("staff without content.manage → ForbiddenCard, no Prisma queries", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["fleet.manage"]));
    const el = await CmsBlogsPage();
    expect(findForbiddenProps(el)?.permissionRequired).toBe("content.manage");
    expect(mocks.faqFindMany).not.toHaveBeenCalled();
    expect(mocks.blogFindMany).not.toHaveBeenCalled();
  });

  it("staff with content.manage → data fetched, workspace rendered", async () => {
    mocks.getCurrentAdmin.mockResolvedValue(asAdmin(["content.manage"]));
    const el = await CmsBlogsPage();
    expect(findForbiddenProps(el)).toBeNull();
    expect(mocks.faqFindMany).toHaveBeenCalledTimes(1);
  });
});

describe("S6: static inventory — all 29 admin pages classified", () => {
  const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), "utf8");

  it("segment layouts carry the expected canonical permissions", () => {
    expect(read("src/app/admin/cms/layout.tsx")).toContain("ADMIN_PERMISSIONS.CONTENT_MANAGE");
    expect(read("src/app/admin/documents/layout.tsx")).toContain("ADMIN_PERMISSIONS.DOCUMENTS_MANAGE");
    expect(read("src/app/admin/leads/layout.tsx")).toContain("ADMIN_PERMISSIONS.LEADS_MANAGE");
    expect(read("src/app/admin/notifications/layout.tsx")).toContain("ADMIN_PERMISSIONS.CONTENT_MANAGE");
    expect(read("src/app/admin/settings/layout.tsx")).toContain("ADMIN_PERMISSIONS.ADMINS_MANAGE");
  });

  it("previously guarded server pages keep their permission checks", () => {
    expect(read("src/app/admin/audit/page.tsx")).toContain("ADMIN_PERMISSIONS.AUDIT_VIEW");
    expect(read("src/app/admin/cms/blogs/page.tsx")).toContain("ADMIN_PERMISSIONS.CONTENT_MANAGE");
    expect(read("src/app/admin/cms/faqs/page.tsx")).toContain("ADMIN_PERMISSIONS.CONTENT_MANAGE");
    expect(read("src/app/admin/cms/website/page.tsx")).toContain("ADMIN_PERMISSIONS.CONTENT_MANAGE");
    expect(read("src/app/admin/staff/page.tsx")).toContain("ADMIN_PERMISSIONS.ADMINS_MANAGE");
    expect(read("src/app/admin/cars/page.tsx")).toContain("ADMIN_PERMISSIONS.FLEET_MANAGE");
  });

  it("login page remains intentionally public (no page guard)", () => {
    const login = read("src/app/admin/login/page.tsx");
    expect(login).not.toContain("hasAdminPermission");
    expect(login).not.toContain("ForbiddenCard");
  });
});
