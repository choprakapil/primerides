import { NextRequest } from "next/server";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { getContactConfigAsync, saveContactConfigAsync, saveSiteSettingsAsync } from "@/server/settings";

/**
 * GET /api/v1/admin/cms/contact
 * Returns the persisted contact page and concierge desk configuration
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");
    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Forbidden: Missing cms/content permission.", 403);
    }

    const config = await getContactConfigAsync();
    return apiSuccess(config);
  } catch (error: any) {
    console.error("[API Admin Contact CMS GET] Error:", error);
    return apiError("Internal error loading contact configuration.", 500);
  }
}

/**
 * PUT /api/v1/admin/cms/contact
 * Updates and persists contact details, icons, and office address CRUD list
 */
export async function PUT(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");
    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Forbidden: Missing cms/content permission.", 403);
    }

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Forbidden: You lack content.manage permission.", 403);
    }

    const body = await req.json().catch(() => null);
    if (!body) return apiError("Invalid request body.", 400);

    const updated = await saveContactConfigAsync({
      eyebrowIcon: body.eyebrowIcon,
      eyebrow: body.eyebrow,
      title: body.title,
      subtitle: body.subtitle,
      hubsHeading: body.hubsHeading,
      hubsCardIcon: body.hubsCardIcon,
      formTitle: body.formTitle,
      formSubtitle: body.formSubtitle,
      submitButtonText: body.submitButtonText,
      submitIcon: body.submitIcon,
      formFooterNote: body.formFooterNote,
      phone: body.phone,
      phoneIcon: body.phoneIcon,
      whatsapp: body.whatsapp,
      whatsappIcon: body.whatsappIcon,
      email: body.email,
      emailIcon: body.emailIcon,
      supportEmail: body.supportEmail,
      offices: Array.isArray(body.offices) ? body.offices : undefined,
    });

    const firstThree = updated.offices || [];
    await saveSiteSettingsAsync({
      phone: updated.phone,
      whatsapp: updated.whatsapp,
      email: updated.email,
      supportEmail: updated.supportEmail,
      addresses: {
        delhi: firstThree[0]?.address || "",
        gurgaon: firstThree[1]?.address || "",
        lucknow: firstThree[2]?.address || "",
      },
    });

    return apiSuccess(updated, "Contact & office addresses saved and published successfully.");
  } catch (error: any) {
    console.error("[API Admin Contact CMS PUT] Error:", error);
    return apiError(error.message || "Failed to update contact settings.", 500);
  }
}
