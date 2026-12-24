import { apiError, apiSuccess } from "@/server/utils/api-response";
import { getHeaderConfigAsync } from "@/server/settings";

/**
 * GET /api/v1/cms/header
 * Public endpoint returning header navigation links and action buttons
 */
export async function GET() {
  try {
    const config = await getHeaderConfigAsync();
    return apiSuccess(config);
  } catch (err: any) {
    return apiError(err.message || "Failed to load header configuration", 500);
  }
}
