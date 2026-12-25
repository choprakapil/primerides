import React from "react";

interface AdminPageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  actions,
  icon,
  className = "",
}: AdminPageHeaderProps) {
  return (
    <div
      className={`dash-page-header-bar mb-5 pb-3.5 border-b border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3.5 ${className}`}
    >
      <div className="flex items-start gap-3 min-w-0">
        {icon && (
          <div className="w-10 h-10 rounded-xl bg-amber-50/90 border border-[#e6cf8b] flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          {eyebrow && (
            <span className="inline-block text-[10.5px] font-extrabold uppercase tracking-[0.09em] text-[#8d6910] mb-0.5">
              {eyebrow}
            </span>
          )}
          <h1 className="font-heading text-lg sm:text-xl font-black text-[#090e1a] leading-tight tracking-tight mb-0">
            {title}
          </h1>
          {description && (
            <p className="text-xs text-slate-500 font-medium mt-0.5 mb-0 leading-snug max-w-2xl">
              {description}
            </p>
          )}
        </div>
      </div>

      {actions && (
        <div className="dash-page-actions flex flex-wrap items-center md:justify-end gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}

export const PageHeader = AdminPageHeader;
export default AdminPageHeader;
