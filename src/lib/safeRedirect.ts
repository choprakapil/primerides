/**
 * Sanitizes an internal redirect/callback target so protocol-relative URLs
 * ("//evil.com"), backslashes ("/\\evil.com"), or external schemes never cause
 * open redirects after login/verification.
 */
export function sanitizeInternalCallbackUrl(
  rawUrl?: string | null,
  fallback: string = "/account"
): string {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return fallback;
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    /[\u0000-\u001f]/.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}
