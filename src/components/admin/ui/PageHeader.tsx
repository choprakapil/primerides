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
  // If actions exist, render them as a clean top-aligned action bar.
  // Eyebrow, Title, Description are removed per user request to eliminate heading clutter across admin tabs.
  if (!actions) {
    return null;
  }

  return (
    <div className={`dash-page-actions-bar mb-3 d-flex justify-content-end align-items-center ${className}`}>
      <div className="dash-page-actions d-flex flex-wrap align-items-center justify-content-end gap-2">
        {actions}
      </div>
    </div>
  );
}

export const PageHeader = AdminPageHeader;
export default AdminPageHeader;
