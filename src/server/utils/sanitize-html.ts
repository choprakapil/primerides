/**
 * WS6.2 — conservative allowlist HTML sanitizer for stored blog content.
 *
 * No HTML-sanitizer dependency exists in this project, and adding one was
 * out of scope for this slice. This tokenizer-based sanitizer:
 * - allows a fixed set of formatting tags (p, strong, em, a, img, lists, …)
 * - drops dangerous elements WITH their contents (script/style/iframe/…)
 * - strips event handlers, style, and all non-allowlisted attributes
 * - only permits http(s)/mailto/relative URL schemes in href/src
 * - escapes all text nodes (entities in source text render literally)
 *
 * It is fail-closed: anything unparsed or unrecognized is dropped/escaped.
 */

const ALLOWED_TAGS = new Set([
  "p", "br", "strong", "b", "em", "i", "u", "s", "small", "sub", "sup",
  "ul", "ol", "li", "h2", "h3", "h4", "blockquote", "code", "pre",
  "a", "img", "span", "div", "hr",
]);

const DROP_WITH_CONTENT = new Set([
  "script", "style", "iframe", "object", "template", "svg",
  "math", "title", "textarea", "form", "button", "select",
  "frame", "frameset", "applet", "video", "audio",
]);

// Void/raw-text-adjacent dangerous tags: tag dropped, no content semantics.
const DROP_TAG_ONLY = new Set(["embed", "source", "link", "meta", "base"]);

const VOID_TAGS = new Set(["br", "hr", "img"]);

function escapeText(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttrValue(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Decodes the entity forms browsers decode in attribute values (numeric,
 * hex, and the named entities abused for scheme smuggling) so URL scheme
 * validation runs on the value the browser will actually navigate to.
 */
function decodeHtmlEntities(value: string): string {
  return value.replace(
    /&(#x[0-9a-fA-F]+|#\d+|colon|tab|newline|sol|amp|lt|gt|quot);/gi,
    (_m, entity: string) => {
      const lower = entity.toLowerCase();
      if (lower.startsWith("#x")) {
        const code = parseInt(lower.slice(2), 16);
        return Number.isFinite(code) ? String.fromCodePoint(code) : _m;
      }
      if (lower.startsWith("#")) {
        const code = parseInt(lower.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : _m;
      }
      switch (lower) {
        case "colon": return ":";
        case "tab": return "\t";
        case "newline": return "\n";
        case "sol": return "/";
        case "amp": return "&";
        case "lt": return "<";
        case "gt": return ">";
        case "quot": return '"';
        default: return _m;
      }
    }
  );
}

function isSafeUrl(rawValue: string): boolean {
  const decoded = decodeHtmlEntities(rawValue);
  const value = decoded.replace(/[\u0000-\u0020]+/g, "").trim();
  if (!value) return false;
  // Protocol-relative and backslash tricks are never trusted.
  if (value.startsWith("//") || value.startsWith("/\\") || value.startsWith("\\")) return false;
  if (/^https:\/\//i.test(value) || /^http:\/\//i.test(value)) return true;
  if (/^mailto:/i.test(value)) return true;
  if (value.startsWith("/") || value.startsWith("#")) return true;
  // Reject scheme-like values (javascript:, data:, vbscript:, …).
  return !/^[a-z][a-z0-9+.-]*:/i.test(value);
}

function parseAttributes(raw: string): Array<[string, string]> {
  const attrs: Array<[string, string]> = [];
  const re = /([a-zA-Z][a-zA-Z0-9_-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`<>\/=]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    const name = m[1].toLowerCase();
    const value = m[2] ?? m[3] ?? m[4] ?? "";
    attrs.push([name, value]);
  }
  return attrs;
}

function filterAttributes(tag: string, attrs: Array<[string, string]>): string {
  const kept: string[] = [];
  const seen = new Set<string>(); // first occurrence wins (browser parsing)
  for (const [name, value] of attrs) {
    if (seen.has(name)) continue;
    seen.add(name);
    if (name.startsWith("on") || name === "style") continue;
    if (name === "class") {
      if (/^[a-zA-Z0-9 _-]+$/.test(value)) kept.push(`class="${escapeAttrValue(value)}"`);
      continue;
    }
    if (tag === "a" && name === "href" && isSafeUrl(value)) {
      kept.push(`href="${escapeAttrValue(decodeHtmlEntities(value).trim())}"`);
      continue;
    }
    if (tag === "img" && name === "src" && isSafeUrl(value)) {
      kept.push(`src="${escapeAttrValue(decodeHtmlEntities(value).trim())}"`);
      continue;
    }
    if (tag === "img" && name === "alt") {
      kept.push(`alt="${escapeAttrValue(value)}"`);
      continue;
    }
  }
  return kept.length ? " " + kept.join(" ") : "";
}

export function sanitizeBlogHtml(html: string): string {
  if (!html) return "";
  let result = "";
  const openStack: string[] = [];
  const dropStack: string[] = []; // nested drop-content tracking (fail-closed)
  let i = 0;

  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt === -1) {
      if (dropStack.length === 0) result += escapeText(html.slice(i));
      break;
    }
    if (lt > i && dropStack.length === 0) result += escapeText(html.slice(i, lt));

    // Comments / declarations: drop entirely.
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      i = end === -1 ? html.length : end + 3;
      continue;
    }
    if (html.startsWith("<!", lt) || html.startsWith("<?", lt)) {
      const end = html.indexOf(">", lt + 2);
      i = end === -1 ? html.length : end + 1;
      continue;
    }

    // Find tag end, respecting quoted attribute values.
    let j = lt + 1;
    let quote: string | null = null;
    while (j < html.length) {
      const ch = html[j];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        break;
      }
      j++;
    }
    if (j >= html.length) {
      // Unterminated '<' — treat rest as text.
      if (dropStack.length === 0) result += escapeText(html.slice(lt));
      break;
    }

    const rawTag = html.slice(lt + 1, j);
    i = j + 1;

    const closingMatch = rawTag.match(/^\s*\/\s*([a-zA-Z][a-zA-Z0-9-]*)/);
    const openingMatch = rawTag.match(/^\s*([a-zA-Z][a-zA-Z0-9-]*)/);
    if (!openingMatch && !closingMatch) {
      // '<' not starting a valid tag — escape it as text and continue
      // scanning from the next character (do not consume up to '>').
      if (dropStack.length === 0) result += "&lt;";
      i = lt + 1;
      continue;
    }

    if (closingMatch) {
      const tag = closingMatch[1].toLowerCase();
      if (DROP_WITH_CONTENT.has(tag)) {
        const idx = dropStack.lastIndexOf(tag);
        if (idx !== -1) dropStack.length = idx;
        continue;
      }
      if (dropStack.length > 0 || !ALLOWED_TAGS.has(tag) || VOID_TAGS.has(tag)) continue;
      const idx = openStack.lastIndexOf(tag);
      if (idx === -1) continue; // stray closer — drop
      while (openStack.length > idx) {
        result += `</${openStack.pop()}>`;
      }
      continue;
    }

    const tag = openingMatch![1].toLowerCase();
    const selfClosing = /\/\s*$/.test(rawTag);

    if (DROP_WITH_CONTENT.has(tag)) {
      // Ignore self-closing syntax: browsers treat script/style/etc. as
      // containers regardless of a trailing slash — fail closed. While
      // already dropping, nested drop-tags are raw content (not elements),
      // so they must not push a second level (first closer wins, as in
      // browser raw-text parsing).
      if (dropStack.length === 0) dropStack.push(tag);
      continue;
    }
    if (DROP_TAG_ONLY.has(tag)) continue;
    if (dropStack.length > 0) continue;
    if (!ALLOWED_TAGS.has(tag)) continue; // drop tag, keep inner text

    const attrRaw = rawTag.slice(openingMatch![0].length);
    const attrs = filterAttributes(tag, parseAttributes(attrRaw.replace(/\/\s*$/, "")));
    if (VOID_TAGS.has(tag)) {
      result += `<${tag}${attrs}>`;
    } else if (selfClosing) {
      result += `<${tag}${attrs}></${tag}>`;
    } else {
      result += `<${tag}${attrs}>`;
      openStack.push(tag);
    }
  }

  while (openStack.length) {
    result += `</${openStack.pop()}>`;
  }
  return result;
}
