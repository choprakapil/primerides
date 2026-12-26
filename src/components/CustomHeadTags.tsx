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

      // Skip tags already SSR-hoisted in JSX so DOM never contains duplicate head nodes
      if (tag === "meta" || tag === "link") return;
      if (
        tag === "script" &&
        node.getAttribute("type")?.toLowerCase() === "application/ld+json" &&
        (node.textContent || "").trim()
      ) {
        return;
      }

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

  // Also SSR-hoist <meta>, <link>, and JSON-LD <script> tags when parseable for crawlers/view-source
  const raw = (html || "").trim();
  if (!raw) return null;

  const parseAttrs = (rawAttrText: string) => {
    const attrs: Record<string, string> = {};
    const attrRegex = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = attrRegex.exec(rawAttrText)) !== null) {
      attrs[attrMatch[1].toLowerCase()] = attrMatch[2] ?? attrMatch[3] ?? "";
    }
    return attrs;
  };

  const metaTags: Array<Record<string, string>> = [];
  const metaRegex = /<meta\s+([^>]*?)\s*\/?>/gi;
  let match: RegExpExecArray | null;
  while ((match = metaRegex.exec(raw)) !== null) {
    const attrs = parseAttrs(match[1]);
    if (Object.keys(attrs).length > 0) metaTags.push(attrs);
  }

  const linkTags: Array<Record<string, string>> = [];
  const linkRegex = /<link\s+([^>]*?)\s*\/?>/gi;
  while ((match = linkRegex.exec(raw)) !== null) {
    const attrs = parseAttrs(match[1]);
    if (attrs.rel && attrs.href) linkTags.push(attrs);
  }

  const jsonLdScripts: string[] = [];
  const ldRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  while ((match = ldRegex.exec(raw)) !== null) {
    const body = (match[1] || "").trim();
    if (body) jsonLdScripts.push(body);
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
      {linkTags.map((attrs, idx) => (
        <link
          key={`seo-link-${idx}`}
          rel={attrs.rel}
          href={attrs.href}
          {...(attrs.hreflang ? { hrefLang: attrs.hreflang } : {})}
        />
      ))}
      {jsonLdScripts.map((json, idx) => (
        <script
          key={`seo-ld-${idx}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: json }}
        />
      ))}
    </>
  );
}
