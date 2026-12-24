"use client";

import React, { useEffect, useId } from "react";

interface CustomHeadTagsProps {
  html?: string | null;
}

/**
 * Safely injects admin-configured per-page <meta>, <link>, <style>, and <script> tags
 * into document.head when visiting a page, cleaning them up on route unmount.
 */
export default function CustomHeadTags({ html }: CustomHeadTagsProps) {
  const scopeId = useId();

  useEffect(() => {
    const raw = (html || "").trim();
    if (!raw || typeof document === "undefined") return;

    const template = document.createElement("template");
    template.innerHTML = raw;
    const inserted: HTMLElement[] = [];

    const appendTag = (node: Element) => {
      const tag = node.tagName.toLowerCase();
      if (!["meta", "link", "script", "style"].includes(tag)) return;

      const el = document.createElement(tag);
      for (const attr of Array.from(node.attributes)) {
        el.setAttribute(attr.name, attr.value);
      }
      el.setAttribute("data-custom-head-scope", scopeId);

      if (tag === "script" || tag === "style") {
        el.textContent = node.textContent || "";
      }

      document.head.appendChild(el);
      inserted.push(el);
    };

    for (const child of Array.from(template.content.children)) {
      appendTag(child);
    }

    return () => {
      for (const el of inserted) {
        if (el.parentNode) el.parentNode.removeChild(el);
      }
    };
  }, [html, scopeId]);

  // Also SSR-hoist <meta> and <link> tags when parseable for crawlers/view-source
  const raw = (html || "").trim();
  if (!raw) return null;

  const metaTags: Array<Record<string, string>> = [];
  const metaRegex = /<meta\s+([^>]*?)\s*\/?>/gi;
  let match: RegExpExecArray | null;
  while ((match = metaRegex.exec(raw)) !== null) {
    const attrs: Record<string, string> = {};
    const attrRegex = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = attrRegex.exec(match[1])) !== null) {
      attrs[attrMatch[1].toLowerCase()] = attrMatch[2] ?? attrMatch[3] ?? "";
    }
    if (Object.keys(attrs).length > 0) metaTags.push(attrs);
  }

  return (
    <>
      {metaTags.map((attrs, idx) => (
        <meta
          key={`seo-meta-${idx}`}
          {...(attrs.name ? { name: attrs.name } : {})}
          {...(attrs.property ? { property: attrs.property } : {})}
          {...(attrs["http-equiv"] ? { httpEquiv: attrs["http-equiv"] } : {})}
          {...(attrs.content !== undefined ? { content: attrs.content } : {})}
        />
      ))}
    </>
  );
}
