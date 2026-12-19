const DEFAULT_PRODUCTION_SITE_URL = "https://new.primerides.in";

const ALLOWED_PUBLIC_HOSTS = new Set<string>([
  "new.primerides.in",
  "primerides.in",
  "www.primerides.in",
  "localhost:3000",
  "127.0.0.1:3000",
]);

function isLoopbackUrlOrHost(value: string): boolean {
  const clean = value.trim().toLowerCase();
  return /^(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?(\/|$)/i.test(clean);
}

/**
 * Resolves the canonical public website base URL (e.g. https://new.primerides.in)
 * without leaking internal 127.0.0.1/localhost bindings in production links.
 */
export function getPublicSiteUrl(fallbackOrigin?: string): string {
  const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (envUrl && !isLoopbackUrlOrHost(envUrl)) {
    return envUrl.replace(/\/+$/, "");
  }

  if (fallbackOrigin && !isLoopbackUrlOrHost(fallbackOrigin)) {
    return fallbackOrigin.replace(/\/+$/, "");
  }

  if (process.env.NODE_ENV === "production") {
    return DEFAULT_PRODUCTION_SITE_URL;
  }

  return envUrl ? envUrl.replace(/\/+$/, "") : "http://localhost:3000";
}

function getAllowedHosts(): Set<string> {
  const hosts = new Set<string>(ALLOWED_PUBLIC_HOSTS);
  const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (envUrl) {
    try {
      hosts.add(new URL(envUrl).host.toLowerCase());
    } catch {}
  }
  return hosts;
}

/**
 * Resolves an absolute redirect URL for Edge Middleware while honoring reverse-proxy
 * headers only for allowlisted domains (preventing host-header open redirects AND
 * preventing Nginx proxy_pass loopback leaks like http://127.0.0.1:3000).
 */
export function resolveSafeRedirectUrl(
  req: { url: string; headers: { get(name: string): string | null } },
  targetPath: string,
  searchParams?: Record<string, string>
): URL {
  const allowedHosts = getAllowedHosts();
  const fwdHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase() || "";
  const hostHeader = req.headers.get("host")?.split(",")[0]?.trim().toLowerCase() || "";
  const fwdProtoRaw = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() || "";

  let reqUrl: URL;
  try {
    reqUrl = new URL(req.url);
  } catch {
    reqUrl = new URL(DEFAULT_PRODUCTION_SITE_URL);
  }

  let origin = reqUrl.origin;

  if (fwdHost && allowedHosts.has(fwdHost) && !isLoopbackUrlOrHost(fwdHost)) {
    const proto = fwdProtoRaw === "http" ? "http" : "https";
    origin = `${proto}://${fwdHost}`;
  } else if (hostHeader && allowedHosts.has(hostHeader) && !isLoopbackUrlOrHost(hostHeader)) {
    const proto = fwdProtoRaw === "http" ? "http" : "https";
    origin = `${proto}://${hostHeader}`;
  } else if (isLoopbackUrlOrHost(reqUrl.host)) {
    const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
    if (envUrl && !isLoopbackUrlOrHost(envUrl)) {
      origin = envUrl.replace(/\/+$/, "");
    } else if (process.env.NODE_ENV === "production") {
      origin = DEFAULT_PRODUCTION_SITE_URL;
    }
  }

  const dest = new URL(targetPath, origin);
  if (searchParams) {
    for (const [k, v] of Object.entries(searchParams)) {
      dest.searchParams.set(k, v);
    }
  }
  return dest;
}
