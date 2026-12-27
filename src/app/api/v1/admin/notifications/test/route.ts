import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { dispatchWhatsAppViaVeblika } from "@/server/notifications";

/**
 * POST /api/v1/admin/notifications/test
 * Dispatches a single test WhatsApp message via Veblika and returns the live gateway outcome.
 */
export async function POST(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, [ADMIN_PERMISSIONS.CONTENT_MANAGE, ADMIN_PERMISSIONS.ADMINS_MANAGE])) {
      return apiError("Forbidden: You lack content.manage or admins.manage permission to test WhatsApp delivery.", 403);
    }

    const body = await req.json().catch(() => ({}));
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const mode = body.mode === "template" ? "template" : "text";
    const templateName = typeof body.templateName === "string" ? body.templateName.trim() : "";
    const language = typeof body.language === "string" && body.language.trim() ? body.language.trim() : "en";
    const message =
      typeof body.message === "string" && body.message.trim()
        ? body.message.trim()
        : "PrimeRides Veblika test notification.";
    const bodyParams = Array.isArray(body.bodyParams)
      ? body.bodyParams.map((p: unknown) => String(p ?? ""))
      : [];
    const customButtons = Array.isArray(body.buttons)
      ? body.buttons
          .filter((b: any) => b && typeof b.sub_type === "string" && b.text !== undefined)
          .map((b: any) => ({ sub_type: String(b.sub_type), text: String(b.text) }))
      : typeof body.buttonText === "string" && body.buttonText.trim()
        ? [{ sub_type: "url", text: body.buttonText.trim() }]
        : templateName.toLowerCase().includes("otp") && bodyParams.length > 0
          ? [{ sub_type: "url", text: bodyParams[0] }]
          : undefined;

    if (!phone || phone.replace(/[^0-9]/g, "").length < 10) {
      return apiError("Please enter a valid 10-digit WhatsApp number to test.", 400);
    }

    if (mode === "template" && !templateName) {
      return apiError("Template name is required when testing in Template mode.", 400);
    }

    const result = await dispatchWhatsAppViaVeblika(
      phone,
      message,
      mode === "template"
        ? {
            name: templateName,
            language,
            bodyParams,
            ...(customButtons && customButtons.length > 0 ? { buttons: customButtons } : {}),
          }
        : undefined
    );

    await prisma.auditLog
      .create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "WHATSAPP_TEST_DISPATCH",
          entity: "NotificationSettings",
          entity_id: 0,
          after_state: {
            mode: result.mode,
            sent: result.sent,
            templateName: mode === "template" ? templateName : null,
            statusCode: result.statusCode || null,
            errorType: result.errorType || null,
          },
        },
      })
      .catch(() => {});

    return apiSuccess(
      result,
      result.sent
        ? "WhatsApp test message dispatched via Veblika."
        : result.error || "Veblika dispatch returned an error."
    );
  } catch (err: any) {
    return apiError(err.message || "Failed to execute WhatsApp test dispatch", 500);
  }
}
