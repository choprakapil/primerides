import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import {
  getCurrentAdmin,
  hasAdminPermission,
  getAllowedCityTermsForAdmin,
  doesLeadMatchCityTerms,
  ADMIN_PERMISSIONS,
} from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";

/**
 * GET /api/v1/admin/leads
 * List all customer contact inquiries
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.LEADS_MANAGE)) {
      return apiError("Forbidden: You lack leads.manage permission.", 403);
    }

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "20", 10)));
    const skip = (page - 1) * limit;

    const allowedTerms = await getAllowedCityTermsForAdmin(admin);
    if (allowedTerms !== null) {
      const allLeads = await prisma.contactLead.findMany({
        where: { deleted_at: null },
        orderBy: { created_at: "desc" },
      });
      const scoped = allLeads.filter((l) =>
        doesLeadMatchCityTerms(`${l.subject || ""} ${l.message || ""}`, allowedTerms)
      );
      const paged = scoped.slice(skip, skip + limit);
      return apiSuccess({ leads: paged, pagination: { total: scoped.length, page, limit, pages: Math.ceil(scoped.length / limit) } });
    }

    const [leads, total] = await Promise.all([
      prisma.contactLead.findMany({
        where: { deleted_at: null },
        orderBy: { created_at: "desc" },
        take: limit,
        skip,
      }),
      prisma.contactLead.count({ where: { deleted_at: null } }),
    ]);

    return apiSuccess({ leads, pagination: { total, page, limit, pages: Math.ceil(total / limit) } });
  } catch (err: any) {
    return apiError(err.message || "Failed to fetch contact leads", 500);
  }
}

/**
 * PATCH /api/v1/admin/leads
 * Update lead status (e.g. new -> contacted -> converted)
 */
export async function PATCH(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.LEADS_MANAGE)) {
      return apiError("Forbidden: You lack leads.manage permission.", 403);
    }

    const body = await req.json().catch(() => ({}));
    const { id, status } = body;

    const ALLOWED_STATUSES = new Set(["new", "contacted", "converted", "closed"]);
    const nextStatus = typeof status === "string" ? status.trim().toLowerCase() : "";
    const leadId = parseInt(String(id), 10);
    if (!Number.isFinite(leadId) || leadId <= 0 || !ALLOWED_STATUSES.has(nextStatus)) {
      return apiError("Valid Lead ID and status (new, contacted, converted, closed) required.", 400);
    }

    const existing =
      typeof prisma.contactLead.findUnique === "function"
        ? await prisma.contactLead.findUnique({ where: { id: leadId } })
        : null;
    if (!existing || existing.deleted_at) {
      return apiError("Lead not found.", 404);
    }
    const allowedTermsPatch = await getAllowedCityTermsForAdmin(admin);
    if (
      !doesLeadMatchCityTerms(`${existing.subject || ""} ${existing.message || ""}`, allowedTermsPatch)
    ) {
      return apiError("Forbidden: Lead belongs to a city outside your assigned location scope.", 403);
    }

    const updated = await prisma.contactLead.update({
      where: { id: leadId },
      data: { status: nextStatus },
    });

    if (typeof prisma.auditLog?.create === "function") {
      await prisma.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "LEAD_STATUS_UPDATED",
          entity: "ContactLead",
          entity_id: leadId,
          before_state: { status: existing?.status ?? null },
          after_state: { status: updated.status },
        },
      });
    }

    return apiSuccess(updated, "Lead status updated.");
  } catch (err: any) {
    return apiError(err.message || "Failed to update lead", 500);
  }
}

/**
 * DELETE /api/v1/admin/leads?id=<leadId>
 * Soft-delete a contact inquiry lead
 */
export async function DELETE(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.LEADS_MANAGE)) {
      return apiError("Forbidden: You lack leads.manage permission.", 403);
    }

    const { searchParams } = new URL(req.url);
    const idParam = searchParams.get("id");
    const leadId = parseInt(String(idParam), 10);
    if (!Number.isFinite(leadId) || leadId <= 0) {
      return apiError("Valid Lead ID is required.", 400);
    }

    const existing = await prisma.contactLead.findUnique({ where: { id: leadId } });
    if (!existing || existing.deleted_at) {
      return apiError("Lead not found.", 404);
    }
    const allowedTermsDel = await getAllowedCityTermsForAdmin(admin);
    if (
      !doesLeadMatchCityTerms(`${existing.subject || ""} ${existing.message || ""}`, allowedTermsDel)
    ) {
      return apiError("Forbidden: Lead belongs to a city outside your assigned location scope.", 403);
    }

    await prisma.contactLead.update({
      where: { id: leadId },
      data: { deleted_at: new Date() },
    });

    await prisma.auditLog.create({
      data: {
        actor_id: admin.id,
        actor_type: "admin",
        action: "LEAD_DELETED",
        entity: "ContactLead",
        entity_id: leadId,
        before_state: { name: existing.name, phone: existing.phone, status: existing.status },
      },
    });

    return apiSuccess({ id: leadId }, "Lead deleted successfully.");
  } catch (err: any) {
    return apiError(err.message || "Failed to delete lead", 500);
  }
}
