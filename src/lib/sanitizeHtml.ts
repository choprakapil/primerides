import sanitizeHtml from "sanitize-html";

const RICH_HTML_ALLOWED_TAGS = [
  "p",
  "div",
  "span",
  "br",
  "hr",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "del",
  "ins",
  "mark",
  "small",
  "sub",
  "sup",
  "blockquote",
  "pre",
  "code",
  "ul",
  "ol",
  "li",
  "dl",
  "dt",
  "dd",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "caption",
  "figure",
  "figcaption",
  "a",
  "img",
];

const SVG_ALLOWED_TAGS = [
  "svg",
  "g",
  "path",
  "circle",
  "rect",
  "line",
  "polyline",
  "polygon",
  "ellipse",
  "defs",
  "linearGradient",
  "radialGradient",
  "stop",
  "clipPath",
  "title",
];

const SVG_COMMON_ATTRS = [
  "id",
  "class",
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "stroke-opacity",
  "opacity",
  "transform",
  "clip-path",
];

/**
 * Sanitizes rich HTML authored via CKEditor (SEO prose / blog content / policies)
 * using parser-based allowlist sanitization (sanitize-html).
 */
export function sanitizeRichHtml(rawHtml: string | null | undefined): string {
  const input = (rawHtml || "").trim();
  if (!input) return "";

  return sanitizeHtml(input, {
    allowedTags: RICH_HTML_ALLOWED_TAGS,
    allowedAttributes: {
      "*": ["class", "id"],
      a: ["href", "name", "target", "rel", "title"],
      img: ["src", "alt", "title", "width", "height", "loading"],
      th: ["colspan", "rowspan", "scope"],
      td: ["colspan", "rowspan"],
      ol: ["start", "type"],
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: {
      img: ["http", "https", "data"],
    },
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        const next: Record<string, string> = { ...attribs };
        if (next.target === "_blank") {
          next.rel = "noopener noreferrer";
        }
        return { tagName, attribs: next };
      },
      img: (tagName, attribs) => {
        const src = (attribs.src || "").trim();
        if (src.startsWith("data:") && !/^data:image\/(?:png|jpeg|jpg|webp|gif|avif);base64,/i.test(src)) {
          return { tagName, attribs: { ...attribs, src: "" } };
        }
        return { tagName, attribs };
      },
    },
  });
}

/**
 * Strict parser-based allowlist sanitizer for inline/uploaded SVG icons.
 * Drops scripts, foreignObject, animate, use, style tags, and event/href attributes.
 */
export function sanitizeSvgMarkup(rawSvg: string | null | undefined): string {
  const raw = (rawSvg || "").trim();
  if (!raw || !/<svg[\s>]/i.test(raw)) return "";

  const cleaned = sanitizeHtml(raw, {
    allowedTags: SVG_ALLOWED_TAGS,
    allowedAttributes: {
      svg: [
        "xmlns",
        "viewBox",
        "width",
        "height",
        "fill",
        "stroke",
        "stroke-width",
        "stroke-linecap",
        "stroke-linejoin",
        "class",
        "aria-hidden",
        "role",
      ],
      g: SVG_COMMON_ATTRS,
      path: [...SVG_COMMON_ATTRS, "d"],
      circle: [...SVG_COMMON_ATTRS, "cx", "cy", "r"],
      ellipse: [...SVG_COMMON_ATTRS, "cx", "cy", "rx", "ry"],
      rect: [...SVG_COMMON_ATTRS, "x", "y", "width", "height", "rx", "ry"],
      line: [...SVG_COMMON_ATTRS, "x1", "y1", "x2", "y2"],
      polyline: [...SVG_COMMON_ATTRS, "points"],
      polygon: [...SVG_COMMON_ATTRS, "points"],
      linearGradient: ["id", "x1", "y1", "x2", "y2", "gradientUnits"],
      radialGradient: ["id", "cx", "cy", "r", "fx", "fy", "gradientUnits"],
      stop: ["offset", "stop-color", "stop-opacity"],
      clipPath: ["id"],
      defs: [],
      title: [],
    },
    allowedSchemes: [],
    allowProtocolRelative: false,
    parser: {
      xmlMode: true,
      decodeEntities: true,
    },
  }).trim();

  if (!/<svg[\s>]/i.test(cleaned)) return "";
  return cleaned;
}
