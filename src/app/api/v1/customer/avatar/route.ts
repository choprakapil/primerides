import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { prisma } from "@/server/db/client";
import { getCurrentCustomer } from "@/server/auth/customer";
import { detectImageBinarySignature } from "@/server/storage";
import { apiCreated, apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { uploadRateLimiter } from "@/lib/rateLimit";

const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const AVATAR_DIR = path.join(process.cwd(), "public", "uploads", "avatars");
const SAFE_AVATAR_FILE_RE = /^customer_(\d+)_\d+\.(jpg|png|webp)$/;

function mimeTypeFromExt(ext: string): string {
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return "image/jpeg";
}

function extractSafeAvatarFileName(avatarUrl?: string | null): string | null {
  if (!avatarUrl) return null;
  try {
    const queryIdx = avatarUrl.indexOf("?f=");
    if (queryIdx !== -1) {
      const candidate = avatarUrl.slice(queryIdx + 3).split("&")[0];
      if (SAFE_AVATAR_FILE_RE.test(candidate)) return candidate;
    }
    const base = path.basename(avatarUrl);
    if (SAFE_AVATAR_FILE_RE.test(base)) return base;
  } catch {}
  return null;
}

async function removeAvatarFileIfOwned(avatarUrl: string | null | undefined, customerId: number) {
  const fileName = extractSafeAvatarFileName(avatarUrl);
  if (!fileName) return;
  const match = fileName.match(SAFE_AVATAR_FILE_RE);
  if (!match || Number(match[1]) !== customerId) return;
  try {
    await fs.unlink(path.join(AVATAR_DIR, fileName));
  } catch {}
}

/**
 * GET /api/v1/customer/avatar?f=customer_12_1700000000.jpg
 * Serves validated customer profile photos directly from disk so uploads work
 * immediately without Next.js build manifest reloads.
 */
export async function GET(req: NextRequest) {
  const fileParam = req.nextUrl.searchParams.get("f") || "";
  const match = fileParam.match(SAFE_AVATAR_FILE_RE);
  if (!match) {
    return apiError("Invalid avatar file reference.", 400);
  }

  try {
    const filePath = path.join(AVATAR_DIR, fileParam);
    const data = await fs.readFile(filePath);
    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": mimeTypeFromExt(match[2]),
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch {
    return apiError("Avatar not found.", 404);
  }
}

/**
 * POST /api/v1/customer/avatar
 * Uploads and validates the signed-in customer's profile photo.
 */
export async function POST(req: NextRequest) {
  const rateLimitResult = await uploadRateLimiter(req);
  if (rateLimitResult) return rateLimitResult;

  try {
    const customer = await getCurrentCustomer(req);
    if (!customer) {
      return apiUnauthorized("Please sign in to upload a profile photo.");
    }

    const contentType = req.headers.get("content-type") || "";
    let buffer: Buffer;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File | null;
      if (!file) {
        return apiError("Please choose an image file to upload.", 400);
      }
      if (file.size <= 0 || file.size > MAX_AVATAR_SIZE_BYTES) {
        return apiError("Profile photo must be under 5 MB.", 400);
      }
      buffer = Buffer.from(await file.arrayBuffer());
    } else if (contentType.includes("application/json")) {
      const body = await req.json().catch(() => ({}));
      const rawBase64 = typeof body?.fileBase64 === "string" ? body.fileBase64 : "";
      const stripped = rawBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "").trim();
      if (!stripped) {
        return apiError("Please select an image file to upload.", 400);
      }
      buffer = Buffer.from(stripped, "base64");
      if (buffer.length <= 0 || buffer.length > MAX_AVATAR_SIZE_BYTES) {
        return apiError("Profile photo must be under 5 MB.", 400);
      }
    } else {
      return apiError("Expected multipart/form-data or base64 JSON upload.", 400);
    }

    const verifiedFormat = detectImageBinarySignature(buffer);
    if (!verifiedFormat) {
      return apiError("Only valid JPEG, PNG, or WebP images are supported.", 400);
    }

    await fs.mkdir(AVATAR_DIR, { recursive: true });
    const fileName = `customer_${customer.id}_${Date.now()}${verifiedFormat.extension}`;
    await fs.writeFile(path.join(AVATAR_DIR, fileName), buffer);

    const avatarUrl = `/api/v1/customer/avatar?f=${encodeURIComponent(fileName)}`;
    const previousAvatarUrl = customer.avatarUrl;

    await prisma.customerUser.update({
      where: { id: customer.id },
      data: { avatar_url: avatarUrl },
    });

    await removeAvatarFileIfOwned(previousAvatarUrl, customer.id);

    return apiCreated({ avatarUrl }, "Profile photo updated.");
  } catch (err: any) {
    console.error("Customer avatar upload failed:", err);
    return apiError(err.message || "Failed to upload profile photo.", 500);
  }
}

/**
 * DELETE /api/v1/customer/avatar
 * Removes the signed-in customer's profile photo.
 */
export async function DELETE(req: NextRequest) {
  try {
    const customer = await getCurrentCustomer(req);
    if (!customer) {
      return apiUnauthorized("Please sign in first.");
    }

    const previousAvatarUrl = customer.avatarUrl;
    await prisma.customerUser.update({
      where: { id: customer.id },
      data: { avatar_url: null },
    });

    await removeAvatarFileIfOwned(previousAvatarUrl, customer.id);
    return apiSuccess({ avatarUrl: null }, "Profile photo removed.");
  } catch (err: any) {
    console.error("Customer avatar removal failed:", err);
    return apiError(err.message || "Failed to remove profile photo.", 500);
  }
}
