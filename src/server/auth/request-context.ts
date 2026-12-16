/**
 * WS4-S5 trusted request-context policy (P1-SUP-003).
 *
 * Authentication identity is derived ONLY from the explicitly passed
 * request's `Authorization: Bearer …` header or its HTTP-only session
 * cookie. Forwarded headers (`X-Forwarded-For`, `X-Forwarded-Proto`,
 * `X-Forwarded-Host`, `Host`) are NEVER consulted for identity — they are
 * client-spoofable unless a trusted proxy terminates them, and no trust
 * decision may be made implicitly here. (IP-based rate limiting consumes
 * forwarded headers separately and is owned by WS12, not this helper.)
 *
 * Fail-safe behavior: missing/malformed headers or cookies yield
 * `undefined` (no token), never a guessed identity.
 */
export type RequestLike =
  | Request
  | {
      headers?: Headers | { get(name: string): string | null } | Record<string, string | undefined>;
      cookies?: any;
    };

export function extractBearerToken(req?: RequestLike): string | undefined {
  const headers: any = (req as any)?.headers;
  if (!headers) return undefined;
  const authHeader =
    typeof headers.get === "function" ? headers.get("authorization") : headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    return authHeader.substring(7) || undefined;
  }
  return undefined;
}

export function extractCookieToken(req: RequestLike | undefined, cookieName: string): string | undefined {
  const cookies: any = (req as any)?.cookies;
  if (!cookies) return undefined;
  if (typeof cookies.get === "function") {
    return cookies.get(cookieName)?.value || undefined;
  }
  if (typeof cookies === "object") {
    const value = cookies[cookieName];
    if (typeof value === "string") return value || undefined;
    return value?.value || undefined;
  }
  return undefined;
}
