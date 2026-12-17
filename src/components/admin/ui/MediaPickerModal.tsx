"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
  UploadCloud,
} from "lucide-react";
import AdminModal from "./AdminModal";

export interface MediaPickerItem {
  url: string;
  relativePath: string;
  fileName: string;
  folder: string;
  extension: string;
  sizeBytes: number;
  modifiedAt: string;
  sha256: string;
  isUsed: boolean;
  usedBy: string[];
  duplicateOf: string | null;
}

interface MediaPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (url: string) => void;
  defaultFolder?: "cars" | "blogs" | "cms" | "banners" | "logo" | "hero" | "categories";
  currentUrl?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function MediaPickerModal({
  isOpen,
  onClose,
  onSelect,
  defaultFolder = "cars",
  currentUrl,
}: MediaPickerModalProps) {
  const [items, setItems] = useState<MediaPickerItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [folderFilter, setFolderFilter] = useState<string>(defaultFolder || "all");
  const [search, setSearch] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadMedia = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/media");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load media library.");
      }
      setItems(json.data?.items || []);
    } catch (err: any) {
      setError(err.message || "Failed to load media library.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setFolderFilter("all");
      setStatusMsg(null);
      loadMedia();
    }
  }, [isOpen, loadMedia]);

  const handleUploadNew = async (file: File) => {
    setUploading(true);
    setError(null);
    setStatusMsg(null);
    try {
      const targetFolder =
        folderFilter !== "all" && folderFilter !== "avatars"
          ? folderFilter
          : defaultFolder;
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", targetFolder);

      const res = await fetch("/api/v1/admin/upload", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Upload failed.");
      }

      if (json.data?.deduplicated) {
        setStatusMsg("Exact image already in Media Library — reusing existing file.");
      } else if (json.data?.optimized) {
        const savedKb = Math.max(
          0,
          ((json.data.originalSize - json.data.size) / 1024)
        ).toFixed(1);
        setStatusMsg(`Uploaded & losslessly optimized (saved ${savedKb} KB).`);
      } else {
        setStatusMsg("Uploaded to Media Library.");
      }

      await loadMedia();
      if (json.data?.url) {
        onSelect(json.data.url);
        onClose();
      }
    } catch (err: any) {
      setError(err.message || "Upload failed.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const folders = ["all", ...Array.from(new Set(items.map((i) => i.folder)))];
  const filtered = items.filter((item) => {
    if (folderFilter !== "all" && item.folder !== folderFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        item.fileName.toLowerCase().includes(q) ||
        item.folder.toLowerCase().includes(q) ||
        item.usedBy.some((u) => u.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      title="Select from Media Library"
      subtitle="Reuse uploaded images or upload a new lossless file without creating duplicates."
      size="xl"
      zIndex={1075}
    >
      <div className="space-y-4">
        {/* Toolbar: Search + Direct Upload */}
        <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search filename, folder, or linked car/blog..."
              aria-label="Search media library"
              className="w-full h-9.5 pl-9 pr-3 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-900 focus:bg-white focus:border-[#c59b27] outline-none"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadMedia}
              disabled={loading}
              className="h-9.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="h-9.5 px-3.5 rounded-xl bg-gradient-to-r from-[#d8a834] to-[#c59b27] text-[#090e1a] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs cursor-pointer"
            >
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <UploadCloud className="w-3.5 h-3.5" />
              )}
              <span>{uploading ? "Uploading..." : "Upload New"}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUploadNew(f);
              }}
            />
          </div>
        </div>

        {/* Folder Filter Pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {folders.map((folder) => {
            const active = folderFilter === folder;
            return (
              <button
                key={folder}
                type="button"
                onClick={() => setFolderFilter(folder)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? "bg-[#1c274c] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {folder === "all" ? `All (${items.length})` : folder}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 font-medium">
            {statusMsg}
          </div>
        )}

        {/* Media Grid */}
        {loading && items.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-xs flex flex-col items-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-[#c59b27]" />
            <span>Scanning uploaded files &amp; site references...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-xs flex flex-col items-center gap-2 border border-dashed border-slate-300 rounded-2xl bg-slate-50/70">
            <FolderOpen className="w-8 h-8 text-slate-400" />
            <span>No uploaded images match this filter yet.</span>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[55vh] overflow-y-auto pr-1">
            {filtered.map((item) => {
              const isCurrent = currentUrl === item.url;
              return (
                <button
                  key={item.url}
                  type="button"
                  onClick={() => {
                    onSelect(item.url);
                    onClose();
                  }}
                  className={`group text-left rounded-2xl border overflow-hidden bg-white transition-all cursor-pointer flex flex-col ${
                    isCurrent
                      ? "border-[#c59b27] ring-2 ring-[#c59b27]/25 shadow-sm"
                      : "border-slate-200 hover:border-[#c59b27]/70 hover:shadow-xs"
                  }`}
                >
                  <div className="relative w-full aspect-[16/10] bg-slate-100 overflow-hidden">
                    <img
                      src={item.url}
                      alt={item.fileName}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-slate-900/75 text-white text-[9.5px] font-bold uppercase">
                      {item.folder}
                    </span>
                    {isCurrent && (
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[9.5px] font-bold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        Selected
                      </span>
                    )}
                  </div>
                  <div className="p-2.5 space-y-1 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-[11px] font-bold text-slate-900 truncate mb-0.5" title={item.fileName}>
                        {item.fileName}
                      </p>
                      <p className="text-[10px] text-slate-500 mb-0">
                        {formatBytes(item.sizeBytes)} •{" "}
                        <span className={item.isUsed ? "text-emerald-700 font-semibold" : "text-amber-700 font-semibold"}>
                          {item.isUsed ? `Used (${item.usedBy.length})` : "Unused"}
                        </span>
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </AdminModal>
  );
}
