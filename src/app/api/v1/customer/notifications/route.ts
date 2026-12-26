import { NextRequest } from "next/server";
import { getCurrentCustomer } from "@/server/auth/customer";
import {
  getCustomerInboxNotifications,
  markCustomerInboxRead,
} from "@/server/notifications/push";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/customer/notifications
 * Returns personalized booking/payment/KYC alerts + promo broadcasts for the signed-in customer.
 */
export async function GET(req: NextRequest) {
  try {
    const customer = await getCurrentCustomer(req);
    if (!customer) {
      return apiUnauthorized("Sign in to view notifications.");
    }

    const inbox = await getCustomerInboxNotifications(customer.id);
    return apiSuccess(inbox);
  } catch (err: any) {
    return apiError(err?.message || "Failed to load notifications.", 500);
  }
}

/**
 * PATCH /api/v1/customer/notifications
 * Marks all customer inbox items as read.
 */
export async function PATCH(req: NextRequest) {
  try {
    const customer = await getCurrentCustomer(req);
    if (!customer) {
      return apiUnauthorized("Sign in required.");
    }

    const body = await req.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : undefined;
    await markCustomerInboxRead(customer.id, id || undefined);
    return apiSuccess({ readAll: !id, id: id || null });
  } catch (err: any) {
    return apiError(err?.message || "Failed to update notifications.", 500);
  }
}
