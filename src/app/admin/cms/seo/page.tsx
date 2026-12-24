"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Globe,
  Save,
  CheckCircle2,
  ExternalLink,
  Share2,
  AlertCircle,
  FolderOpen,
  Code2,
  Plus,
  Trash2,
} from "lucide-react";
import {
  AdminCard,
  AdminButton,
  PageContainer,
  PageHeader,
  MediaPickerModal,
  RichHtmlEditor,
} from "@/components/admin/ui";

interface PageMetaItem {
  id?: number;
  route_path: string;
  page_title?: string | null;
  breadcrumb_label?: string | null;
  meta_title: string;
  meta_description?: string | null;
  meta_keywords?: string | null;
  og_title?: string | null;
  og_description?: string | null;
  og_image?: string | null;
  canonical_url?: string | null;
  robots?: string | null;
  custom_head_html?: string | null;
  bottom_seo_html?: string | null;
}

const PRESET_ROUTES = [
  { path: "/", label: "Home Page (/)", defaultTitle: "PrimeRides — Self-Drive & Chauffeur Car Rental Delhi NCR & Lucknow", pageTitle: "", breadcrumb: "" },
  { path: "/cars", label: "Our Fleet (/cars)", defaultTitle: "Verified Fleet Inventory & Live Pricing - PrimeRides Delhi NCR & Lucknow", pageTitle: "Verified Car Rental Fleet", breadcrumb: "Fleet Inventory" },
  { path: "/about", label: "About Us (/about)", defaultTitle: "About PrimeRides - Self-Drive Car Rental Company in Delhi NCR & Lucknow", pageTitle: "Redefining Luxury & Self-Drive Mobility", breadcrumb: "About Us" },
  { path: "/locations", label: "Locations & Airport Hubs (/locations)", defaultTitle: "PrimeRides Mobility Hubs - Delhi NCR & Lucknow Airport Desks", pageTitle: "Delhi NCR & Lucknow Mobility Networks", breadcrumb: "Airport Hubs & Locations" },
  { path: "/blogs", label: "Travel Blogs (/blogs)", defaultTitle: "Road Trip Blogs & Travel Guides - PrimeRides Delhi NCR", pageTitle: "Road Trip Journal & Travel Guides", breadcrumb: "Travel Guides" },
  { path: "/faq", label: "FAQs & Rental Policies (/faq)", defaultTitle: "Rental FAQs & Policies - PrimeRides Self Drive Delhi NCR", pageTitle: "Frequently Asked Questions", breadcrumb: "FAQs & Rental Policies" },
  { path: "/contact", label: "Contact Us (/contact)", defaultTitle: "Contact PrimeRides — 24/7 Self-Drive Concierge in Delhi NCR & Lucknow", pageTitle: "Contact PrimeRides", breadcrumb: "Contact Concierge" },
  { path: "/privacy", label: "Privacy Policy (/privacy)", defaultTitle: "Privacy Policy — PrimeRides Data Protection", pageTitle: "Privacy Policy", breadcrumb: "Privacy Policy" },
  { path: "/terms", label: "Terms & Conditions (/terms)", defaultTitle: "Terms & Conditions — PrimeRides Luxury Self Drive", pageTitle: "Terms & Conditions", breadcrumb: "Terms & Conditions" },
  { path: "/account/login", label: "Customer Login (/account/login)", defaultTitle: "Customer Sign In — PrimeRides Portal", pageTitle: "Customer Portal", breadcrumb: "Sign In" },
  { path: "/account/register", label: "Customer Register (/account/register)", defaultTitle: "Create Account — PrimeRides Customer Portal", pageTitle: "Create Account", breadcrumb: "Register" },
];

export default function AdminCmsSeoPage() {
  const [selectedRoute, setSelectedRoute] = useState<string>("/");
  const [customRouteInput, setCustomRouteInput] = useState("");
  const [allMetas, setAllMetas] = useState<Record<string, PageMetaItem>>({});
  const [formData, setFormData] = useState<PageMetaItem>({
    route_path: "/",
    page_title: "",
    breadcrumb_label: "",
    meta_title: PRESET_ROUTES[0].defaultTitle,
    meta_description:
      "Rent 50+ luxury sedans, 4x4 SUVs (Fortuner 4x4, Thar, Innova Crysta, Creta) with unlimited kilometers, zero hidden fees, and instant doorstep & IGI Airport delivery.",
    meta_keywords:
      "Self Drive Car Rental Delhi, Innova Crysta Rental, Fortuner 4x4 Self Drive, IGI Airport Car Handover",
    og_title: PRESET_ROUTES[0].defaultTitle,
    og_description:
      "Explore 50+ self-drive luxury cars & 4x4 SUVs. Unlimited KMs • Zero Hidden Charges • 15-min Curbside Airport Delivery.",
    og_image: "/og-image.jpg",
    canonical_url: "https://primerides.in/",
    robots: "index, follow",
    custom_head_html: "",
    bottom_seo_html: "",
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isMediaPickerOpen, setIsMediaPickerOpen] = useState(false);

  useEffect(() => {
    fetch("/api/v1/admin/seo")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.data && Array.isArray(json.data)) {
          const map: Record<string, PageMetaItem> = {};
          json.data.forEach((m: PageMetaItem) => {
            map[m.route_path] = m;
          });
          setAllMetas(map);

          if (map["/"]) {
            setFormData({
              ...map["/"],
              page_title: map["/"].page_title ?? "",
              breadcrumb_label: map["/"].breadcrumb_label ?? "",
              custom_head_html: map["/"].custom_head_html ?? "",
              bottom_seo_html: map["/"].bottom_seo_html ?? "",
            });
          }
        }
      })
      .catch((err) => console.error("Error loading SEO configurations:", err))
      .finally(() => setIsLoading(false));
  }, []);

  const handleRouteChange = (route: string) => {
    const cleanRoute = route.trim().startsWith("/") ? route.trim() : `/${route.trim()}`;
    setSelectedRoute(cleanRoute);
    setIsSaved(false);
    setErrorMsg(null);

    const preset = PRESET_ROUTES.find((r) => r.path === cleanRoute);
    if (allMetas[cleanRoute]) {
      setFormData({
        ...allMetas[cleanRoute],
        page_title: allMetas[cleanRoute].page_title ?? preset?.pageTitle ?? "",
        breadcrumb_label: allMetas[cleanRoute].breadcrumb_label ?? preset?.breadcrumb ?? "",
        custom_head_html: allMetas[cleanRoute].custom_head_html ?? "",
        bottom_seo_html: allMetas[cleanRoute].bottom_seo_html ?? "",
      });
    } else {
      setFormData({
        route_path: cleanRoute,
        page_title: preset?.pageTitle || "",
        breadcrumb_label: preset?.breadcrumb || "",
        meta_title: preset?.defaultTitle || `PrimeRides — ${cleanRoute}`,
        meta_description:
          "Premium company-owned self-drive car rentals across Delhi NCR and Lucknow with unlimited kilometers.",
        meta_keywords: "Self Drive Car Rental, Luxury SUVs, PrimeRides",
        og_title: preset?.defaultTitle || `PrimeRides — ${cleanRoute}`,
        og_description:
          "Premium company-owned self-drive car rentals across Delhi NCR and Lucknow with unlimited kilometers.",
        og_image: "/og-image.jpg",
        canonical_url: `https://primerides.in${cleanRoute === "/" ? "" : cleanRoute}`,
        robots: "index, follow",
        custom_head_html: "",
        bottom_seo_html: "",
      });
    }
  };

  const handleAddCustomRoute = () => {
    if (!customRouteInput.trim()) return;
    handleRouteChange(customRouteInput.trim());
    setCustomRouteInput("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setIsSaved(false);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/v1/admin/seo", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save SEO metadata");

      setAllMetas((prev) => ({
        ...prev,
        [formData.route_path]: json.data,
      }));

      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to save SEO metadata.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!allMetas[selectedRoute]) return;
    if (!confirm(`Reset all custom SEO/Head/Bottom HTML overrides for ${selectedRoute} back to defaults?`)) {
      return;
    }
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/admin/seo?route=${encodeURIComponent(selectedRoute)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to reset SEO entry");
      setAllMetas((prev) => {
        const next = { ...prev };
        delete next[selectedRoute];
        return next;
      });
      handleRouteChange(selectedRoute);
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to delete SEO override.");
    } finally {
      setIsSaving(false);
    }
  };

  const routeOptions = Array.from(
    new Set([...PRESET_ROUTES.map((r) => r.path), ...Object.keys(allMetas)])
  );

  return (
    <PageContainer>
      <PageHeader
        eyebrow="CMS & Organic Discovery"
        title="Page Titles, Breadcrumbs, SEO & Scripts"
        description="Manage visible page titles, breadcrumbs, meta titles/descriptions, OpenGraph tags, and custom head meta/script snippets for every route."
        icon={<Globe className="w-5 h-5 text-[#c59b27]" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={selectedRoute}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border border-slate-200 text-slate-700 bg-white hover:bg-slate-50"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Live Page</span>
            </Link>
            <AdminButton
              variant="primary"
              size="sm"
              onClick={handleSave}
              disabled={isSaving}
              icon={<Save className="w-4 h-4 me-1" />}
            >
              {isSaving ? "Saving..." : "Publish SEO & Page Settings"}
            </AdminButton>
          </div>
        }
      />

      {isSaved && (
        <div className="mb-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2.5 text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <div>
            <strong>Saved &amp; Published!</strong> Route <code>{selectedRoute}</code> titles, breadcrumbs, SEO meta, and custom head tags updated live.
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="mb-4 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2.5 text-sm">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <div>{errorMsg}</div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Responsive Route Sidebar / Selector */}
        <div className="lg:col-span-4 space-y-4">
          <AdminCard title={`Website Pages (${routeOptions.length})`} className="p-4">
            <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
              {routeOptions.map((path) => {
                const preset = PRESET_ROUTES.find((r) => r.path === path);
                const isSelected = selectedRoute === path;
                const hasDbOverride = Boolean(allMetas[path]);
                return (
                  <button
                    key={path}
                    type="button"
                    onClick={() => handleRouteChange(path)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                      isSelected
                        ? "bg-amber-50/80 border-[#c59b27] text-slate-900 font-bold shadow-xs"
                        : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs truncate">{preset?.label || path}</div>
                      <div className="text-[10px] font-mono text-slate-400 truncate">{path}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        hasDbOverride
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {hasDbOverride ? "DB Live" : "Default"}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Add Custom Route Path
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customRouteInput}
                  onChange={(e) => setCustomRouteInput(e.target.value)}
                  placeholder="/custom-route"
                  className="flex-1 min-w-0 px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleAddCustomRoute}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1 hover:bg-slate-800 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>
          </AdminCard>
        </div>

        {/* Main Responsive Form */}
        <div className="lg:col-span-8">
          <AdminCard
            title={`SEO & Page Controls: ${selectedRoute}`}
            className="p-4 sm:p-6"
          >
            {isLoading ? (
              <div className="py-10 text-center text-sm text-slate-500">Loading route configuration...</div>
            ) : (
              <form onSubmit={handleSave} className="space-y-5">
                {/* Page Header Title & Breadcrumb (Single Authoritative Source) */}
                {selectedRoute !== "/" && (
                  <div className="p-4 rounded-xl bg-amber-50/40 border border-amber-200/70 space-y-3">
                    <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                      Visible Page Banner Title &amp; Breadcrumb
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Visible Page Header Title
                        </label>
                        <input
                          type="text"
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                          value={formData.page_title || ""}
                          onChange={(e) => setFormData({ ...formData, page_title: e.target.value })}
                          placeholder="Displayed inside PageHeader banner"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Breadcrumb Label
                        </label>
                        <input
                          type="text"
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                          value={formData.breadcrumb_label || ""}
                          onChange={(e) => setFormData({ ...formData, breadcrumb_label: e.target.value })}
                          placeholder="e.g. Contact Concierge"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Core Search Engine Meta */}
                <div className="space-y-3">
                  <div>
                    <div className="flex flex-wrap justify-between items-center gap-2 mb-1">
                      <label className="text-xs font-bold uppercase text-slate-600">
                        HTML Meta Title *
                      </label>
                      <span className={`text-[11px] ${formData.meta_title.length > 65 ? "text-amber-600 font-semibold" : "text-slate-400"}`}>
                        {formData.meta_title.length} / 60 chars recommended
                      </span>
                    </div>
                    <input
                      type="text"
                      required
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      value={formData.meta_title}
                      onChange={(e) => setFormData({ ...formData, meta_title: e.target.value })}
                      placeholder="e.g. PrimeRides | Self-Drive Luxury Car Rental Delhi NCR"
                    />
                  </div>

                  <div>
                    <div className="flex flex-wrap justify-between items-center gap-2 mb-1">
                      <label className="text-xs font-bold uppercase text-slate-600">
                        Meta Description
                      </label>
                      <span className={`text-[11px] ${Number(formData.meta_description?.length || 0) > 160 ? "text-amber-600 font-semibold" : "text-slate-400"}`}>
                        {formData.meta_description?.length || 0} / 160 chars recommended
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      value={formData.meta_description || ""}
                      onChange={(e) => setFormData({ ...formData, meta_description: e.target.value })}
                      placeholder="Concise summary for search engines..."
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                      Meta Keywords (Comma-Separated)
                    </label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      value={formData.meta_keywords || ""}
                      onChange={(e) => setFormData({ ...formData, meta_keywords: e.target.value })}
                      placeholder="Self Drive Car Delhi, Fortuner 4x4 Rental, Innova Crysta"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                        Canonical URL
                      </label>
                      <input
                        type="url"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        value={formData.canonical_url || ""}
                        onChange={(e) => setFormData({ ...formData, canonical_url: e.target.value })}
                        placeholder={`https://primerides.in${selectedRoute === "/" ? "/" : selectedRoute}`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                        Robots Crawl Directive
                      </label>
                      <select
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        value={formData.robots || "index, follow"}
                        onChange={(e) => setFormData({ ...formData, robots: e.target.value })}
                      >
                        <option value="index, follow">index, follow (Public Indexing)</option>
                        <option value="noindex, follow">noindex, follow (Exclude Page)</option>
                        <option value="noindex, nofollow">noindex, nofollow (Private)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* OpenGraph Social Tags */}
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <h6 className="font-bold text-slate-900 flex items-center gap-1.5 text-sm">
                    <Share2 className="w-4 h-4 text-[#c59b27]" />
                    <span>OpenGraph Social Sharing (WhatsApp, Facebook, X)</span>
                  </h6>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                        OG Social Title
                      </label>
                      <input
                        type="text"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        value={formData.og_title || ""}
                        onChange={(e) => setFormData({ ...formData, og_title: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                        OG Image URL
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          className="flex-1 min-w-0 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                          value={formData.og_image || ""}
                          onChange={(e) => setFormData({ ...formData, og_image: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() => setIsMediaPickerOpen(true)}
                          className="px-3 py-2 text-xs font-bold border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 inline-flex items-center gap-1 shrink-0"
                        >
                          <FolderOpen className="w-3.5 h-3.5" /> Library
                        </button>
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                      OG Social Description
                    </label>
                    <textarea
                      rows={2}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      value={formData.og_description || ""}
                      onChange={(e) => setFormData({ ...formData, og_description: e.target.value })}
                    />
                  </div>
                </div>

                {/* Custom Head Meta Tags & Script Snippets */}
                <div className="pt-4 border-t border-slate-100 space-y-2">
                  <label className="font-bold text-slate-900 flex items-center gap-1.5 text-sm">
                    <Code2 className="w-4 h-4 text-[#c59b27]" />
                    <span>Custom Head Meta Tags &amp; Scripts (&lt;head&gt; Injection for {selectedRoute})</span>
                  </label>
                  <p className="text-xs text-slate-500">
                    Paste any custom <code>&lt;meta ... /&gt;</code>, <code>&lt;link ... /&gt;</code>, JSON-LD <code>&lt;script type=&quot;application/ld+json&quot;&gt;</code>, or verification/pixel <code>&lt;script&gt;</code> tags. They will reflect directly on <code>{selectedRoute}</code>.
                  </p>
                  <textarea
                    rows={5}
                    className="w-full px-3 py-2.5 text-xs font-mono border border-slate-300 rounded-lg bg-slate-50"
                    value={formData.custom_head_html || ""}
                    onChange={(e) => setFormData({ ...formData, custom_head_html: e.target.value })}
                    placeholder={`<meta name="author" content="PrimeRides" />\n<script type="application/ld+json">{"@context":"https://schema.org","@type":"AutoRental"}</script>`}
                  />
                </div>

                {/* Bottom of Page Rich SEO Content Section (excluded for Home '/' which uses Homepage SEO Guide) */}
                {selectedRoute !== "/" ? (
                  <div className="pt-4 border-t border-slate-100 space-y-2">
                    <label className="font-bold text-slate-900 flex items-center gap-1.5 text-sm">
                      <Globe className="w-4 h-4 text-[#c59b27]" />
                      <span>Bottom SEO Content Block (Rich Editor for {selectedRoute})</span>
                    </label>
                    <p className="text-xs text-slate-500">
                      Content added here renders inside a clean luxury editorial section at the bottom of <code>{selectedRoute}</code> above the footer. Leave blank to hide.
                    </p>
                    <RichHtmlEditor
                      value={formData.bottom_seo_html || ""}
                      onChange={(html) => setFormData({ ...formData, bottom_seo_html: html })}
                      placeholder={`Add rich SEO headings, tables, images, and destination copy for ${selectedRoute}...`}
                      minHeight={240}
                    />
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900">
                    <strong>Note:</strong> Home Page (<code>/</code>) already has its dedicated{" "}
                    <Link href="/admin/cms/homepage" className="underline font-bold text-[#9a7514]">
                      Homepage SEO Guide &amp; Keywords
                    </Link>{" "}
                    section, so no duplicate bottom SEO editor is shown here.
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  {allMetas[selectedRoute] ? (
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={isSaving}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete / Reset Override</span>
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">Using built-in route defaults</span>
                  )}
                  <AdminButton
                    type="submit"
                    variant="primary"
                    disabled={isSaving}
                    icon={<Save className="w-4 h-4 me-1" />}
                  >
                    {isSaving ? "Saving..." : `Save SEO & Scripts for ${selectedRoute}`}
                  </AdminButton>
                </div>
              </form>
            )}
          </AdminCard>
        </div>
      </div>

      <MediaPickerModal
        isOpen={isMediaPickerOpen}
        onClose={() => setIsMediaPickerOpen(false)}
        defaultFolder="cms"
        currentUrl={formData.og_image || undefined}
        onSelect={(url) => setFormData((prev) => ({ ...prev, og_image: url }))}
      />
    </PageContainer>
  );
}
