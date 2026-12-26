import { NextRequest } from "next/server";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiSuccess, apiCreated, apiError, apiUnauthorized } from "@/server/utils/api-response";
import { detectImageBinarySignature } from "@/server/storage";
import {
  findExistingDuplicateUpload,
  optimizeUploadedImageLossless,
} from "@/server/storage/media-library";
import fs from "fs/promises";
import path from "path";

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8MB for images
const MAX_VIDEO_SIZE_BYTES = 25 * 1024 * 1024; // 25MB for hero videos
const MAX_PDF_SIZE_BYTES = 15 * 1024 * 1024; // 15MB for policy/commercial PDFs

function isPdfBinarySignature(buffer: Buffer): boolean {
  return buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
}

function detectVideoBinarySignature(buffer: Buffer): { extension: ".mp4" | ".webm"; mimeType: string; format: string } | null {
  if (buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp") {
    return { extension: ".mp4", mimeType: "video/mp4", format: "mp4" };
  }
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return { extension: ".webm", mimeType: "video/webm", format: "webm" };
  }
  return null;
}

// WS4-D2 (owner-approved): server-side folder -> permission mapping.
// Unknown folders are rejected with 400 before any filesystem write.
const UPLOAD_FOLDER_PERMISSIONS = {
  cars: ADMIN_PERMISSIONS.FLEET_MANAGE,
  blogs: ADMIN_PERMISSIONS.CONTENT_MANAGE,
  cms: ADMIN_PERMISSIONS.CONTENT_MANAGE,
  banners: ADMIN_PERMISSIONS.CONTENT_MANAGE,
  logo: ADMIN_PERMISSIONS.CONTENT_MANAGE,
  hero: ADMIN_PERMISSIONS.CONTENT_MANAGE,
  "hero-video": ADMIN_PERMISSIONS.CONTENT_MANAGE,
  categories: ADMIN_PERMISSIONS.CONTENT_MANAGE,
  icons: ADMIN_PERMISSIONS.CONTENT_MANAGE,
  documents: ADMIN_PERMISSIONS.CONTENT_MANAGE,
} as const;

function sanitizeUploadedSvg(buffer: Buffer): string | null {
  const raw = buffer.toString("utf8").trim();
  if (!raw.startsWith("<svg") && !raw.startsWith("<?xml")) return null;
  if (!/<svg[\s>]/i.test(raw)) return null;

  let cleaned = raw;
  let prev = "";
  let guard = 0;
  while (cleaned !== prev && guard < 6) {
    prev = cleaned;
    guard += 1;
    cleaned = cleaned
      .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
      .replace(/<!ENTITY[\s\S]*?>/gi, "")
      .replace(/<(script|foreignObject|iframe|object|embed|handler|listener|set|animate|animateTransform|animateMotion)\b[\s\S]*?<\/\1\s*>/gi, "")
      .replace(/<\/?(?:script|foreignObject|iframe|object|embed|handler|listener|set|animate|animateTransform|animateMotion)\b[^>]*>/gi, "")
      .replace(/<use\b[^>]*>/gi, "")
      .replace(/([\s/])on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "$1")
      .replace(/([\s/])(?:href|xlink:href)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, (m, pfx) =>
        /(?:javascript|vbscript|data\s*:|https?:)/i.test(m.replace(/&#(\d+);?/g, (_, d) => String.fromCharCode(Number(d) || 0)))
          ? pfx
          : m
      )
      .replace(/(?:javascript|vbscript)\s*:/gi, "");
  }
  return cleaned;
}

export async function POST(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) {
      return apiUnauthorized("Unauthorized. Admin session required.");
    }

    const contentType = req.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return apiError("Invalid Content-Type. Expected multipart/form-data.", 400);
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const requestedFolder = (formData.get("folder") as string) || "cars";

    const requiredPermission =
      UPLOAD_FOLDER_PERMISSIONS[requestedFolder as keyof typeof UPLOAD_FOLDER_PERMISSIONS];
    if (!requiredPermission) {
      return apiError("Unknown upload folder.", 400);
    }
    if (!hasAdminPermission(admin, requiredPermission)) {
      return apiError("Forbidden: You lack permission to upload to this folder.", 403);
    }

    if (!file) {
      return apiError("No file provided. Please attach an image or video file.", 400);
    }

    const maxBytes =
      requestedFolder === "hero-video"
        ? MAX_VIDEO_SIZE_BYTES
        : requestedFolder === "documents"
        ? MAX_PDF_SIZE_BYTES
        : MAX_FILE_SIZE_BYTES;
    if (file.size > maxBytes) {
      return apiError(
        `File exceeds maximum allowed size of ${
          requestedFolder === "hero-video"
            ? "25MB"
            : requestedFolder === "documents"
            ? "15MB"
            : "8MB"
        }.`,
        400
      );
    }

    // Convert to Buffer for binary magic-bytes inspection
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (requestedFolder === "hero-video") {
      const videoFormat = detectVideoBinarySignature(buffer);
      if (!videoFormat) {
        return apiError("Invalid video format. Only MP4 and WebM hero videos are supported.", 400);
      }
      const uploadDir = path.join(process.cwd(), "public", "uploads", "hero-video");
      await fs.mkdir(uploadDir, { recursive: true });
      const baseName = path
        .basename(file.name, path.extname(file.name))
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .substring(0, 40);
      const uniqueFileName = `${Date.now()}_${baseName}${videoFormat.extension}`;
      await fs.writeFile(path.join(uploadDir, uniqueFileName), buffer);
      return apiCreated(
        {
          url: `/uploads/hero-video/${uniqueFileName}`,
          fileName: uniqueFileName,
          originalName: file.name,
          format: videoFormat.format,
          mimeType: videoFormat.mimeType,
          size: buffer.length,
          originalSize: buffer.length,
          optimized: false,
          deduplicated: false,
        },
        "Hero video uploaded and validated successfully."
      );
    }

    if (requestedFolder === "documents") {
      if (!isPdfBinarySignature(buffer)) {
        return apiError("Invalid document format. Only valid PDF files (%PDF-) are allowed.", 400);
      }
      const uploadDir = path.join(process.cwd(), "public", "uploads", "documents");
      await fs.mkdir(uploadDir, { recursive: true });
      const baseName = path
        .basename(file.name, path.extname(file.name))
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .substring(0, 40);
      const uniqueFileName = `${Date.now()}_${baseName || "document"}.pdf`;
      await fs.writeFile(path.join(uploadDir, uniqueFileName), buffer);
      return apiCreated(
        {
          url: `/uploads/documents/${uniqueFileName}`,
          fileName: uniqueFileName,
          originalName: file.name,
          format: "pdf",
          mimeType: "application/pdf",
          size: buffer.length,
          originalSize: buffer.length,
          optimized: false,
          deduplicated: false,
        },
        "PDF document uploaded and validated successfully."
      );
    }

    if (
      (requestedFolder === "icons" || requestedFolder === "cms" || requestedFolder === "logo") &&
      (file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg"))
    ) {
      const sanitizedSvg = sanitizeUploadedSvg(buffer);
      if (!sanitizedSvg) {
        return apiError("Invalid SVG file. Root <svg> element is required.", 400);
      }
      const safeFolder = requestedFolder.replace(/[^a-zA-Z0-9_-]/g, "");
      const uploadDir = path.join(process.cwd(), "public", "uploads", safeFolder);
      await fs.mkdir(uploadDir, { recursive: true });
      const baseName = path
        .basename(file.name, path.extname(file.name))
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .substring(0, 40);
      const uniqueFileName = `${Date.now()}_${baseName || "icon"}.svg`;
      await fs.writeFile(path.join(uploadDir, uniqueFileName), sanitizedSvg, "utf8");
      return apiCreated(
        {
          url: `/uploads/${safeFolder}/${uniqueFileName}`,
          fileName: uniqueFileName,
          originalName: file.name,
          format: "svg",
          mimeType: "image/svg+xml",
          size: Buffer.byteLength(sanitizedSvg, "utf8"),
          originalSize: buffer.length,
          optimized: false,
          deduplicated: false,
        },
        "SVG icon uploaded and sanitized successfully."
      );
    }

    // Deep binary signature verification (prevents malicious scripts with spoofed MIME headers)
    const verifiedFormat = detectImageBinarySignature(buffer);
    if (!verifiedFormat) {
      return apiError(
        "Invalid or corrupted file content. Binary signature does not match allowed image formats (JPEG, PNG, WebP).",
        400
      );
    }

    // Sanitize folder path to prevent directory traversal
    const safeFolder = requestedFolder.replace(/[^a-zA-Z0-9_-]/g, "");
    const uploadDir = path.join(process.cwd(), "public", "uploads", safeFolder);

    // Ensure directory exists
    await fs.mkdir(uploadDir, { recursive: true });

    // Lossless optimization (0% quality loss) with strict size guard (never larger than original)
    const optResult = await optimizeUploadedImageLossless(buffer, verifiedFormat);

    // Content-hash deduplication: reuse existing file if identical bytes already exist in folder
    const existingUrl = await findExistingDuplicateUpload(optResult.sha256, safeFolder);
    if (existingUrl) {
      return apiSuccess(
        {
          url: existingUrl,
          fileName: path.basename(existingUrl),
          originalName: file.name,
          format: optResult.formatName,
          mimeType: optResult.mimeType,
          size: optResult.finalBytes,
          originalSize: optResult.originalBytes,
          optimized: optResult.optimized,
          deduplicated: true,
        },
        "Identical image already exists in Media Library — reused without duplicating disk space."
      );
    }

    // Derive canonical safe extension strictly from verified final bytes
    const safeExt = optResult.extension;
    const baseName = path
      .basename(file.name, path.extname(file.name))
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .substring(0, 40);
    const uniqueFileName = `${Date.now()}_${baseName}${safeExt}`;
    const fullPath = path.join(uploadDir, uniqueFileName);

    // Write final buffer to disk
    await fs.writeFile(fullPath, optResult.buffer);

    const publicUrl = `/uploads/${safeFolder}/${uniqueFileName}`;

    return apiCreated(
      {
        url: publicUrl,
        fileName: uniqueFileName,
        originalName: file.name,
        format: optResult.formatName,
        mimeType: optResult.mimeType,
        size: optResult.finalBytes,
        originalSize: optResult.originalBytes,
        optimized: optResult.optimized,
        deduplicated: false,
      },
      optResult.optimized
        ? "File losslessly optimized and saved to Media Library."
        : "File uploaded and validated successfully."
    );
  } catch (err: any) {
    console.error("Admin image upload failed:", err);
    return apiError(err.message || "Failed to upload image.", 500);
  }
}
