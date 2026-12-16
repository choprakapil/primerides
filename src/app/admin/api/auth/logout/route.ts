import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { revokeSessionByAccessToken } from "@/server/auth/tokens";

/**
 * POST-only admin logout (WS4-S7, owner decision D5): revokes the
 * server-side session when the token carries one, then clears the cookie.
 * GET is intentionally not implemented (405) — logout must never be a
 * GET-reachable, CSRF-able action. The session cookie is SameSite=Lax,
 * matching the customer logout convention.
 */
export async function POST(req: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("primerides_admin_token")?.value;
  if (token) {
    try {
      await revokeSessionByAccessToken(token);
    } catch {
      // Best-effort revocation; cookie clearing below always runs.
    }
  }
  cookieStore.delete("primerides_admin_token");
  // Use a relative Location redirect (303 See Other -> GET) so browsers behind
  // Nginx reverse proxies stay on the exact public domain instead of req.url's 127.0.0.1/localhost.
  const response = new NextResponse(null, {
    status: 303,
    headers: {
      Location: "/admin/login",
    },
  });
  response.cookies.delete("primerides_admin_token");
  return response;
}
