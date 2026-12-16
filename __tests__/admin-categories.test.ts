import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getCurrentAdmin: vi.fn(),
  carCategoryFindMany: vi.fn(),
  carCategoryFindUnique: vi.fn(),
  carCategoryCreate: vi.fn(),
  carCategoryUpdate: vi.fn(),
  carCount: vi.fn(),
  auditLogCreate: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock("@/server/db/client", () => {
  const tx = {
    carCategory: {
      create: mocks.carCategoryCreate,
      update: mocks.carCategoryUpdate,
    },
    auditLog: {
      create: mocks.auditLogCreate,
    },
  };
  return {
    prisma: {
      carCategory: {
        findMany: mocks.carCategoryFindMany,
        findUnique: mocks.carCategoryFindUnique,
        create: mocks.carCategoryCreate,
        update: mocks.carCategoryUpdate,
      },
      car: {
        count: mocks.carCount,
      },
      auditLog: {
        create: mocks.auditLogCreate,
      },
      $transaction: vi.fn(async (cb: any) => cb(tx)),
    },
  };
});

vi.mock("@/server/auth/rbac", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    getCurrentAdmin: mocks.getCurrentAdmin,
  };
});

import { GET as getPublicCategoriesRoute } from "@/app/api/v1/categories/route";
import {
  GET as getAdminCategoriesRoute,
  POST as createAdminCategoryRoute,
} from "@/app/api/v1/admin/categories/route";
import {
  PUT as updateAdminCategoryRoute,
  DELETE as deleteAdminCategoryRoute,
} from "@/app/api/v1/admin/categories/[id]/route";
import { buildCategoryWhere } from "@/server/fleet";
import { ADMIN_PERMISSIONS } from "@/server/auth/rbac";

describe("Admin Dynamic Fleet Categories API & Filter Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET /api/v1/categories returns active non-deleted categories", async () => {
    mocks.carCategoryFindMany.mockResolvedValueOnce([
      { id: 1, name: "Luxury SUVs", slug: "luxury-suvs" },
      { id: 2, name: "Electric", slug: "electric" },
    ]);

    const res = await getPublicCategoriesRoute(new NextRequest("http://localhost:3000/api/v1/categories"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.categories).toHaveLength(2);
    expect(json.data.categories[1].slug).toBe("electric");
  });

  it("enforces FLEET_MANAGE RBAC, creates categories with AuditLog, and blocks duplicate slugs", async () => {
    mocks.getCurrentAdmin.mockResolvedValueOnce({
      id: 4,
      permissions: [ADMIN_PERMISSIONS.CONTENT_MANAGE],
    });
    const forbidden = await createAdminCategoryRoute(
      new NextRequest("http://localhost:3000/api/v1/admin/categories", {
        method: "POST",
        body: JSON.stringify({ name: "Convertibles" }),
      })
    );
    expect(forbidden.status).toBe(403);

    mocks.getCurrentAdmin.mockResolvedValue({
      id: 1,
      permissions: [ADMIN_PERMISSIONS.FLEET_MANAGE],
    });

    mocks.carCategoryFindUnique.mockResolvedValueOnce(null);
    mocks.carCategoryCreate.mockResolvedValueOnce({
      id: 9,
      name: "Electric SUVs",
      slug: "electric-suvs",
      sort_order: 6,
      is_active: true,
      _count: { cars: 0 },
    });

    const createdRes = await createAdminCategoryRoute(
      new NextRequest("http://localhost:3000/api/v1/admin/categories", {
        method: "POST",
        body: JSON.stringify({ name: "Electric SUVs", sort_order: 6 }),
      })
    );
    expect(createdRes.status).toBe(201);
    expect(mocks.auditLogCreate).toHaveBeenCalledTimes(1);
    expect(mocks.auditLogCreate.mock.calls[0][0].data.action).toBe("CATEGORY_CREATED");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/cars");

    mocks.carCategoryFindUnique.mockResolvedValueOnce({ id: 9, slug: "electric-suvs" });
    const dupRes = await createAdminCategoryRoute(
      new NextRequest("http://localhost:3000/api/v1/admin/categories", {
        method: "POST",
        body: JSON.stringify({ name: "Electric SUVs" }),
      })
    );
    expect(dupRes.status).toBe(409);
  });

  it("updates category and prevents deleting a category that still has vehicles", async () => {
    mocks.getCurrentAdmin.mockResolvedValue({
      id: 1,
      permissions: [ADMIN_PERMISSIONS.FLEET_MANAGE],
    });

    mocks.carCategoryFindUnique.mockResolvedValueOnce({
      id: 5,
      name: "Hatchbacks",
      slug: "hatchbacks",
      description: null,
      sort_order: 4,
      is_active: true,
      deleted_at: null,
    });
    mocks.carCategoryUpdate.mockResolvedValueOnce({
      id: 5,
      name: "Premium Hatchbacks",
      slug: "hatchbacks",
      sort_order: 4,
      is_active: true,
      _count: { cars: 2 },
    });

    const putRes = await updateAdminCategoryRoute(
      new NextRequest("http://localhost:3000/api/v1/admin/categories/5", {
        method: "PUT",
        body: JSON.stringify({ name: "Premium Hatchbacks" }),
      }),
      { params: Promise.resolve({ id: "5" }) }
    );
    expect(putRes.status).toBe(200);
    expect(mocks.auditLogCreate.mock.calls[0][0].data.action).toBe("CATEGORY_UPDATED");

    // Delete blocked when 2 cars still assigned
    mocks.carCategoryFindUnique.mockResolvedValueOnce({
      id: 5,
      name: "Premium Hatchbacks",
      slug: "hatchbacks",
      is_active: true,
      deleted_at: null,
    });
    mocks.carCount.mockResolvedValueOnce(2);

    const blockedDel = await deleteAdminCategoryRoute(
      new NextRequest("http://localhost:3000/api/v1/admin/categories/5", { method: "DELETE" }),
      { params: Promise.resolve({ id: "5" }) }
    );
    expect(blockedDel.status).toBe(409);

    // Delete succeeds when 0 cars assigned
    mocks.carCategoryFindUnique.mockResolvedValueOnce({
      id: 9,
      name: "Electric SUVs",
      slug: "electric-suvs",
      is_active: true,
      deleted_at: null,
    });
    mocks.carCount.mockResolvedValueOnce(0);

    const okDel = await deleteAdminCategoryRoute(
      new NextRequest("http://localhost:3000/api/v1/admin/categories/9", { method: "DELETE" }),
      { params: Promise.resolve({ id: "9" }) }
    );
    expect(okDel.status).toBe(200);
    expect(mocks.auditLogCreate.mock.calls[1][0].data.action).toBe("CATEGORY_DELETED");
  });

  it("buildCategoryWhere matches legacy aliases and arbitrary custom dynamic category slugs", () => {
    expect(buildCategoryWhere(undefined, "suv")).toEqual({
      category: { slug: { in: ["suv", "suvs", "7-seater-suv", "7-seater-suvs"] } },
    });
    expect(buildCategoryWhere(undefined, "electric-suvs")).toEqual({
      category: { slug: "electric-suvs" },
    });
  });

  it("GET /api/v1/admin/categories enforces RBAC", async () => {
    mocks.getCurrentAdmin.mockResolvedValueOnce(null);
    const unauth = await getAdminCategoriesRoute(
      new NextRequest("http://localhost:3000/api/v1/admin/categories")
    );
    expect(unauth.status).toBe(401);
  });
});
