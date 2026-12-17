"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X, ArrowRight } from "lucide-react";

interface AnnouncementBarData {
  enabled: boolean;
  badgeText: string;
  text: string;
  linkText: string;
  linkUrl: string;
}

function resolveSafeHref(raw: string | undefined): string {
  const val = (raw || "").trim();
  if (!val) return "/cars";
  if (val.startsWith("/")) return val;
  if (/^https?:\/\//i.test(val)) return val;
  return "/cars";
}

export default function AnnouncementBar() {
  const [banner, setBanner] = useState<AnnouncementBarData | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/cms/settings", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.success) return;
        const ab = json.data?.announcementBar;
        if (ab && ab.enabled && typeof ab.text === "string" && ab.text.trim()) {
          setBanner({
            enabled: true,
            badgeText: String(ab.badgeText || "").trim(),
            text: ab.text.trim(),
            linkText: String(ab.linkText || "").trim(),
            linkUrl: resolveSafeHref(ab.linkUrl),
          });
        } else {
          setBanner(null);
        }
      })
      .catch(() => {
        if (active) setBanner(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const isVisible = Boolean(banner?.enabled && banner.text && !dismissed);

  useEffect(() => {
    const root = document.documentElement;
    if (!isVisible) {
      delete root.dataset.announcementActive;
      root.style.removeProperty("--pr-announcement-h");
      return;
    }

    const el = barRef.current;
    if (!el) return;

    const syncHeight = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      root.dataset.announcementActive = "true";
      root.style.setProperty("--pr-announcement-h", `${h}px`);
    };

    syncHeight();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(syncHeight);
      ro.observe(el);
    }
    window.addEventListener("resize", syncHeight);

    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", syncHeight);
      delete root.dataset.announcementActive;
      root.style.removeProperty("--pr-announcement-h");
    };
  }, [isVisible, banner?.text, banner?.badgeText, banner?.linkText]);

  if (!isVisible || !banner) return null;

  const isExternal = /^https?:\/\//i.test(banner.linkUrl);

  return (
    <div ref={barRef} className="pr-announcement-bar" role="region" aria-label="Announcement">
      <div className="pr-announcement-inner">
        {banner.badgeText ? (
          <span className="pr-announcement-badge">{banner.badgeText}</span>
        ) : null}
        <p className="pr-announcement-text">{banner.text}</p>
        {banner.linkText ? (
          isExternal ? (
            <a
              href={banner.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="pr-announcement-cta"
            >
              <span>{banner.linkText}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <Link href={banner.linkUrl} className="pr-announcement-cta">
              <span>{banner.linkText}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </Link>
          )
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="pr-announcement-close"
        aria-label="Dismiss announcement"
      >
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
