import { cookies, headers } from "next/headers";
import { prisma } from "../db/client";
import { verifyAccessToken } from "./jwt";
import { apiError, apiUnauthorized } from "../utils/api-response";
import {
  ADMIN_PERMISSIONS,
  ALL_PERMISSIONS,
  normalizeAllowedLocationIds,
  type AdminPermission,
} from "@/lib/adminRbac";

export { ADMIN_PERMISSIONS, ALL_PERMISSIONS, type AdminPermission };

export interface CurrentAdmin {
  id: number;
  username: string;
  email: string;
  name: string;
  role: string;
  permissions: AdminPermission[];
  allowedLocationIds: number[] | null;
  isActive: boolean;
}

export function isLocationScopedAdmin(admin: Pick<CurrentAdmin, "role" | "allowedLocationIds"> | null | undefined): boolean {
  if (!admin || admin.role === "superadmin") return false;
  return Array.isArray(admin.allowedLocationIds);
}

export function hasLocationAccess(
  admin: Pick<CurrentAdmin, "role" | "allowedLocationIds"> | null | undefined,
  locationId: number | null | undefined
): boolean {
  if (!admin) return false;
  if (admin.role === "superadmin" || admin.allowedLocationIds === null) return true;
  if (!locationId || !Number.isFinite(Number(locationId))) return false;
  return admin.allowedLocationIds.includes(Number(locationId));
}

export function getLocationScopeWhere(
  admin: Pick<CurrentAdmin, "role" | "allowedLocationIds"> | null | undefined,
  field: string = "location_id"
): Record<string, any> {
  if (!admin || admin.role === "superadmin" || admin.allowedLocationIds === null) {
    return {};
  }
  return { [field]: { in: admin.allowedLocationIds } };
}

export async function getAllowedCityTermsForAdmin(
  admin: Pick<CurrentAdmin, "role" | "allowedLocationIds"> | null | undefined
): Promise<string[] | null> {
  if (!admin || admin.role === "superadmin" || admin.allowedLocationIds === null) {
    return null;
  }
  if (admin.allowedLocationIds.length === 0) return [];
  const rows = await prisma.location.findMany({
    where: { id: { in: admin.allowedLocationIds } },
    select: { city: true, name: true, slug: true },
  });
  const terms = new Set<string>();
  for (const row of rows) {
    for (const val of [row.city, row.name, row.slug]) {
      const cleaned = String(val || "").trim().toLowerCase();
      if (cleaned) terms.add(cleaned);
    }
    const stripped = String(row.city || "")
      .replace(/^self\s*drive\s*car\s*rental\s*(in|at)?\s*/i, "")
      .trim()
      .toLowerCase();
    if (stripped) terms.add(stripped);
  }
  return Array.from(terms);
}

export function doesLeadMatchCityTerms(
  pickupCity: string | null | undefined,
  allowedTerms: string[] | null
): boolean {
  if (allowedTerms === null) return true;
  if (allowedTerms.length === 0) return false;
  const target = String(pickupCity || "").trim().toLowerCase();
  if (!target) return false;
  return allowedTerms.some((term) => target.includes(term) || term.includes(target));
}

/**
 * Checks if an admin possesses a given permission (or if they are superadmin).
 */
export function hasAdminPermission(
  admin: { role: string; permissions?: any },
  permission: AdminPermission | AdminPermission[]
): boolean {
  if (!admin) return false;
  if (admin.role === "superadmin") return true;

  const raw = admin.permissions;
  const userPerms: string[] = Array.isArray(raw) ? raw : typeof raw === "string" ? JSON.parse(raw) : [];

  if (userPerms.includes("*")) return true;

  if (Array.isArray(permission)) {
    return permission.some((p) => userPerms.includes(p));
  }

  return userPerms.includes(permission);
}

/**
 * Resolves current admin user from Authorization header OR HTTP-only cookie 'primerides_admin_token'.
 */
export async function getCurrentAdmin(
  req?: Request | { headers?: Headers | { get(name: string): string | null }; cookies?: any }
): Promise<CurrentAdmin | null> {
  try {
    let token: string | undefined;

    // A. Check Authorization Bearer Header
    let authHeader: string | null | undefined = null;
    if (req && "headers" in req && req.headers) {
      if (typeof (req.headers as any).get === "function") {
        authHeader = (req.headers as any).get("authorization");
      }
    } else {
      try {
        const headerList = await headers();
        authHeader = headerList.get("authorization");
      } catch {
        // Outside Next.js request context (e.g. testing)
      }
    }

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
    }

    // B. Check Cookie if no Bearer header
    if (!token) {
      if (req && "cookies" in req && req.cookies) {
        if (typeof (req.cookies as any).get === "function") {
          token = (req.cookies as any).get("primerides_admin_token")?.value;
        }
      } else {
        try {
          const cookieStore = await cookies();
          token = cookieStore.get("primerides_admin_token")?.value;
        } catch {
          // Outside Next.js request context
        }
      }
    }

    if (!token) return null;

    const payload = await verifyAccessToken(token);
    if (!payload || payload.type !== "admin") return null;

    if (payload.sessionId) {
      const session = await prisma.session.findUnique({
        where: { id: payload.sessionId },
        select: { is_revoked: true, expires_at: true, user_id: true, user_type: true },
      });
      if (
        !session ||
        session.is_revoked ||
        session.expires_at <= new Date() ||
        session.user_id !== payload.id ||
        session.user_type !== "admin"
      ) {
        return null;
      }
    }

    const admin = await prisma.adminUser.findUnique({
      where: { id: payload.id, deleted_at: null },
      select: {
        id: true,
        username: true,
        email: true,
        name: true,
        role: true,
        permissions: true,
        allowed_location_ids: true,
        is_active: true,
      },
    });

    if (!admin || !admin.is_active) return null;

    const raw = admin.permissions;
    const permissions: AdminPermission[] = admin.role === "superadmin"
      ? (Object.values(ADMIN_PERMISSIONS) as AdminPermission[])
      : (Array.isArray(raw) ? raw : typeof raw === "string" ? JSON.parse(raw) : []);

    const allowedLocationIds = normalizeAllowedLocationIds(
      (admin as any).allowed_location_ids,
      admin.role
    );

    return {
      id: admin.id,
      username: admin.username,
      email: admin.email,
      name: admin.name,
      role: admin.role,
      permissions,
      allowedLocationIds,
      isActive: admin.is_active,
    };
  } catch (err) {
    console.error("Error resolving current admin:", err);
    return null;
  }
}

/**
 * Guard that enforces an admin is authenticated with the specified permission.
 */
export async function requireAdminPermission(
  permission: AdminPermission | AdminPermission[],
  req?: Request | { headers?: Headers | { get(name: string): string | null }; cookies?: any }
): Promise<CurrentAdmin> {
  const admin = await getCurrentAdmin(req);
  if (!admin) {
    throw new Error("UNAUTHORIZED: Please sign in as an administrator.");
  }

  if (!hasAdminPermission(admin, permission)) {
    const needed = Array.isArray(permission) ? permission.join(" or ") : permission;
    throw new Error(`FORBIDDEN: You lack the required permission (${needed}) to access this resource.`);
  }

  return admin;
}

/**
 * Authorizes an admin HTTP request and returns either the authenticated admin
 * or a standardized 401/403 API error response without throwing.
 */
export async function authorizeAdminPermission(
  permission: AdminPermission | AdminPermission[],
  req?: Request | { headers?: Headers | { get(name: string): string | null }; cookies?: any }
) {
  const admin = await getCurrentAdmin(req);
  if (!admin) {
    return {
      admin: null,
      errorResponse: apiUnauthorized("Admin authentication required."),
    } as const;
  }

  if (!hasAdminPermission(admin, permission)) {
    const needed = Array.isArray(permission) ? permission.join(" or ") : permission;
    return {
      admin: null,
      errorResponse: apiError(`Forbidden: You lack the required permission (${needed}).`, 403),
    } as const;
  }

  return { admin, errorResponse: null } as const;
}
