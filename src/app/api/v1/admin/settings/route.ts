import { NextRequest } from "next/server";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { getSiteSettingsAsync, saveSiteSettingsAsync, DEFAULT_SITE_SETTINGS } from "@/server/settings";

// WS7.2 strict allowlist: only canonical ExtendedSiteSettings keys (plus the
// legacy `siteName` alias accepted by the saver) may be written. Unknown or
// server-controlled keys are rejected — never silently persisted.
const ALLOWED_SETTINGS_KEYS = new Set<string>([
  ...Object.keys(DEFAULT_SITE_SETTINGS),
  "siteName",
]);

/**
 * GET /api/v1/admin/settings
 * Fetch current site configuration and contact details
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.ADMINS_MANAGE)) {
      return apiError("Insufficient permission to view site settings.", 403);
    }

    const rawSettings = (await getSiteSettingsAsync()) as unknown as Record<string, unknown>;
    const sanitized: Record<string, unknown> = {};
    for (const key of Object.keys(DEFAULT_SITE_SETTINGS)) {
      if (rawSettings[key] !== undefined) {
        sanitized[key] = rawSettings[key];
      }
    }
    return apiSuccess(sanitized);
  } catch (err: any) {
    return apiError(err.message || "Failed to fetch settings", 500);
  }
}

/**
 * PUT /api/v1/admin/settings
 * Update site configuration (phone, whatsapp, address, social, tax compliance, etc.)
 */
export async function PUT(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.ADMINS_MANAGE)) {
      return apiError("Insufficient permission to modify site settings.", 403);
    }

    const body = await req.json().catch(() => ({}));

    // WS7.2 allowlist enforcement (before any persistence).
    const unknownKeys = Object.keys(body).filter((k) => !ALLOWED_SETTINGS_KEYS.has(k));
    if (unknownKeys.length > 0) {
      return apiError(`Unknown setting(s): ${unknownKeys.join(", ")}`, 400);
    }

    // Tax Settings Validation (Issue #15)
    if (body.gstRatePercentage !== undefined && body.gstRatePercentage !== null) {
      const rate = Number(body.gstRatePercentage);
      if (isNaN(rate) || rate < 0 || rate > 100) {
        return apiError("GST rate percentage must be a valid number between 0 and 100.", 400);
      }
      body.gstRatePercentage = rate;
    }

    if (body.cgstRatePercentage !== undefined && body.cgstRatePercentage !== null) {
      const cgst = Number(body.cgstRatePercentage);
      if (isNaN(cgst) || cgst < 0 || cgst > 100) {
        return apiError("CGST rate percentage must be a valid number between 0 and 100.", 400);
      }
      body.cgstRatePercentage = cgst;
    }

    if (body.sgstRatePercentage !== undefined && body.sgstRatePercentage !== null) {
      const sgst = Number(body.sgstRatePercentage);
      if (isNaN(sgst) || sgst < 0 || sgst > 100) {
        return apiError("SGST rate percentage must be a valid number between 0 and 100.", 400);
      }
      body.sgstRatePercentage = sgst;
    }

    if (body.igstRatePercentage !== undefined && body.igstRatePercentage !== null) {
      const igst = Number(body.igstRatePercentage);
      if (isNaN(igst) || igst < 0 || igst > 100) {
        return apiError("IGST rate percentage must be a valid number between 0 and 100.", 400);
      }
      body.igstRatePercentage = igst;
    }

    if (body.gstNumber !== undefined && body.gstNumber !== null) {
      const cleanGstin = String(body.gstNumber).trim().toUpperCase();
      if (cleanGstin.length > 0 && cleanGstin.length < 10) {
        return apiError("GSTIN must be at least 10 characters long.", 400);
      }
      body.gstNumber = cleanGstin;
    }

    if (body.sacCode !== undefined && body.sacCode !== null) {
      body.sacCode = String(body.sacCode).trim();
    }

    if (body.legalCorporateName !== undefined && body.legalCorporateName !== null) {
      body.legalCorporateName = String(body.legalCorporateName).trim();
    }

    // WS7.2 type/range validation against canonical defaults.
    for (const [key, value] of Object.entries(body)) {
      if (value === undefined || value === null) continue;
      const defaultValue = (DEFAULT_SITE_SETTINGS as unknown as Record<string, unknown>)[key];
      if (key === "siteName") {
        if (typeof value !== "string") return apiError("siteName must be a string.", 400);
        continue;
      }
      if (typeof defaultValue === "string" && typeof value !== "string") {
        return apiError(`${key} must be a string.`, 400);
      }
      if (typeof defaultValue === "number") {
        const num = Number(value);
        if (!Number.isFinite(num) || num < 0) {
          return apiError(`${key} must be a non-negative number.`, 400);
        }
        body[key] = num;
      }
      if (defaultValue !== null && typeof defaultValue === "object") {
        if (typeof value !== "object" || Array.isArray(value)) {
          return apiError(`${key} must be an object.`, 400);
        }
        for (const nested of Object.values(value as Record<string, unknown>)) {
          if (typeof nested !== "string") {
            return apiError(`${key} values must be strings.`, 400);
          }
        }
      }
    }

    const updated = await saveSiteSettingsAsync(body);

    return apiSuccess(updated, "Site configuration saved successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to save settings", 500);
  }
}
