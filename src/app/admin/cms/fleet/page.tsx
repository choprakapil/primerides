"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Car,
  ExternalLink,
  Save,
  CheckCircle2,
  Layers,
  ArrowRight,
  Shield,
  Gauge,
  Sliders,
  AlertCircle,
} from "lucide-react";
import {
  AdminCard,
  AdminButton,
  AdminBadge,
  PageContainer,
  PageHeader,
} from "@/components/admin/ui";
import { FleetCmsConfig, DEFAULT_FLEET_CMS_CONFIG } from "@/types/siteSettings";

export default function AdminCmsFleetPage() {
  const [fleetPageData, setFleetPageData] = useState<FleetCmsConfig>(DEFAULT_FLEET_CMS_CONFIG);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Load persisted fleet config
  useEffect(() => {
    fetch("/api/v1/admin/cms/fleet")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.data) {
          setFleetPageData(json.data);
        }
      })
      .catch((err) => console.error("Failed to load fleet config:", err))
      .finally(() => setIsLoading(false));
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    setIsSaved(false);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/v1/admin/cms/fleet", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fleetPageData),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save fleet configuration");

      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to save fleet catalog details.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        eyebrow="CMS & Content"
        title="Fleet Page Management"
        description="Configure the public fleet catalog page headlines, vehicle category spotlights, and KM plan rules."
        icon={<Car className="w-5 h-5 text-[#c59b27]" />}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/cars"
              target="_blank"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg border border-[#e8edf2] text-slate-700 bg-white hover:bg-slate-50 hover:text-[#c59b27] transition-all shadow-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Preview Live Fleet Page</span>
            </Link>
            <Link
              href="/admin/cars"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg border border-amber-300 text-amber-900 bg-amber-50 hover:bg-amber-100 transition-all shadow-xs"
            >
              <Sliders className="w-3.5 h-3.5 text-[#c59b27]" />
              <span>Manage Vehicle Inventory</span>
            </Link>
            <AdminButton
              onClick={handleSave}
              disabled={isSaving}
              className="inline-flex items-center gap-2 bg-[#c59b27] hover:bg-[#b0871e] text-white px-4 py-2 text-xs font-bold rounded-lg shadow-sm disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? "Saving to Storage..." : "Save Fleet Page Config"}</span>
            </AdminButton>
          </div>
        }
      />

      {isSaved && (
        <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-3 shadow-xs">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <div className="text-sm">
            <strong>Fleet Page Saved!</strong> Header copy and category representations persisted successfully.
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-3 shadow-xs">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <div className="text-sm">{errorMsg}</div>
        </div>
      )}

      <div className="space-y-6">
        {/* Banner Section */}
        <AdminCard className="p-6 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">Fleet Page Header Copy</h2>
            <p className="text-xs text-slate-500">Eyebrow, title, and descriptive text displayed at /cars.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-bold text-slate-700">Eyebrow Pill</label>
              <input
                type="text"
                value={fleetPageData.eyebrow}
                onChange={(e) => setFleetPageData({ ...fleetPageData, eyebrow: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-[#c59b27]"
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-bold text-slate-700">Page Headline</label>
              <input
                type="text"
                value={fleetPageData.title}
                onChange={(e) => setFleetPageData({ ...fleetPageData, title: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-[#c59b27]"
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-bold text-slate-700">Page Subtitle</label>
              <textarea
                rows={3}
                value={fleetPageData.subtitle}
                onChange={(e) => setFleetPageData({ ...fleetPageData, subtitle: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-[#c59b27]"
              />
            </div>
          </div>
        </AdminCard>

        {/* Single Control Authoritative Notice for Fleet Inventory & KM Plans */}
        <AdminCard className="p-5 bg-slate-50/70 border border-[#e8edf2] rounded-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-[#c59b27]" />
              <h3 className="font-bold text-sm text-slate-900">
                Vehicles, Dynamic Categories &amp; KM Packages
              </h3>
            </div>
            <p className="text-xs text-slate-600">
              All fleet vehicles, category badges, rental modes, and per-car KM plan pricing are managed in one place under Fleet Inventory.
            </p>
          </div>
          <Link
            href="/admin/cars"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c274c] text-white text-xs font-bold hover:bg-slate-800 transition-colors shrink-0"
          >
            <span>Open Fleet Inventory</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </AdminCard>
      </div>
    </PageContainer>
  );
}
