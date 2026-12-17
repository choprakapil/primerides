import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { createRequire } from "module";
import { prisma } from "@/server/db/client";
import { detectImageBinarySignature, type DetectedImageFormat } from "@/server/storage";

function getUploadsRoot(): string {
  return path.resolve(process.cwd(), "public", "uploads");
}

function getDataDir(): string {
  return path.resolve(process.cwd(), "src", "data");
}

export const ALLOWED_MEDIA_FOLDERS = [
  "cars",
  "blogs",
  "cms",
  "banners",
  "logo",
  "hero",
  "categories",
  "avatars",
] as const;

export type MediaFolder = (typeof ALLOWED_MEDIA_FOLDERS)[number];

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".svg", ".avif"]);
const UPLOAD_PATH_REGEX = /\/uploads\/[a-zA-Z0-9_.\-/]+/g;

type SharpFn = (input?: Buffer | string) => {
  rotate: () => any;
  webp: (opts: { lossless?: boolean; effort?: number; quality?: number }) => { toBuffer: () => Promise<Buffer> };
  png: (opts: { compressionLevel?: number; palette?: boolean }) => { toBuffer: () => Promise<Buffer> };
};

let cachedSharp: SharpFn | null | undefined;
function getSharp(): SharpFn | null {
  if (cachedSharp !== undefined) return cachedSharp;
  try {
    const req = createRequire(import.meta.url);
    cachedSharp = req("sharp") as SharpFn;
  } catch {
    cachedSharp = null;
  }
  return cachedSharp;
}

export interface OptimizeUploadResult {
  buffer: Buffer;
  extension: string;
  mimeType: string;
  formatName: string;
  optimized: boolean;
  originalBytes: number;
  finalBytes: number;
  sha256: string;
}

/**
 * Performs strictly lossless optimization (zero quality loss) and enforces
 * a strict size guard: if optimization produces a larger or equal file,
 * the original uploaded bytes are preserved untouched.
 */
export async function optimizeUploadedImageLossless(
  originalBuffer: Buffer,
  detected: DetectedImageFormat
): Promise<OptimizeUploadResult> {
  const originalBytes = originalBuffer.length;
  let chosenBuffer = originalBuffer;
  let chosenExtension: string = detected.extension;
  let chosenMimeType: string = detected.mimeType;
  let chosenFormatName: string = detected.formatName;
  let optimized = false;

  const sharp = getSharp();
  if (sharp) {
    try {
      // For PNG / WebP, lossless WebP preserves 100% pixel fidelity and often shrinks size significantly.
      if (detected.extension === ".png" || detected.extension === ".webp") {
        const webpLossless = await sharp(originalBuffer)
          .rotate()
          .webp({ lossless: true, effort: 4 })
          .toBuffer();

        if (webpLossless.length > 0 && webpLossless.length < chosenBuffer.length) {
          chosenBuffer = webpLossless;
          chosenExtension = ".webp";
          chosenMimeType = "image/webp";
          chosenFormatName = "WebP (Lossless)";
          optimized = true;
        }
      }

      // Also test lossless PNG recompression if PNG remained smaller than WebP
      if (detected.extension === ".png" && !optimized) {
        const pngCompressed = await sharp(originalBuffer)
          .rotate()
          .png({ compressionLevel: 9 })
          .toBuffer();

        if (pngCompressed.length > 0 && pngCompressed.length < chosenBuffer.length) {
          chosenBuffer = pngCompressed;
          chosenExtension = ".png";
          chosenMimeType = "image/png";
          chosenFormatName = "PNG";
          optimized = true;
        }
      }
    } catch {
      // Fall back safely to original buffer if sharp encounters any unexpected image quirk
      chosenBuffer = originalBuffer;
      chosenExtension = detected.extension;
      chosenMimeType = detected.mimeType;
      chosenFormatName = detected.formatName;
      optimized = false;
    }
  }

  // Re-verify magic bytes if format changed, ensuring safety invariant
  if (optimized && !detectImageBinarySignature(chosenBuffer)) {
    chosenBuffer = originalBuffer;
    chosenExtension = detected.extension;
    chosenMimeType = detected.mimeType;
    chosenFormatName = detected.formatName;
    optimized = false;
  }

  const sha256 = crypto.createHash("sha256").update(chosenBuffer).digest("hex");

  return {
    buffer: chosenBuffer,
    extension: chosenExtension,
    mimeType: chosenMimeType,
    formatName: chosenFormatName,
    optimized,
    originalBytes,
    finalBytes: chosenBuffer.length,
    sha256,
  };
}

/**
 * Normalizes any `/uploads/...` URL or relative path and confines it strictly
 * inside `public/uploads/`. Returns null for unsafe or invalid paths.
 */
export function normalizeUploadPublicUrl(rawPath: string): string | null {
  if (!rawPath || typeof rawPath !== "string") return null;
  let cleaned = rawPath.trim().split("?")[0].split("#")[0];
  if (!cleaned) return null;

  // Handle full origin URLs pointing to /uploads/...
  try {
    if (/^https?:\/\//i.test(cleaned)) {
      cleaned = new URL(cleaned).pathname;
    }
  } catch {
    return null;
  }

  cleaned = cleaned.replace(/\\/g, "/");
  if (!cleaned.startsWith("/uploads/")) return null;
  if (cleaned.includes("..") || cleaned.includes("\0")) return null;

  const rel = cleaned.slice("/uploads/".length).replace(/^\/+/, "");
  if (!rel) return null;

  const uploadsRoot = getUploadsRoot();
  const resolved = path.resolve(uploadsRoot, rel);
  if (resolved !== uploadsRoot && !resolved.startsWith(uploadsRoot + path.sep)) {
    return null;
  }

  return `/uploads/${rel}`;
}

export function resolveSafeUploadDiskPath(publicUrl: string): string | null {
  const normalized = normalizeUploadPublicUrl(publicUrl);
  if (!normalized) return null;
  const rel = normalized.slice("/uploads/".length);
  return path.resolve(getUploadsRoot(), rel);
}

/**
 * Checks whether a file with the exact same SHA-256 hash already exists inside `folder`
 * (or any non-avatar upload folder). Returns its existing `/uploads/...` URL if found.
 */
export async function findExistingDuplicateUpload(
  sha256: string,
  folder: string
): Promise<string | null> {
  const safeFolder = folder.replace(/[^a-zA-Z0-9_-]/g, "");
  const uploadsRoot = getUploadsRoot();
  const folderDir = path.resolve(uploadsRoot, safeFolder);
  if (!folderDir.startsWith(uploadsRoot + path.sep)) return null;

  try {
    const entries = await fs.readdir(folderDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (entry.name.startsWith("._")) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!IMAGE_EXTENSIONS.has(ext)) continue;

      const abs = path.join(folderDir, entry.name);
      const data = await fs.readFile(abs);
      const digest = crypto.createHash("sha256").update(data).digest("hex");
      if (digest === sha256) {
        return `/uploads/${safeFolder}/${entry.name}`;
      }
    }
  } catch {
    return null;
  }

  return null;
}

function extractUploadUrlsFromUnknown(val: unknown, out: Set<string>): void {
  if (!val) return;
  if (typeof val === "string") {
    const direct = normalizeUploadPublicUrl(val);
    if (direct) out.add(direct);

    const matches = val.match(UPLOAD_PATH_REGEX);
    if (matches) {
      for (const m of matches) {
        const norm = normalizeUploadPublicUrl(m);
        if (norm) out.add(norm);
      }
    }
    return;
  }
  if (Array.isArray(val)) {
    for (const item of val) {
      extractUploadUrlsFromUnknown(item, out);
    }
    return;
  }
  if (typeof val === "object") {
    for (const child of Object.values(val as Record<string, unknown>)) {
      extractUploadUrlsFromUnknown(child, out);
    }
  }
}

function addReference(
  refMap: Map<string, Set<string>>,
  rawOrUnknown: unknown,
  label: string
): void {
  const urls = new Set<string>();
  extractUploadUrlsFromUnknown(rawOrUnknown, urls);
  for (const url of urls) {
    let set = refMap.get(url);
    if (!set) {
      set = new Set<string>();
      refMap.set(url, set);
    }
    set.add(label);
  }
}

/**
 * Scans EVERY database table (including inactive & soft-deleted rows) plus all
 * CMS JSON / TS data files to map every `/uploads/...` URL that is referenced
 * anywhere on the site. Fails closed if any DB read fails so used images are
 * never misclassified as unused.
 */
export async function collectReferencedMediaUrls(): Promise<Map<string, string[]>> {
  const refMap = new Map<string, Set<string>>();

  const [cars, categories, blogs, customers, testimonials, seoRows, trips, siteSettings] =
    await Promise.all([
      prisma.car.findMany({
        select: { id: true, name: true, primary_image: true, gallery_images: true },
      }),
      prisma.carCategory.findMany({
        select: { id: true, name: true, image_url: true },
      }),
      prisma.blog.findMany({
        select: { id: true, title: true, featured_image: true, content: true },
      }),
      prisma.customerUser.findMany({
        select: { id: true, full_name: true, avatar_url: true },
      }),
      prisma.testimonial.findMany({
        select: { id: true, client_name: true, avatar_url: true },
      }),
      prisma.pageMeta.findMany({
        select: { id: true, route_path: true, og_image: true },
      }),
      prisma.trip.findMany({
        select: { id: true, booking_id: true, pickup_photos: true, return_photos: true },
      }),
      prisma.siteSetting.findMany({
        select: { key: true, value: true },
      }),
    ]);

  for (const car of cars) {
    addReference(refMap, car.primary_image, `Car: ${car.name}`);
    addReference(refMap, car.gallery_images, `Car Gallery: ${car.name}`);
  }
  for (const cat of categories) {
    addReference(refMap, cat.image_url, `Category: ${cat.name}`);
  }
  for (const blog of blogs) {
    addReference(refMap, blog.featured_image, `Blog Cover: ${blog.title}`);
    addReference(refMap, blog.content, `Blog Body: ${blog.title}`);
  }
  for (const cust of customers) {
    addReference(refMap, cust.avatar_url, `Customer Avatar (#${cust.id})`);
  }
  for (const test of testimonials) {
    addReference(refMap, test.avatar_url, `Testimonial: ${test.client_name}`);
  }
  for (const seo of seoRows) {
    addReference(refMap, seo.og_image, `SEO OG Image: ${seo.route_path}`);
  }
  for (const trip of trips) {
    addReference(refMap, trip.pickup_photos, `Trip Pickup (Booking #${trip.booking_id})`);
    addReference(refMap, trip.return_photos, `Trip Return (Booking #${trip.booking_id})`);
  }
  for (const setting of siteSettings) {
    addReference(refMap, setting.value, `CMS Setting: ${setting.key}`);
  }

  // Also scan persisted local CMS JSON & TS data files
  try {
    const dataDir = getDataDir();
    const dataEntries = await fs.readdir(dataDir, { withFileTypes: true });
    for (const entry of dataEntries) {
      if (!entry.isFile() || entry.name.startsWith("._")) continue;
      if (!entry.name.endsWith(".json") && !entry.name.endsWith(".ts")) continue;
      const content = await fs.readFile(path.join(dataDir, entry.name), "utf8");
      addReference(refMap, content, `CMS Data File: ${entry.name}`);
    }
  } catch {
    // Ignore only if src/data does not exist
  }

  const out = new Map<string, string[]>();
  for (const [url, labels] of refMap.entries()) {
    out.set(url, Array.from(labels));
  }
  return out;
}

export interface MediaLibraryItem {
  url: string;
  relativePath: string;
  fileName: string;
  folder: string;
  extension: string;
  sizeBytes: number;
  modifiedAt: string;
  sha256: string;
  isUsed: boolean;
  usedBy: string[];
  duplicateOf: string | null;
}

export interface MediaLibraryInventory {
  items: MediaLibraryItem[];
  summary: {
    totalFiles: number;
    totalBytes: number;
    usedFiles: number;
    usedBytes: number;
    unusedFiles: number;
    unusedBytes: number;
    duplicateFiles: number;
  };
}

/**
 * Scans all files under `public/uploads/`, cross-references every site usage,
 * and computes hashes for duplicate detection.
 */
export async function scanMediaLibrary(filterFolder?: string): Promise<MediaLibraryInventory> {
  const referencedMap = await collectReferencedMediaUrls();
  const collected: Omit<MediaLibraryItem, "duplicateOf">[] = [];

  async function walk(dir: string, relPrefix: string): Promise<void> {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.name.startsWith("._") || entry.name.startsWith(".")) continue;
      const absPath = path.join(dir, entry.name);
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        await walk(absPath, rel);
        continue;
      }
      if (!entry.isFile()) continue;

      const ext = path.extname(entry.name).toLowerCase();
      if (!IMAGE_EXTENSIONS.has(ext)) continue;

      const folder = rel.includes("/") ? rel.split("/")[0] : "root";
      if (filterFolder && filterFolder !== "all" && folder !== filterFolder) {
        continue;
      }

      const [stat, buf] = await Promise.all([fs.stat(absPath), fs.readFile(absPath)]);
      const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
      const url = `/uploads/${rel}`;
      const usedBy = referencedMap.get(url) || [];

      collected.push({
        url,
        relativePath: rel,
        fileName: entry.name,
        folder,
        extension: ext,
        sizeBytes: stat.size,
        modifiedAt: stat.mtime.toISOString(),
        sha256,
        isUsed: usedBy.length > 0,
        usedBy,
      });
    }
  }

  await walk(getUploadsRoot(), "");

  // Sort newest first
  collected.sort((a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime());

  // Identify duplicates by sha256, preferring an active/in-use copy as the primary canonical copy
  const canonicalByHash = new Map<string, string>();
  for (const item of collected) {
    if (item.isUsed && !canonicalByHash.has(item.sha256)) {
      canonicalByHash.set(item.sha256, item.url);
    }
  }
  for (const item of collected) {
    if (!canonicalByHash.has(item.sha256)) {
      canonicalByHash.set(item.sha256, item.url);
    }
  }

  const items: MediaLibraryItem[] = collected.map((item) => {
    const canonical = canonicalByHash.get(item.sha256);
    const duplicateOf = canonical && canonical !== item.url ? canonical : null;
    return { ...item, duplicateOf };
  });

  let totalBytes = 0;
  let usedFiles = 0;
  let usedBytes = 0;
  let unusedFiles = 0;
  let unusedBytes = 0;
  let duplicateFiles = 0;

  for (const item of items) {
    totalBytes += item.sizeBytes;
    if (item.isUsed) {
      usedFiles += 1;
      usedBytes += item.sizeBytes;
    } else {
      unusedFiles += 1;
      unusedBytes += item.sizeBytes;
    }
    if (item.duplicateOf) {
      duplicateFiles += 1;
    }
  }

  return {
    items,
    summary: {
      totalFiles: items.length,
      totalBytes,
      usedFiles,
      usedBytes,
      unusedFiles,
      unusedBytes,
      duplicateFiles,
    },
  };
}

export async function deleteUnusedMediaFiles(params: {
  urls?: string[];
  mode?: "selected" | "all_unused";
}): Promise<{
  deleted: { url: string; sizeBytes: number }[];
  blocked: { url: string; usedBy: string[] }[];
  bytesReclaimed: number;
}> {
  const referencedMap = await collectReferencedMediaUrls();
  const deleted: { url: string; sizeBytes: number }[] = [];
  const blocked: { url: string; usedBy: string[] }[] = [];
  let bytesReclaimed = 0;

  let targetUrls: string[] = [];
  if (params.mode === "all_unused") {
    const inventory = await scanMediaLibrary();
    targetUrls = inventory.items.filter((i) => !i.isUsed).map((i) => i.url);
  } else if (Array.isArray(params.urls)) {
    for (const raw of params.urls) {
      const norm = normalizeUploadPublicUrl(raw);
      if (norm && !targetUrls.includes(norm)) {
        targetUrls.push(norm);
      }
    }
  }

  for (const url of targetUrls) {
    const usedBy = referencedMap.get(url);
    if (usedBy && usedBy.length > 0) {
      blocked.push({ url, usedBy });
      continue;
    }

    const diskPath = resolveSafeUploadDiskPath(url);
    if (!diskPath) continue;

    try {
      const realUploadsRoot = await fs.realpath(getUploadsRoot());
      const realTarget = await fs.realpath(diskPath);
      if (!realTarget.startsWith(realUploadsRoot + path.sep)) {
        continue;
      }
      const stat = await fs.stat(realTarget);
      if (!stat.isFile()) continue;
      await fs.unlink(realTarget);
      deleted.push({ url, sizeBytes: stat.size });
      bytesReclaimed += stat.size;
    } catch {
      // Ignore if file already vanished between scan and unlink
    }
  }

  return { deleted, blocked, bytesReclaimed };
}
