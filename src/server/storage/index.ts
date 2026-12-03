import fs from "fs";
import path from "path";
import crypto from "crypto";

const STORAGE_ROOT = path.join(process.cwd(), "storage");
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const SIGNING_SECRET = process.env.JWT_SECRET || "primerides-document-secure-signing-secret";

export interface DetectedImageFormat {
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  extension: ".jpg" | ".png" | ".webp";
  formatName: "JPEG" | "PNG" | "WebP";
}

export interface SaveDocumentResult {
  storageKey: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
}

/**
 * Inspects the raw binary buffer magic bytes to verify genuine image signatures.
 * Does NOT trust client-supplied Content-Type headers or file extensions.
 *
 * Supported Signatures:
 * - JPEG: FF D8 FF
 * - PNG:  89 50 4E 47 0D 0A 1A 0A
 * - WebP: 52 49 46 46 (RIFF) at offset 0-3 AND 57 45 42 50 (WEBP) at offset 8-11
 */
export function detectImageBinarySignature(buffer: Buffer): DetectedImageFormat | null {
  if (!buffer || buffer.length < 12) {
    return null;
  }

  // 1. JPEG check: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: "image/jpeg", extension: ".jpg", formatName: "JPEG" };
  }

  // 2. PNG check: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: "image/png", extension: ".png", formatName: "PNG" };
  }

  // 3. WebP check: "RIFF" [bytes 0-3] ... "WEBP" [bytes 8-11]
  const isRiff =
    buffer[0] === 0x52 && // R
    buffer[1] === 0x49 && // I
    buffer[2] === 0x46 && // F
    buffer[3] === 0x46;   // F

  const isWebp =
    buffer[8] === 0x57 &&  // W
    buffer[9] === 0x45 &&  // E
    buffer[10] === 0x42 && // B
    buffer[11] === 0x50;   // P

  if (isRiff && isWebp) {
    return { mimeType: "image/webp", extension: ".webp", formatName: "WebP" };
  }

  return null;
}

/**
 * Saves a document file securely in local private storage (outside public/).
 * Validates actual binary signature, strictly derives storage extension from magic bytes,
 * and enforces the 5MB size limit.
 */
export async function savePrivateDocument(params: {
  buffer: Buffer;
  originalName: string;
  mimeType?: string;
  customerId: number;
  type: string;
}): Promise<SaveDocumentResult> {
  const { buffer, originalName, customerId, type } = params;

  // 1. Enforce Size Ceiling before disk operations
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new Error("File exceeds maximum allowed size of 5 MB.");
  }

  // 2. Validate Real Binary Magic Bytes (deep binary inspection)
  const verifiedFormat = detectImageBinarySignature(buffer);
  if (!verifiedFormat) {
    throw new Error(
      "Invalid or corrupted file content. Binary signature does not match allowed image formats (JPEG, PNG, WebP)."
    );
  }

  // 3. Force canonical extension and MIME type from verified binary signature
  // (Prevents extension spoofing such as malicious.php or shell.sh named as .png)
  const safeExtension = verifiedFormat.extension;
  const canonicalMimeType = verifiedFormat.mimeType;

  // 4. Construct safe private storage key
  const randomSuffix = crypto.randomBytes(8).toString("hex");
  const cleanType = type.replace(/[^a-zA-Z0-9_-]/g, "");
  const relativeKey = path.join(
    "documents",
    `cust_${customerId}`,
    `${cleanType}_${Date.now()}_${randomSuffix}${safeExtension}`
  );
  const absolutePath = path.join(STORAGE_ROOT, relativeKey);

  // Ensure directory exists
  const parentDir = path.dirname(absolutePath);
  if (!fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true });
  }

  // 5. Write to private disk
  await fs.promises.writeFile(absolutePath, buffer);

  // Sanitize original file name for logging / metadata
  const sanitizedFileName = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, "_");

  return {
    storageKey: relativeKey,
    fileName: sanitizedFileName,
    mimeType: canonicalMimeType,
    fileSize: buffer.length,
  };
}

/**
 * Reads a private document buffer from disk.
 */
export async function readPrivateDocument(storageKey: string): Promise<{ buffer: Buffer; mimeType: string } | null> {
  // Prevent directory traversal
  const normalizedKey = path.normalize(storageKey).replace(/^[./\\]+/, "");
  const absolutePath = path.join(STORAGE_ROOT, normalizedKey);

  if (!fs.existsSync(absolutePath)) {
    return null;
  }

  const buffer = await fs.promises.readFile(absolutePath);
  
  // Re-verify binary format on read
  const detected = detectImageBinarySignature(buffer);
  const mimeType = detected ? detected.mimeType : "application/octet-stream";

  return { buffer, mimeType };
}

/**
 * Generates an HMAC signed token for short-lived private document viewing.
 */
export function generateDocumentSignedUrl(documentId: number, userOrAdminId: number | string, expiresInSeconds = 3600): string {
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const payload = `${documentId}:${userOrAdminId}:${expiresAt}`;
  const signature = crypto.createHmac("sha256", SIGNING_SECRET).update(payload).digest("hex");
  const token = Buffer.from(JSON.stringify({ documentId, userOrAdminId, expiresAt, signature })).toString("base64url");
  
  return `/api/v1/documents/${documentId}/file?token=${token}`;
}

/**
 * Verifies a signed document token.
 */
export function verifyDocumentSignedToken(documentId: number, tokenString: string): boolean {
  try {
    const json = JSON.parse(Buffer.from(tokenString, "base64url").toString("utf8"));
    const { documentId: docId, userOrAdminId, expiresAt, signature } = json;

    if (docId !== documentId) return false;
    if (Math.floor(Date.now() / 1000) > expiresAt) return false;

    const payload = `${docId}:${userOrAdminId}:${expiresAt}`;
    const expectedSignature = crypto.createHmac("sha256", SIGNING_SECRET).update(payload).digest("hex");

    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));
  } catch {
    return false;
  }
}

/**
 * Deletes a private document file from disk to prevent storage leaks and purge orphaned files.
 */
export async function deletePrivateDocument(storageKey: string): Promise<boolean> {
  try {
    if (!storageKey) return false;
    const normalizedKey = path.normalize(storageKey).replace(/^[./\\]+/, "");
    const absolutePath = path.join(STORAGE_ROOT, normalizedKey);

    // Prevent directory traversal escape
    if (!absolutePath.startsWith(STORAGE_ROOT)) {
      return false;
    }

    if (fs.existsSync(absolutePath)) {
      await fs.promises.unlink(absolutePath);
      return true;
    }
    return false;
  } catch (err) {
    console.error(`[Storage] Failed to delete private document ${storageKey}:`, err);
    return false;
  }
}

/**
 * Returns the absolute filesystem path for a storage key.
 */
export function getAbsoluteStoragePath(storageKey: string): string {
  const normalizedKey = path.normalize(storageKey).replace(/^[./\\]+/, "");
  return path.join(STORAGE_ROOT, normalizedKey);
}


