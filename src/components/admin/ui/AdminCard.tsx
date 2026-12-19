import React from "react";

export type AdminCardVariant = "default" | "dark" | "gold-glow";

interface AdminCardProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
  variant?: AdminCardVariant;
  style?: React.CSSProperties;
}

export default function AdminCard({
  children,
  title,
  subtitle,
  action,
  className = "",
  variant = "default",
  style,
}: AdminCardProps) {
  const variantClass =
    variant === "dark"
      ? "pr-admin-card pr-admin-card--dark"
      : variant === "gold-glow"
      ? "pr-admin-card pr-admin-card--glow"
      : "pr-admin-card";

  // Prevent outer Bootstrap p-4/p-5/p-6 from stacking on top of .card-body p-4,
  // and forward space-y-* spacing helpers to .card-body where children live.
  const tokens = className.split(/\s+/).filter(Boolean);
  const hasZeroPad = tokens.includes("p-0");
  const bodySpaceClasses = tokens.filter((t) => /^space-y-/.test(t)).join(" ");
  const outerClasses = tokens
    .filter((t) => !/^p-[0-9]+$/.test(t) && !/^space-y-/.test(t))
    .join(" ");

  return (
    <div className={`card ${variantClass} ${outerClasses}`.trim()} style={style}>
      {(title || action) && (
        <div
          className={`card-header d-flex align-items-center justify-content-between py-3 px-4 border-bottom bg-transparent ${
            variant === "dark" ? "border-white/10" : ""
          }`}
        >
          <div>
            {title && (
              <h5
                className={`card-title mb-0 fw-bold ${
                  variant === "dark" ? "text-white" : "text-dark"
                }`}
              >
                {title}
              </h5>
            )}
            {subtitle && (
              <small
                className={`d-block mt-0.5 ${
                  variant === "dark" ? "text-slate-300" : "text-muted"
                }`}
              >
                {subtitle}
              </small>
            )}
          </div>
          {action && <div className="card-action">{action}</div>}
        </div>
      )}
      <div className={`card-body ${hasZeroPad ? "p-0" : "p-4"} ${bodySpaceClasses}`.trim()}>
        {children}
      </div>
    </div>
  );
}
