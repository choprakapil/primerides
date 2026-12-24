"use client";

import React, { useRef, useState } from "react";
import SiteIcon from "@/components/SiteIcon";
import { MediaPickerModal } from "./MediaPickerModal";

const QUICK_ICON_PRESETS = [
  "ShieldCheck",
  "PlaneLanding",
  "Infinity",
  "MapPin",
  "Navigation",
  "Calendar",
  "Clock",
  "Car",
  "Sparkles",
  "Award",
  "Star",
  "CheckCircle2",
  "Headphones",
  "Phone",
  "Mail",
  "Building2",
  "Compass",
  "Fuel",
  "KeyRound",
  "Gauge",
  "fa-solid fa-car",
  "fa-solid fa-shield-halved",
  "fa-solid fa-plane-arrival",
  "fa-solid fa-location-dot",
  "fa-solid fa-headset",
  "fa-solid fa-calendar-check",
  "fa-solid fa-key",
  "fa-solid fa-crown",
];

export interface AdminIconPickerProps {
  label?: string;
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  helperText?: string;
}

export function AdminIconPicker({
  label,
  value = "",
  onChange,
  placeholder = "ShieldCheck, fa-solid fa-car, <svg>...</svg> or /uploads/icons/...",
  helperText,
}: AdminIconPickerProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [showPresets, setShowPresets] = useState(false);
  const [showMedia, setShowMedia] = useState(false);
  const [error, setError] = useState("");

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "icons");
      const res = await fetch("/api/v1/admin/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data?.data?.url) {
        setError(data?.error || "Icon upload failed");
      } else {
        onChange(data.data.url);
      }
    } catch {
      setError("Network error uploading icon");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-1.5 min-w-0 w-full">
      {label && (
        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 truncate">
          {label}
        </label>
      )}
      <div className="flex items-center gap-2 min-w-0 w-full">
        <div
          className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 text-slate-800 shadow-inner"
          title="Current icon"
        >
          <SiteIcon icon={value} fallback="Sparkles" size={18} />
        </div>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="flex-1 min-w-0 w-full bg-white border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
        />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setShowPresets((v) => !v)}
          className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
          title="Pick built-in icon"
        >
          Presets
        </button>
        <button
          type="button"
          onClick={() => setShowMedia(true)}
          className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
          title="Choose from Media Library"
        >
          Library
        </button>
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
          className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-slate-900 hover:bg-blue-600 text-white transition-colors disabled:opacity-50 cursor-pointer"
          title="Upload SVG, PNG, or WebP icon"
        >
          {uploading ? "..." : "Upload"}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".svg,image/svg+xml,image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleUpload}
        />
      </div>

      {helperText && <p className="text-[11px] text-slate-400">{helperText}</p>}
      {error && <p className="text-[11px] text-red-600 font-semibold">{error}</p>}

      {showPresets && (
        <div className="p-2.5 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Select Preset Icon or Paste Custom SVG / Class Above
            </span>
            <button
              type="button"
              onClick={() => setShowPresets(false)}
              className="text-[10px] font-bold text-slate-400 hover:text-slate-700"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-7 sm:grid-cols-10 gap-1.5">
            {QUICK_ICON_PRESETS.map((preset) => {
              const active = value === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    onChange(preset);
                    setShowPresets(false);
                  }}
                  title={preset}
                  className={`h-9 rounded-lg border flex items-center justify-center transition-all ${
                    active
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-slate-200 hover:border-blue-400 hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  <SiteIcon icon={preset} size={16} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {showMedia && (
        <MediaPickerModal
          isOpen={showMedia}
          onClose={() => setShowMedia(false)}
          onSelect={(url) => {
            onChange(url);
            setShowMedia(false);
          }}
        />
      )}
    </div>
  );
}
