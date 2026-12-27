import { NextRequest } from "next/server";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";
import { sendAdminPushBroadcast } from "@/server/notifications/push";

/**
 * POST /api/v1/admin/notifications/push
 * Sends a targeted test push notification or broadcasts an offer/announcement to all active mobile devices.
 */
export async function POST(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, [ADMIN_PERMISSIONS.CONTENT_MANAGE, ADMIN_PERMISSIONS.ADMINS_MANAGE])) {
      return apiError("Insufficient permission to send mobile push notifications.", 403);
    }

    const body = await req.json().catch(() => ({}));
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const message = typeof body?.body === "string" ? body.body.trim() : "";
    const route = typeof body?.route === "string" ? body.route.trim() : "/(tabs)";
    const testPhoneOrCustomerId =
      typeof body?.testPhoneOrCustomerId === "string" ? body.testPhoneOrCustomerId.trim() : undefined;

    if (!title || !message) {
      return apiError("Both Push Title and Message are required.", 400);
    }

    const result = await sendAdminPushBroadcast({
      title,
      body: message,
      route,
      testPhoneOrCustomerId,
    });

    return apiSuccess(
      result,
      result.mode === "test"
        ? `Test push queued to ${result.targetedDevices} device(s) and recorded in customer inbox.`
        : `Broadcast push sent across ${result.targetedDevices} active device(s) & in-app inbox.`
    );
  } catch (err: any) {
    return apiError(err?.message || "Failed to dispatch mobile push.", 500);
  }
}
