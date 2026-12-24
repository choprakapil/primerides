"use client";

import React from "react";
import { MotionIcon } from "motion-icons-react";

interface SiteIconProps {
  icon?: string | null;
  fallback?: string;
  className?: string;
  size?: number;
  strokeWidth?: number;
  alt?: string;
}

function sanitizeInlineSvg(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
}

/**
 * Universal renderer for all PrimeRides icons:
 * 1. Image / SVG URLs (/uploads/..., /assets/..., https://..., data:image/...)
 * 2. Inline <svg>...</svg> markup pasted from Iconify / Heroicons / Lucide
 * 3. FontAwesome classes ("fa-solid fa-car", "fa-car", "fas fa-...")
 * 4. Lucide / MotionIcon symbol names ("ShieldCheck", "MapPin", etc.)
 */
export default function SiteIcon({
  icon,
  fallback = "Sparkles",
  className = "",
  size = 18,
  strokeWidth = 2,
  alt = "icon",
}: SiteIconProps) {
  const value = (icon || fallback || "").trim();
  if (!value) return null;

  // 1. Uploaded image or SVG path / URL
  if (
    value.startsWith("/") ||
    value.startsWith("http://") ||
    value.startsWith("https://") ||
    value.startsWith("data:image/")
  ) {
    return (
      <img
        src={value}
        alt={alt}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={`object-contain shrink-0 inline-block ${className}`}
      />
    );
  }

  // 2. Inline <svg> snippet
  if (value.startsWith("<svg") || value.startsWith("<?xml")) {
    const clean = sanitizeInlineSvg(value);
    return (
      <span
        aria-hidden="true"
        style={{ width: size, height: size }}
        className={`inline-flex items-center justify-center shrink-0 [&>svg]:w-full [&>svg]:h-full ${className}`}
        dangerouslySetInnerHTML={{ __html: clean }}
      />
    );
  }

  // 3. FontAwesome class string
  if (
    value.includes("fa-") ||
    value.startsWith("fa ") ||
    value.startsWith("fas ") ||
    value.startsWith("far ") ||
    value.startsWith("fab ")
  ) {
    const normalizedFa =
      value.includes("fa-solid") ||
      value.includes("fa-regular") ||
      value.includes("fa-brands") ||
      value.startsWith("fas ") ||
      value.startsWith("far ") ||
      value.startsWith("fab ")
        ? value
        : `fa-solid ${value}`;
    return (
      <i
        aria-hidden="true"
        style={{ fontSize: `${Math.max(12, Math.round(size * 0.9))}px`, lineHeight: 1 }}
        className={`${normalizedFa} shrink-0 inline-flex items-center justify-center ${className}`}
      />
    );
  }

  // 4. Default to MotionIcon (Lucide name)
  return (
    <MotionIcon
      name={value as any}
      size={size}
      className={`shrink-0 ${className}`}
    />
  );
}
