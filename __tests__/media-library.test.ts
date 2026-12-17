import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import fs from "fs/promises";
import os from "os";
import path from "path";

const mocks = vi.hoisted(() => ({
  getCurrentAdmin: vi.fn(),
  carFindMany: vi.fn(),
  categoryFindMany: vi.fn(),
  blogFindMany: vi.fn(),
  customerFindMany: vi.fn(),
  testimonialFindMany: vi.fn(),
  pageMetaFindMany: vi.fn(),
  tripFindMany: vi.fn(),
  siteSettingFindMany: vi.fn(),
  auditLogCreate: vi.fn(),
}));

vi.mock("@/server/auth/rbac", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    getCurrentAdmin: mocks.getCurrentAdmin,
  };
});

vi.mock("@/server/db/client", () => ({
  prisma: {
    car: { findMany: mocks.carFindMany },
    carCategory: { findMany: mocks.categoryFindMany },
    blog: { findMany: mocks.blogFindMany },
    customerUser: { findMany: mocks.customerFindMany },
    testimonial: { findMany: mocks.testimonialFindMany },
    pageMeta: { findMany: mocks.pageMetaFindMany },
    trip: { findMany: mocks.tripFindMany },
    siteSetting: { findMany: mocks.siteSettingFindMany },
    auditLog: { create: mocks.auditLogCreate },
  },
}));

import {
  normalizeUploadPublicUrl,
  optimizeUploadedImageLossless,
} from "@/server/storage/media-library";
import { GET as getMediaRoute, DELETE as deleteMediaRoute } from "@/app/api/v1/admin/media/route";

describe("Media Library, Lossless Size Guard, and Safe Unused Cleanup", () => {
  let tmpRoot: string;
  let origCwd: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    origCwd = process.cwd();
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "primerides-media-test-"));
    await fs.mkdir(path.join(tmpRoot, "public", "uploads", "cars"), { recursive: true });
    await fs.mkdir(path.join(tmpRoot, "public", "uploads", "blogs"), { recursive: true });
    await fs.mkdir(path.join(tmpRoot, "src", "data"), { recursive: true });

    mocks.getCurrentAdmin.mockResolvedValue({
      id: 1,
      username: "ops",
      email: "ops@primerides.in",
      name: "Master Ops",
      role: "superadmin",
      permissions: ["*"],
      isActive: true,
    });
    mocks.carFindMany.mockResolvedValue([]);
    mocks.categoryFindMany.mockResolvedValue([]);
    mocks.blogFindMany.mockResolvedValue([]);
    mocks.customerFindMany.mockResolvedValue([]);
    mocks.testimonialFindMany.mockResolvedValue([]);
    mocks.pageMetaFindMany.mockResolvedValue([]);
    mocks.tripFindMany.mockResolvedValue([]);
    mocks.siteSettingFindMany.mockResolvedValue([]);
    mocks.auditLogCreate.mockResolvedValue({ id: 99 });
  });

  afterEach(async () => {
    process.chdir(origCwd);
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  it("rejects traversal and external URLs when normalizing upload paths", () => {
    expect(normalizeUploadPublicUrl("/uploads/cars/test.jpg")).toBe("/uploads/cars/test.jpg");
    expect(normalizeUploadPublicUrl("https://new.primerides.in/uploads/blogs/a.webp")).toBe(
      "/uploads/blogs/a.webp"
    );
    expect(normalizeUploadPublicUrl("/uploads/../.env")).toBeNull();
    expect(normalizeUploadPublicUrl("/assets/img/PRLogo.png")).toBeNull();
  });

  it("never produces a larger file during lossless image optimization", async () => {
    // 1x1 valid PNG
    const tinyPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64"
    );
    const res = await optimizeUploadedImageLossless(tinyPng, {
      mimeType: "image/png",
      extension: ".png",
      formatName: "PNG",
    });
    expect(res.finalBytes).toBeLessThanOrEqual(res.originalBytes);
    expect(res.sha256).toHaveLength(64);
  });

  it("protects active images referenced in DB/CMS from deletion and cleans only truly unused files", async () => {
    const usedPath = path.join(tmpRoot, "public", "uploads", "cars", "used-car.jpg");
    const unusedPath = path.join(tmpRoot, "public", "uploads", "blogs", "orphan-blog.jpg");
    await fs.writeFile(usedPath, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]));
    await fs.writeFile(unusedPath, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x02]));

    mocks.carFindMany.mockResolvedValue([
      { id: 10, name: "Thar ROXX", primary_image: "/uploads/cars/used-car.jpg", gallery_images: null },
    ]);

    process.chdir(tmpRoot);

    const listRes = await getMediaRoute(
      new NextRequest("http://localhost:3000/api/v1/admin/media")
    );
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.data.summary.totalFiles).toBe(2);
    expect(listJson.data.summary.usedFiles).toBe(1);
    expect(listJson.data.summary.unusedFiles).toBe(1);

    // Attempting to delete the referenced car image must return 409 Conflict
    const blockedRes = await deleteMediaRoute(
      new NextRequest("http://localhost:3000/api/v1/admin/media", {
        method: "DELETE",
        body: JSON.stringify({ mode: "selected", urls: ["/uploads/cars/used-car.jpg"] }),
      })
    );
    expect(blockedRes.status).toBe(409);

    // Clean up all unused deletes ONLY orphan-blog.jpg and leaves used-car.jpg untouched
    const cleanupRes = await deleteMediaRoute(
      new NextRequest("http://localhost:3000/api/v1/admin/media", {
        method: "DELETE",
        body: JSON.stringify({ mode: "all_unused" }),
      })
    );
    expect(cleanupRes.status).toBe(200);
    const cleanupJson = await cleanupRes.json();
    expect(cleanupJson.data.deleted).toHaveLength(1);
    expect(cleanupJson.data.deleted[0].url).toBe("/uploads/blogs/orphan-blog.jpg");

    await expect(fs.stat(usedPath)).resolves.toBeDefined();
    await expect(fs.stat(unusedPath)).rejects.toThrow();
    expect(mocks.auditLogCreate).toHaveBeenCalledTimes(1);
  });
});
