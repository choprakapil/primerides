"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import {
  AdminButton,
  AdminCard,
  AdminModal,
  AdminStat,
  PageContainer,
  PageHeader,
} from "@/components/admin/ui";
import type { MediaPickerItem } from "@/components/admin/ui/MediaPickerModal";

interface MediaSummary {
  totalFiles: number;
  totalBytes: number;
  usedFiles: number;
  usedBytes: number;
  unusedFiles: number;
  unusedBytes: number;
  duplicateFiles: number;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function MediaManager() {
  const [items, setItems] = useState<MediaPickerItem[]>([]);
  const [summary, setSummary] = useState<MediaSummary>({
    totalFiles: 0,
    totalBytes: 0,
    usedFiles: 0,
    usedBytes: 0,
    unusedFiles: 0,
    unusedBytes: 0,
    duplicateFiles: 0,
  });
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploadFolder, setUploadFolder] = useState<
    "cars" | "blogs" | "banners" | "hero" | "logo" | "categories" | "cms"
  >("cars");
  const [folderFilter, setFolderFilter] = useState<string>("all");
  const [usageFilter, setUsageFilter] = useState<"all" | "used" | "unused" | "duplicates">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [confirmCleanupAll, setConfirmCleanupAll] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/admin/media");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load media library.");
      }
      setItems(json.data.items || []);
      if (json.data.summary) setSummary(json.data.summary);
    } catch (err: any) {
      setBanner({ type: "error", text: err.message || "Failed to load media library." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setBanner(null);

    let uploadedCount = 0;
    let reusedCount = 0;
    let savedBytes = 0;
    const errors: string[] = [];

    for (const file of Array.from(files)) {
      try {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("folder", uploadFolder);
        const res = await fetch("/api/v1/admin/upload", { method: "POST", body: fd });
        const json = await res.json();
        if (!res.ok || !json.success) {
          errors.push(`${file.name}: ${json.error || "Upload failed"}`);
        } else if (json.data?.deduplicated) {
          reusedCount += 1;
        } else {
          uploadedCount += 1;
          if (json.data?.optimized && json.data?.originalSize > json.data?.size) {
            savedBytes += json.data.originalSize - json.data.size;
          }
        }
      } catch (err: any) {
        errors.push(`${file.name}: ${err.message || "Network error"}`);
      }
    }

    await loadLibrary();

    if (errors.length > 0) {
      setBanner({ type: "error", text: errors.join(" | ") });
    } else {
      const parts: string[] = [];
      if (uploadedCount > 0) parts.push(`${uploadedCount} file(s) uploaded`);
      if (reusedCount > 0) parts.push(`${reusedCount} exact duplicate(s) skipped/reused`);
      if (savedBytes > 0) parts.push(`${formatSize(savedBytes)} saved losslessly`);
      setBanner({
        type: "success",
        text: parts.join(" • ") || "Media library updated.",
      });
    }

    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDeleteSingle = async (item: MediaPickerItem) => {
    if (item.isUsed) return;
    setDeleting(true);
    setBanner(null);
    try {
      const res = await fetch("/api/v1/admin/media", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "selected", urls: [item.url] }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Could not delete file.");
      }
      setBanner({ type: "success", text: json.message || `Deleted ${item.fileName}.` });
      await loadLibrary();
    } catch (err: any) {
      setBanner({ type: "error", text: err.message || "Delete failed." });
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteAllUnused = async () => {
    setDeleting(true);
    setBanner(null);
    try {
      const res = await fetch("/api/v1/admin/media", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "all_unused" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Cleanup failed.");
      }
      setConfirmCleanupAll(false);
      setBanner({ type: "success", text: json.message || "Unused files cleaned up." });
      await loadLibrary();
    } catch (err: any) {
      setBanner({ type: "error", text: err.message || "Cleanup failed." });
    } finally {
      setDeleting(false);
    }
  };

  const handleCopy = (url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedUrl(url);
    setTimeout(() => setCopiedUrl((cur) => (cur === url ? null : cur)), 1800);
  };

  const folders = ["all", ...Array.from(new Set(items.map((i) => i.folder)))];
  const unusedItems = items.filter((i) => !i.isUsed);

  const filteredItems = items.filter((item) => {
    if (folderFilter !== "all" && item.folder !== folderFilter) return false;
    if (usageFilter === "used" && !item.isUsed) return false;
    if (usageFilter === "unused" && item.isUsed) return false;
    if (usageFilter === "duplicates" && !item.duplicateOf) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        item.fileName.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        item.usedBy.some((u) => u.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <PageContainer>
      <PageHeader
        title="Media Library & Storage Guard"
        description="Upload optimized images once, select them across Fleet/CMS sections, and safely clean up unreferenced files."
        icon={<ImageIcon className="w-5 h-5 text-[#c59b27]" />}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <AdminButton
              variant="secondary"
              size="sm"
              onClick={loadLibrary}
              disabled={loading}
              icon={<RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />}
            >
              Refresh Scan
            </AdminButton>
            <AdminButton
              variant="danger"
              size="sm"
              disabled={summary.unusedFiles === 0 || deleting}
              onClick={() => setConfirmCleanupAll(true)}
              icon={<Trash2 className="w-4 h-4" />}
            >
              Clean Up Unused ({summary.unusedFiles})
            </AdminButton>
          </div>
        }
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <AdminStat
          label="Total Uploaded Files"
          value={summary.totalFiles}
          subtitle={`${formatSize(summary.totalBytes)} on VPS disk`}
          icon={<HardDrive className="w-5 h-5" />}
          avatarBg="bg-amber-100 text-amber-800"
        />
        <AdminStat
          label="Active / In Use"
          value={summary.usedFiles}
          subtitle={`${formatSize(summary.usedBytes)} protected`}
          icon={<CheckCircle2 className="w-5 h-5" />}
          avatarBg="bg-emerald-100 text-emerald-700"
        />
        <AdminStat
          label="Unused / Orphaned"
          value={summary.unusedFiles}
          subtitle={`${formatSize(summary.unusedBytes)} reclaimable`}
          icon={<FolderOpen className="w-5 h-5" />}
          avatarBg="bg-rose-100 text-rose-700"
        />
        <AdminStat
          label="Duplicate Copies"
          value={summary.duplicateFiles}
          subtitle="SHA-256 content check"
          icon={<Layers className="w-5 h-5" />}
          avatarBg="bg-sky-100 text-sky-700"
        />
      </div>

      {banner && (
        <div
          className={`mb-4 p-3 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            banner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-current opacity-70 hover:opacity-100 bg-transparent border-0 cursor-pointer font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Upload Box */}
      <AdminCard className="mb-4">
        <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#c59b27]" />
              <h2 className="text-sm font-bold text-slate-900 mb-0">
                Upload First, Use Anywhere (Zero Quality Loss)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mb-0">
              Duplicate images are automatically reused by SHA-256 hash. Lossless optimization shrinks heavy files without ever reducing visual quality or increasing file size.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <select
              aria-label="Target upload folder"
              value={uploadFolder}
              onChange={(e) => setUploadFolder(e.target.value as any)}
              className="h-9.5 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-[#c59b27]"
            >
              <option value="cars">Folder: cars</option>
              <option value="blogs">Folder: blogs</option>
              <option value="banners">Folder: banners</option>
              <option value="hero">Folder: hero</option>
              <option value="logo">Folder: logo</option>
              <option value="categories">Folder: categories</option>
              <option value="cms">Folder: cms</option>
            </select>

            <AdminButton
              variant="primary"
              size="sm"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              icon={
                uploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UploadCloud className="w-4 h-4" />
                )
              }
            >
              {uploading ? "Uploading..." : "Upload Images"}
            </AdminButton>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => handleUploadFiles(e.target.files)}
            />
          </div>
        </div>
      </AdminCard>

      {/* Filter Bar */}
      <AdminCard className="mb-4">
        <div className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: "all", label: `All (${summary.totalFiles})` },
              { id: "used", label: `In Use (${summary.usedFiles})` },
              { id: "unused", label: `Unused (${summary.unusedFiles})` },
              { id: "duplicates", label: `Duplicates (${summary.duplicateFiles})` },
            ].map((tab) => {
              const active = usageFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setUsageFilter(tab.id as any)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? "bg-[#c59b27] text-[#090e1a]"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}

            <span className="mx-1 text-slate-300">|</span>

            {folders.map((folder) => {
              const active = folderFilter === folder;
              return (
                <button
                  key={folder}
                  type="button"
                  onClick={() => setFolderFilter(folder)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? "bg-[#1c274c] text-white"
                      : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {folder === "all" ? "All Folders" : folder}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-64 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search file or car/blog usage..."
              aria-label="Search uploaded media"
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-900 focus:bg-white focus:border-[#c59b27] outline-none"
            />
          </div>
        </div>
      </AdminCard>

      {/* Media Grid */}
      {loading && items.length === 0 ? (
        <div className="py-16 text-center text-slate-500 text-sm flex flex-col items-center gap-2">
          <Loader2 className="w-7 h-7 animate-spin text-[#c59b27]" />
          <span>Scanning VPS uploads and verifying site-wide references...</span>
        </div>
      ) : filteredItems.length === 0 ? (
        <AdminCard>
          <div className="p-12 text-center text-slate-500 text-sm flex flex-col items-center gap-2">
            <FolderOpen className="w-10 h-10 text-slate-300" />
            <p className="mb-0 font-semibold text-slate-700">No media files match this view.</p>
          </div>
        </AdminCard>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredItems.map((item) => (
            <div
              key={item.url}
              className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-2xs flex flex-col justify-between"
            >
              <div>
                <div className="relative aspect-[16/10] bg-slate-100 overflow-hidden border-b border-slate-100">
                  <img
                    src={item.url}
                    alt={item.fileName}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-slate-900/80 text-white text-[10px] font-bold uppercase">
                    {item.folder}
                  </span>
                  <span
                    className={`absolute top-2 right-2 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                      item.isUsed
                        ? "bg-emerald-600 text-white"
                        : "bg-amber-100 text-amber-900 border border-amber-300"
                    }`}
                  >
                    {item.isUsed ? "In Use" : "Unused"}
                  </span>
                  {item.duplicateOf && (
                    <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-sky-600 text-white text-[10px] font-bold">
                      Duplicate
                    </span>
                  )}
                </div>

                <div className="p-3 space-y-1.5">
                  <p className="text-xs font-bold text-slate-900 truncate mb-0" title={item.fileName}>
                    {item.fileName}
                  </p>
                  <p className="text-[11px] text-slate-500 mb-0">
                    {formatSize(item.sizeBytes)} • {new Date(item.modifiedAt).toLocaleDateString("en-IN")}
                  </p>

                  {item.isUsed ? (
                    <div className="pt-1 flex flex-wrap gap-1">
                      {item.usedBy.slice(0, 3).map((refLabel, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold truncate max-w-full"
                          title={refLabel}
                        >
                          {refLabel}
                        </span>
                      ))}
                      {item.usedBy.length > 3 && (
                        <span className="text-[10px] text-slate-500 font-semibold">
                          +{item.usedBy.length - 3} more
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="text-[10.5px] text-amber-700 font-medium pt-0.5 mb-0">
                      {item.duplicateOf
                        ? `Duplicate of ${item.duplicateOf.split("/").pop()}`
                        : "Not referenced anywhere on site"}
                    </p>
                  )}
                </div>
              </div>

              <div className="px-3 pb-3 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(item.url)}
                  className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {copiedUrl === item.url ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy URL</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={item.isUsed || deleting}
                  onClick={() => handleDeleteSingle(item)}
                  title={
                    item.isUsed
                      ? `Protected: used by ${item.usedBy.join(", ")}`
                      : "Delete unused image from server"
                  }
                  className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                    item.isUsed
                      ? "border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed"
                      : "border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{item.isUsed ? "Protected" : "Delete"}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Confirmation Modal for Bulk Unused Cleanup */}
      <AdminModal
        isOpen={confirmCleanupAll}
        onClose={() => setConfirmCleanupAll(false)}
        title="Clean Up Unused Media Files"
        subtitle="Only files with zero references anywhere on PrimeRides will be removed."
        size="md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AdminButton
              variant="secondary"
              size="sm"
              onClick={() => setConfirmCleanupAll(false)}
              disabled={deleting}
            >
              Cancel
            </AdminButton>
            <AdminButton
              variant="danger"
              size="sm"
              onClick={handleDeleteAllUnused}
              disabled={deleting || unusedItems.length === 0}
              icon={deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            >
              {deleting
                ? "Cleaning Up..."
                : `Delete ${unusedItems.length} Unused (${formatSize(summary.unusedBytes)})`}
            </AdminButton>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              The server will run one more live database &amp; CMS reference check before deleting. Any active image is automatically skipped and protected.
            </span>
          </div>

          <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
            {unusedItems.map((u) => (
              <div key={u.url} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={u.url}
                    alt={u.fileName}
                    className="w-8 h-8 rounded object-cover border border-slate-200 shrink-0"
                  />
                  <span className="truncate font-mono text-[11px] text-slate-700">{u.url}</span>
                </div>
                <span className="text-[11px] text-slate-500 font-semibold shrink-0">
                  {formatSize(u.sizeBytes)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </AdminModal>
    </PageContainer>
  );
}
