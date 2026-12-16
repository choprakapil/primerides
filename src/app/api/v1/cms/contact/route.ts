import { apiError, apiSuccess } from "@/server/utils/api-response";
import { getContactConfigAsync } from "@/server/settings";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * GET /api/v1/cms/contact
 * Public, non-sensitive contact content sourced from the CMS database record.
 */
export async function GET() {
  try {
    return apiSuccess(await getContactConfigAsync());
  } catch (err: any) {
    return apiError(err.message || "Failed to load contact configuration", 500);
  }
}
