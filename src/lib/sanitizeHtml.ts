/**
 * Sanitizes rich HTML authored via CKEditor (SEO prose / bottom blocks)
 * by removing script/iframe/object/embed tags, inline event handlers, and javascript: URIs
 * while preserving safe editorial markup (headings, paragraphs, links, lists, tables).
 */
export function sanitizeRichHtml(rawHtml: string | null | undefined): string {
  const input = (rawHtml || "").trim();
  if (!input) return "";

  return input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, "")
    .replace(/<embed[\s\S]*?>/gi, "")
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript\s*:/gi, "");
}
