"use client";

import React, { useEffect } from "react";
import { RefreshCw, AlertTriangle } from "lucide-react";

/**
 * Segment-level error boundary inside AdminShell so the sidebar & header stay
 * responsive and a stale chunk after deployment can be recovered with 1 click.
 */
export default function AdminErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isChunkError =
    error?.name === "ChunkLoadError" ||
    /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module/i.test(
      error?.message || ""
    );

  useEffect(() => {
    console.error("[Admin Error Boundary]:", error);
  }, [error]);

  return (
    <div className="dash-page-container py-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8 max-w-xl mx-auto text-center shadow-2xs">
        <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto mb-3">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <h3 className="text-[#090e1a] mb-1">
          {isChunkError ? "New Admin Update Available" : "Something Interrupted This View"}
        </h3>
        <p className="text-xs text-slate-600 mb-5">
          {isChunkError
            ? "A newer build was deployed while this tab was open. Reload the page to fetch the latest scripts and continue seamlessly."
            : "This workspace view encountered a temporary error. You can retry loading it or refresh the page."}
        </p>
        <div className="d-flex flex-wrap items-center justify-content-center gap-2.5">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn btn-primary btn-sm pr-btn-pill d-inline-flex align-items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reload Workspace</span>
          </button>
          <button
            type="button"
            onClick={() => reset()}
            className="btn btn-white btn-sm border pr-btn-pill"
          >
            Try Again
          </button>
        </div>
      </div>
    </div>
  );
}
