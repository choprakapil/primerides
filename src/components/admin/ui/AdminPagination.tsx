"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface AdminPaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
  className?: string;
}

export default function AdminPagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  itemLabel = "records",
  className = "",
}: AdminPaginationProps) {
  if (totalItems <= 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.max(1, Math.min(currentPage, totalPages));
  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  const buildPages = (): (number | "ellipsis")[] => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | "ellipsis")[] = [1];
    if (safePage > 3) pages.push("ellipsis");
    for (let p = Math.max(2, safePage - 1); p <= Math.min(totalPages - 1, safePage + 1); p++) {
      pages.push(p);
    }
    if (safePage < totalPages - 2) pages.push("ellipsis");
    pages.push(totalPages);
    return pages;
  };

  return (
    <div
      className={`mt-5 bg-white rounded-2xl border border-[#e8edf2] px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3 ${className}`}
    >
      <div className="text-xs font-medium text-slate-600">
        Showing <strong className="text-[#090e1a] font-bold">{startIdx}</strong>–
        <strong className="text-[#090e1a] font-bold">{endIdx}</strong> of{" "}
        <strong className="text-[#090e1a] font-bold">{totalItems}</strong> {itemLabel}
        {totalPages > 1 && (
          <span className="text-slate-400 ml-2">
            (Page {safePage} of {totalPages})
          </span>
        )}
      </div>

      {totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold border border-[#e8edf2] bg-white text-[#1c274c] hover:border-[#c59b27] hover:bg-[#fffdf7] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>

          {buildPages().map((entry, idx) =>
            entry === "ellipsis" ? (
              <span key={`e-${idx}`} className="px-1.5 text-xs text-slate-400 font-bold">
                …
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                onClick={() => onPageChange(entry)}
                aria-current={entry === safePage ? "page" : undefined}
                className={`min-w-[32px] h-8 px-2.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                  entry === safePage
                    ? "bg-[#090e1a] text-[#f7d58b] border-[#c59b27]/60 shadow-sm"
                    : "bg-white text-slate-700 border-[#e8edf2] hover:border-[#c59b27] hover:text-[#090e1a]"
                }`}
              >
                {entry}
              </button>
            )
          )}

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold border border-[#e8edf2] bg-white text-[#1c274c] hover:border-[#c59b27] hover:bg-[#fffdf7] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </nav>
      )}
    </div>
  );
}
