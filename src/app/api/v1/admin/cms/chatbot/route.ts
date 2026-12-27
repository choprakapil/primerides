import { NextRequest } from "next/server";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { getFaqChatbotConfigAsync, saveFaqChatbotConfigAsync } from "@/server/settings";

/**
 * GET /api/v1/admin/cms/chatbot
 * Returns FAQ Assistant Chatbot widget settings.
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");
    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Forbidden: Missing cms/content permission.", 403);
    }

    const config = await getFaqChatbotConfigAsync();
    return apiSuccess(config);
  } catch (error: any) {
    console.error("[API Admin Chatbot CMS GET] Error:", error);
    return apiError("Failed to load FAQ chatbot configuration.", 500);
  }
}

/**
 * PUT /api/v1/admin/cms/chatbot
 * Updates FAQ Assistant Chatbot widget settings.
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
    if (!body || typeof body !== "object") {
      return apiError("Invalid request body.", 400);
    }

    const updated = await saveFaqChatbotConfigAsync({
      enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
      launcherLabel: typeof body.launcherLabel === "string" ? body.launcherLabel : undefined,
      botName: typeof body.botName === "string" ? body.botName : undefined,
      subtitle: typeof body.subtitle === "string" ? body.subtitle : undefined,
      welcomeMessage: typeof body.welcomeMessage === "string" ? body.welcomeMessage : undefined,
      whatsappCtaLabel: typeof body.whatsappCtaLabel === "string" ? body.whatsappCtaLabel : undefined,
      whatsappNumber: typeof body.whatsappNumber === "string" ? body.whatsappNumber : undefined,
      whatsappPrefillPrefix:
        typeof body.whatsappPrefillPrefix === "string" ? body.whatsappPrefillPrefix : undefined,
      askAnotherLabel: typeof body.askAnotherLabel === "string" ? body.askAnotherLabel : undefined,
    });

    return apiSuccess(updated, "FAQ Chatbot configuration saved successfully.");
  } catch (error: any) {
    console.error("[API Admin Chatbot CMS PUT] Error:", error);
    return apiError(error.message || "Failed to save FAQ chatbot configuration.", 500);
  }
}
