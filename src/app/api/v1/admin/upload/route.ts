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

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8MB

// WS4-D2 (owner-approved): server-side folder -> permission mapping.
// Unknown folders are rejected with 400 before any filesystem write.
const UPLOAD_FOLDER_PERMISSIONS = {
  cars: ADMIN_PERMISSIONS.FLEET_MANAGE,
  blogs: ADMIN_PERMISSIONS.CONTENT_MANAGE,
  cms: ADMIN_PERMISSIONS.CONTENT_MANAGE,
  banners: ADMIN_PERMISSIONS.CONTENT_MANAGE,
  logo: ADMIN_PERMISSIONS.CONTENT_MANAGE,
  hero: ADMIN_PERMISSIONS.CONTENT_MANAGE,
  categories: ADMIN_PERMISSIONS.CONTENT_MANAGE,
} as const;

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
      return apiError("No file provided. Please attach an image file.", 400);
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return apiError("File exceeds maximum allowed size of 8MB.", 400);
    }

    // Convert to Buffer for binary magic-bytes inspection
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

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
