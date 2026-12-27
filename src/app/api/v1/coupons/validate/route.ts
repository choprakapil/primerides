import { NextRequest } from "next/server";
import { validateCoupon } from "@/server/booking";
import { getCurrentCustomer } from "@/server/auth/customer";
import { publicApiRateLimiter } from "@/lib/rateLimit";
import { apiError, apiSuccess } from "@/server/utils/api-response";

/**
 * POST /api/v1/coupons/validate
 * Validates a coupon code against an entered booking gross amount.
 * Returns discount calculations and coupon details.
 */
export async function POST(req: NextRequest) {
  const rateLimitResult = await publicApiRateLimiter(req);
  if (rateLimitResult) return rateLimitResult;
  try {
    const body = await req.json().catch(() => ({}));
    const { code, amount, platform: bodyPlatform } = body;

    if (!code || typeof code !== "string" || !code.trim()) {
      return apiError("Please enter a promo code.", 400);
    }

    const grossAmount = Number(amount);
    if (isNaN(grossAmount) || grossAmount <= 0) {
      return apiError("Invalid booking amount for coupon calculation.", 400);
    }

    const sessionCustomer = await getCurrentCustomer(req).catch(() => null);
    const headerPlatform = req.headers.get("x-client-platform");
    const targetPlatform = String(bodyPlatform || headerPlatform || "web").trim().toLowerCase();

    const result = await validateCoupon(code.trim(), grossAmount, {
      customerId: sessionCustomer?.id,
      phone: sessionCustomer?.phone,
      platform: targetPlatform,
    });

    if (!result.valid) {
      return apiError(result.error || "Invalid coupon code.", 400);
    }

    return apiSuccess(
      {
        code: result.coupon?.code,
        description: result.coupon?.description,
        discountType: result.discountType,
        discountValue: result.discountValue,
        discountAmount: result.discountAmount,
        applicablePlatforms: result.coupon?.applicable_platforms,
        newUsersOnly: result.coupon?.new_users_only,
        perUserLimit: result.coupon?.per_user_limit,
        grossAmount,
        netPayableAmount: result.netPayableAmount,
      },
      `Coupon ${result.coupon?.code} applied successfully! You saved ₹${result.discountAmount?.toLocaleString("en-IN")}.`
    );
  } catch (err: any) {
    console.error("Coupon validation error:", err);
    return apiError(err.message || "Failed to validate coupon", 500);
  }
}
