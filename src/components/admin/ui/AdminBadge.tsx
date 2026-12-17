import React from "react";

export type AdminBadgeVariant =
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "neutral"
  | "primary"
  | "brand";

interface AdminBadgeProps {
  children: React.ReactNode;
  variant?: AdminBadgeVariant;
  size?: "sm" | "md";
  dot?: boolean;
  className?: string;
}

export default function AdminBadge({
  children,
  variant = "neutral",
  size = "md",
  dot = false,
  className = "",
}: AdminBadgeProps) {
  const variantMap: Record<AdminBadgeVariant, string> = {
    success: "bg-emerald-50 text-emerald-800 border border-emerald-300",
    warning: "bg-amber-50 text-amber-900 border border-amber-300",
    danger: "bg-rose-50 text-rose-800 border border-rose-300",
    info: "bg-sky-50 text-sky-800 border border-sky-300",
    primary: "bg-blue-50 text-blue-800 border border-blue-300",
    brand: "bg-amber-50 text-amber-900 border border-amber-300",
    neutral: "bg-slate-100 text-slate-700 border border-slate-300",
  };

  const sizeClass = size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs";

  return (
    <span className={`badge rounded-pill font-semibold d-inline-flex align-items-center gap-1.5 ${variantMap[variant]} ${sizeClass} ${className}`}>
      {dot && (
        <span
          className="rounded-circle shrink-0"
          style={{ width: "5px", height: "5px", backgroundColor: "currentColor" }}
        />
      )}
      <span>{children}</span>
    </span>
  );
}

export type BadgeVariant = AdminBadgeVariant;
