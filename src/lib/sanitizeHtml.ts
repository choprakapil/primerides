function decodeHtmlEntitiesQuick(str: string): string {
  return str
    .replace(/&#(\d+);?/g, (_, dec) => String.fromCharCode(Number(dec) || 0))
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16) || 0))
    .replace(/&colon;/gi, ":")
    .replace(/&newline;/gi, "")
    .replace(/&tab;/gi, "");
}

const DANGEROUS_TAG_RE =
  /<\/?(?:script|iframe|object|embed|applet|foreignObject|style|link|meta|base|form|input|button|textarea|select|animate|animateTransform|animateMotion|set)\b[^>]*>/gi;

const DANGEROUS_PAIRED_RE =
  /<(script|iframe|object|embed|foreignObject|style|applet)\b[\s\S]*?<\/\1\s*>/gi;

/**
 * Sanitizes rich HTML authored via CKEditor (SEO prose / blog content / policies)
 * using iterative fixed-point dangerous-tag stripping, slash/quote-safe attribute sanitization,
 * and entity-decoded URI protocol blocking.
 */
export function sanitizeRichHtml(rawHtml: string | null | undefined): string {
  let output = (rawHtml || "").trim();
  if (!output) return "";

  let prev = "";
  let guard = 0;
  while (output !== prev && guard < 6) {
    prev = output;
    guard += 1;
    output = output
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(DANGEROUS_PAIRED_RE, "")
      .replace(DANGEROUS_TAG_RE, "")
      .replace(/([\s/])on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "$1")
      .replace(/([\s/])on[a-z0-9_-]+\b(?=\s|>|\/)/gi, "$1")
      .replace(/\s(href|src|xlink:href|action|formaction|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (full, attr, q1, q2, q3) => {
        const val = decodeHtmlEntitiesQuick((q1 ?? q2 ?? q3 ?? "").replace(/[\u0000-\u0020]+/g, ""));
        if (/^(?:javascript|vbscript|data\s*:\s*text\/html)/i.test(val)) {
          return ` ${attr}="#"`;
        }
        return full;
      });
  }

  return output.replace(/javascript\s*:/gi, "");
}
