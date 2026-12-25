"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Sparkles,
  ExternalLink,
  Save,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Clock,
  Star,
  UploadCloud,
  Image as ImageIcon,
  Plus,
  Trash2,
  MoveUp,
  MoveDown,
  RefreshCw,
  Eye,
  ShieldCheck,
  Tag,
  Car,
  FileText,
  FolderOpen,
  Video,
  Crown,
  MessageCircle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  PageContainer,
  PageHeader,
  AdminButton,
  AdminCard,
  AdminBadge,
  AdminIconPicker,
  AdminImageUpload,
  RichHtmlEditor,
  MediaPickerModal,
} from "@/components/admin/ui";
import { HomepageConfig, HomepageHubItem, DEFAULT_HOMEPAGE_CONFIG } from "@/types/siteSettings";

export default function AdminCmsHomepage() {
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "hero" | "sections" | "wedding" | "trust" | "hubs" | "seoGuide"
  >("hero");
  const [heroPanel, setHeroPanel] = useState<"headline" | "usps" | "search" | "stops">("headline");
  const [sectionPanel, setSectionPanel] = useState<
    "locations" | "fleet" | "offers" | "whyUs" | "reviews" | "faqs"
  >("locations");

  // Form States
  const [heroData, setHeroData] = useState(DEFAULT_HOMEPAGE_CONFIG.heroData);
  const [hubs, setHubs] = useState(DEFAULT_HOMEPAGE_CONFIG.hubs);
  const [trustHighlights, setTrustHighlights] = useState(
    DEFAULT_HOMEPAGE_CONFIG.trustHighlights || [
      {
        iconName: "Gauge",
        animation: "pulse",
        title: "Unlimited Kilometers",
        desc: "No per-km limits or hidden penalties",
      },
      {
        iconName: "MapPin",
        animation: "pulse",
        title: "Doorstep Delivery",
        desc: "To any home, office, or airport terminal in NCR",
      },
      {
        iconName: "ShieldCheck",
        animation: "pulse",
        title: "Zero Hidden Fees",
        desc: "100% transparent pricing & minimal security deposit",
      },
      {
        iconName: "Headphones",
        animation: "pulse",
        title: "24/7 Roadside Assistance",
        desc: "Round-the-clock emergency support across India",
      },
    ]
  );
  const [offers, setOffers] = useState<any[]>(DEFAULT_HOMEPAGE_CONFIG.offers);
  const [reviews, setReviews] = useState<any[]>(DEFAULT_HOMEPAGE_CONFIG.reviews);
  const [seoGuide, setSeoGuide] = useState(DEFAULT_HOMEPAGE_CONFIG.seoGuide!);
  const [sections, setSections] = useState(DEFAULT_HOMEPAGE_CONFIG.sections!);
  const [pages, setPages] = useState(DEFAULT_HOMEPAGE_CONFIG.pages!);

  // Upload States
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [mediaTarget, setMediaTarget] = useState<"hero" | "wedding" | number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab");
    if (
      tabParam === "hero" ||
      tabParam === "sections" ||
      tabParam === "wedding" ||
      tabParam === "trust" ||
      tabParam === "hubs" ||
      tabParam === "seoGuide"
    ) {
      setActiveTab(tabParam);
    }

    fetch("/api/v1/admin/cms/homepage")
      .then((res) => res.json())
      .then((json) => {
        if (json.data) {
          const cfg = json.data as HomepageConfig;
          if (cfg.heroData) {
            setHeroData({
              ...DEFAULT_HOMEPAGE_CONFIG.heroData,
              ...cfg.heroData,
            });
          }
          if (cfg.hubs) setHubs(cfg.hubs);
          if (cfg.trustHighlights && cfg.trustHighlights.length > 0) {
            setTrustHighlights(cfg.trustHighlights);
          }
          if (cfg.offers) setOffers(cfg.offers);
          if (cfg.reviews) setReviews(cfg.reviews);
          if (cfg.seoGuide) {
            setSeoGuide({
              ...DEFAULT_HOMEPAGE_CONFIG.seoGuide!,
              ...cfg.seoGuide,
            });
          }
          if (cfg.sections) {
            setSections({
              ...DEFAULT_HOMEPAGE_CONFIG.sections!,
              ...cfg.sections,
              weddingSection: {
                ...DEFAULT_HOMEPAGE_CONFIG.sections!.weddingSection!,
                ...(cfg.sections.weddingSection || {}),
              },
            });
          }
          if (cfg.pages) {
            setPages({
              ...DEFAULT_HOMEPAGE_CONFIG.pages!,
              ...cfg.pages,
            });
          }
        }
      })
      .catch((err) => console.error("Failed to load homepage config:", err))
      .finally(() => setIsLoading(false));
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "hero");

      const res = await fetch("/api/v1/admin/upload", {
        method: "POST",
        body: formData,
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to upload image");
      }

      setHeroData((prev) => ({
        ...prev,
        bgImage: json.data.url,
        posterImage: json.data.url,
      }));
    } catch (err: any) {
      setUploadError(err.message || "Error uploading image");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingVideo(true);
    setUploadError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "hero-video");

      const res = await fetch("/api/v1/admin/upload", {
        method: "POST",
        body: formData,
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to upload video");
      }

      setHeroData((prev) => ({
        ...prev,
        mediaMode: "video",
        videoUrl: json.data.url,
      }));
    } catch (err: any) {
      setUploadError(err.message || "Error uploading hero video");
    } finally {
      setIsUploadingVideo(false);
      if (videoInputRef.current) videoInputRef.current.value = "";
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setIsSaved(false);
    try {
      const payload: HomepageConfig = {
        heroData,
        hubs,
        trustHighlights,
        offers,
        reviews,
        seoGuide,
        sections,
        pages,
      };

      const res = await fetch("/api/v1/admin/cms/homepage", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save homepage config");

      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 4000);
    } catch (err: any) {
      alert("Error saving homepage content: " + (err.message || "Unknown error"));
    } finally {
      setIsSaving(false);
    }
  };

  // Trust CRUD helpers
  const handleAddTrustHighlight = () => {
    setTrustHighlights((prev: any) => [
      ...prev,
      {
        iconName: "Sparkles",
        animation: "pulse",
        title: "New Trust Feature",
        desc: "Describe this customer benefit clearly",
      },
    ]);
  };

  const handleUpdateTrustHighlight = (idx: number, field: string, value: string) => {
    setTrustHighlights((prev: any) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: value };
      return copy;
    });
  };

  const handleDeleteTrustHighlight = (idx: number) => {
    setTrustHighlights((prev: any) => prev.filter((_: any, i: number) => i !== idx));
  };

  const handleMoveTrustHighlight = (idx: number, direction: "up" | "down") => {
    setTrustHighlights((prev: any) => {
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[targetIdx];
      copy[targetIdx] = temp;
      return copy;
    });
  };

  const handleResetTrustToDefaults = () => {
    if (confirm("Reset Trust Highlights to default 4 items?")) {
      setTrustHighlights([
        {
          iconName: "Gauge",
          animation: "pulse",
          title: "Flexible KM Packages",
          desc: "Transparent 300 km, 450 km, 600 km & monthly plans",
        },
        {
          iconName: "MapPin",
          animation: "pulse",
          title: "Doorstep Delivery",
          desc: "To any home, office, or airport hub in NCR & Lucknow",
        },
        {
          iconName: "ShieldCheck",
          animation: "pulse",
          title: "Transparent Tariff & GST",
          desc: "Clear itemised breakdown with refundable security deposit",
        },
        {
          iconName: "Headphones",
          animation: "pulse",
          title: "24/7 Roadside Assistance",
          desc: "Round-the-clock emergency support across India",
        },
      ]);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        eyebrow="CMS & Content Management"
        title="Homepage & Hero Management"
        description="Manage live hero value propositions, uploaded banner backdrops, trust highlights, delivery hubs, and homepage copy in real-time."
        icon={<Sparkles className="w-5 h-5 text-warning" />}
        actions={
          <div className="d-flex align-items-center gap-2">
            <Link
              href="/"
              target="_blank"
              className="btn btn-sm btn-outline-secondary rounded-pill d-inline-flex align-items-center gap-1.5 px-3"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Live Website</span>
            </Link>
            <AdminButton
              variant="primary"
              onClick={handleSave}
              disabled={isSaving}
              icon={<Save className="w-4 h-4" />}
            >
              {isSaving ? "Saving to Server..." : "Save All Changes"}
            </AdminButton>
          </div>
        }
      />

      {isSaved && (
        <div className="alert alert-success d-flex align-items-center gap-3 rounded-4 shadow-sm border-0 mb-4 p-3">
          <CheckCircle2 className="w-5 h-5 text-success shrink-0" />
          <div>
            <strong className="d-block">Homepage Content Published!</strong>
            <span className="text-muted text-xs">
              Your modifications are saved to the persistent engine and instantly reflect on the public website.
            </span>
          </div>
        </div>
      )}

      {/* Website-Aligned Section Navigation Bar */}
      <div className="admin-filter-shell mb-5">
        <div className="admin-pill-bar admin-pill-bar--sm w-full" role="tablist" aria-label="Homepage sections">
          {[
            { key: "hero", label: "1. Hero & Search", icon: Sparkles },
            { key: "trust", label: `2. Trust Bar (${trustHighlights.length})`, icon: ShieldCheck },
            { key: "sections", label: "3. Section Headings", icon: Car },
            { key: "wedding", label: "4. Wedding & VIP", icon: Crown },
            { key: "hubs", label: "5. City Hubs", icon: MapPin },
            { key: "seoGuide", label: "6. SEO Prose & Links", icon: FileText },
          ].map((item) => {
            const Icon = item.icon;
            const isSelected = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(item.key as any)}
                className={`admin-pill-btn ${isSelected ? "active" : ""}`}
              >
                <Icon className={`w-3.5 h-3.5 ${isSelected ? "text-[#f7d58b]" : "text-[#c59b27]"}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Hero Banner & USPs */}
      {activeTab === "hero" && (
        <div className="space-y-5">
          {/* Live Visual Hero Preview Card */}
          <div
            className="rounded-2xl p-5 sm:p-6 text-white border border-[#c59b27]/40 shadow-sm relative overflow-hidden"
            style={{ background: "linear-gradient(135deg, #090e1a 0%, #151e34 100%)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10.5px] font-bold uppercase tracking-wider bg-white/10 text-[#f7d58b] border border-[#c59b27]/40">
                <Sparkles className="w-3 h-3" />
                {heroData.badgeText || "DELHI NCR & LUCKNOW · PREMIUM SELF-DRIVE"}
              </span>
              <span className="text-[11px] font-semibold text-slate-300">
                Live Visual Hero Preview • {(heroData.mediaMode || "video") === "video" ? "Video Mode" : "Image Mode"}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black mb-1 text-white">
              {heroData.titleLine1 || "The open road"}{" "}
              <span className="text-[#f7d58b]">{heroData.titleLine2 || "is yours."}</span>
            </h2>
            <p className="text-xs text-slate-300 mb-3 max-w-2xl">{heroData.subtext}</p>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3.5 py-1.5 rounded-full bg-[#c59b27] text-[#090e1a] text-xs font-extrabold">
                {heroData.searchCtaText || "Explore cars"} &rarr;
              </span>
              {[heroData.usp1, heroData.usp2, heroData.usp3].filter(Boolean).map((u, i) => (
                <span
                  key={i}
                  className="px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold text-slate-200"
                >
                  {u}
                </span>
              ))}
            </div>
          </div>

          <div className="row g-4 align-items-start">
          {/* Left Column: 4 Neat Collapsible Panels (Only 1 Open at a Time) */}
          <div className="col-12 col-xl-7 space-y-3">
            {/* Panel 1: Headline & Primary Value Prop */}
            <div className="admin-data-card overflow-hidden">
              <button
                type="button"
                onClick={() => setHeroPanel("headline")}
                className="w-full p-4 bg-slate-50/70 hover:bg-slate-50 flex items-center justify-between gap-2 text-left border-0 cursor-pointer"
              >
                <div>
                  <div className="text-xs font-extrabold text-[#090e1a] flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#090e1a] text-[#f7d58b] font-mono text-[10px]">01</span>
                    <span>Hero Headline, Badge &amp; Search CTA Button</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {heroData.titleLine1} {heroData.titleLine2}
                  </div>
                </div>
                {heroPanel === "headline" ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
              </button>
              {heroPanel === "headline" && (
              <div className="p-4 border-t border-slate-100">
                <div className="row g-3">
                  {/* Eyebrow Pill */}
                  <div className="col-12">
                    <label className="form-label fw-bold text-dark text-xs mb-1.5">
                      Top Eyebrow Pill Badge
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm rounded-3"
                      value={heroData.badgeText || ""}
                      onChange={(e) => setHeroData({ ...heroData, badgeText: e.target.value })}
                      placeholder="e.g. Luxury Self-Drive Redefined"
                    />
                  </div>

                  {/* Title Line 1 */}
                  <div className="col-12 col-md-6">
                    <label className="form-label fw-bold text-dark text-xs mb-1.5">
                      Main Title - Line 1 (White Text)
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm rounded-3"
                      value={heroData.titleLine1 || ""}
                      onChange={(e) => setHeroData({ ...heroData, titleLine1: e.target.value })}
                      placeholder="e.g. Self-Drive Luxury Car"
                    />
                  </div>

                  {/* Title Line 2 */}
                  <div className="col-12 col-md-6">
                    <label className="form-label fw-bold text-dark text-xs mb-1.5">
                      Main Title - Line 2 (Gold Highlight)
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm rounded-3 border-warning"
                      value={heroData.titleLine2 || ""}
                      onChange={(e) => setHeroData({ ...heroData, titleLine2: e.target.value })}
                      placeholder="e.g. Rental in Delhi NCR & Lucknow"
                    />
                  </div>

                  {/* Hero Subtext */}
                  <div className="col-12">
                    <label className="form-label fw-bold text-dark text-xs mb-1.5">
                      Hero Subtitle / Description
                    </label>
                    <textarea
                      rows={2}
                      className="form-control form-control-sm rounded-3"
                      value={heroData.subtext || ""}
                      onChange={(e) => setHeroData({ ...heroData, subtext: e.target.value })}
                      placeholder="Describe key customer benefits..."
                    />
                  </div>

                  <div className="col-12 col-md-6">
                    <label className="form-label fw-bold text-dark text-xs mb-1.5">
                      Search Bar CTA Button Label
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm rounded-3"
                      value={heroData.searchCtaText || ""}
                      onChange={(e) => setHeroData({ ...heroData, searchCtaText: e.target.value })}
                      placeholder="Explore cars"
                    />
                  </div>
                  <div className="col-12 col-md-6">
                    <label className="form-label fw-bold text-dark text-xs mb-1.5 d-block">
                      Rental Mode Switcher
                    </label>
                    <div className="form-check form-switch mt-1">
                      <input
                        id="enableMonthlyModeToggle"
                        type="checkbox"
                        className="form-check-input"
                        checked={heroData.enableMonthlyMode !== false}
                        onChange={(e) =>
                          setHeroData({ ...heroData, enableMonthlyMode: e.target.checked })
                        }
                      />
                      <label htmlFor="enableMonthlyModeToggle" className="form-check-label text-xs fw-semibold text-dark">
                        Show Daily / Monthly toggle in hero search card
                      </label>
                    </div>
                  </div>
                </div>
              </div>
              )}
            </div>

            {/* Panel 2: 3 USP Pills Below Search Form */}
            <div className="admin-data-card overflow-hidden">
              <button
                type="button"
                onClick={() => setHeroPanel("usps")}
                className="w-full p-4 bg-slate-50/70 hover:bg-slate-50 flex items-center justify-between gap-2 text-left border-0 cursor-pointer"
              >
                <div>
                  <div className="text-xs font-extrabold text-[#090e1a] flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#090e1a] text-[#f7d58b] font-mono text-[10px]">02</span>
                    <span>Hero USP Highlight Pills (3) &amp; Icons</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {heroData.usp1 || "Clear rentals"} • {heroData.usp2 || "Airport handover"} • {heroData.usp3 || "Monthly plans"}
                  </div>
                </div>
                {heroPanel === "usps" ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
              </button>
              {heroPanel === "usps" && (
              <div className="p-4 border-t border-slate-100 space-y-3">
                {[
                  { key: "usp1" as const, iconKey: "usp1Icon" as const, fallbackIcon: "ShieldCheck", num: "USP Pill 1" },
                  { key: "usp2" as const, iconKey: "usp2Icon" as const, fallbackIcon: "PlaneLanding", num: "USP Pill 2" },
                  { key: "usp3" as const, iconKey: "usp3Icon" as const, fallbackIcon: "Infinity", num: "USP Pill 3" },
                ].map((usp) => (
                  <div key={usp.key} className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="form-label fw-bold text-dark text-[11px] mb-1">{usp.num} Text</label>
                      <input
                        type="text"
                        className="form-control form-control-sm rounded-3"
                        value={heroData[usp.key] || ""}
                        onChange={(e) => setHeroData({ ...heroData, [usp.key]: e.target.value })}
                      />
                    </div>
                    <AdminIconPicker
                      label={`${usp.num} Icon`}
                      value={heroData[usp.iconKey] || usp.fallbackIcon}
                      onChange={(val) => setHeroData({ ...heroData, [usp.iconKey]: val })}
                    />
                  </div>
                ))}
              </div>
              )}
            </div>

            {/* Panel 3: Search Widget Field Labels & Icons */}
            <div className="admin-data-card overflow-hidden">
              <button
                type="button"
                onClick={() => setHeroPanel("search")}
                className="w-full p-4 bg-slate-50/70 hover:bg-slate-50 flex items-center justify-between gap-2 text-left border-0 cursor-pointer"
              >
                <div>
                  <div className="text-xs font-extrabold text-[#090e1a] flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#090e1a] text-[#f7d58b] font-mono text-[10px]">03</span>
                    <span>Search Form Field Labels &amp; Icons</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Daily / Monthly tab labels, City, Pick-up, Drop-off, Date &amp; Plan duration icons
                  </div>
                </div>
                {heroPanel === "search" ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
              </button>
              {heroPanel === "search" && (
              <div className="p-4 border-t border-slate-100 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 bg-slate-50 border rounded-xl space-y-2">
                    <label className="form-label text-[11px] fw-bold mb-1">Daily Mode Label</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={heroData.dailyLabel ?? "Daily"}
                      onChange={(e) => setHeroData({ ...heroData, dailyLabel: e.target.value })}
                    />
                    <AdminIconPicker
                      label="Daily Tab Icon"
                      value={heroData.dailyIcon || "Clock"}
                      onChange={(val) => setHeroData({ ...heroData, dailyIcon: val })}
                    />
                  </div>
                  <div className="p-3 bg-slate-50 border rounded-xl space-y-2">
                    <label className="form-label text-[11px] fw-bold mb-1">Monthly Mode Label</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={heroData.monthlyLabel ?? "Monthly"}
                      onChange={(e) => setHeroData({ ...heroData, monthlyLabel: e.target.value })}
                    />
                    <AdminIconPicker
                      label="Monthly Tab Icon"
                      value={heroData.monthlyIcon || "Calendar"}
                      onChange={(val) => setHeroData({ ...heroData, monthlyIcon: val })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  <div>
                    <label className="form-label text-[11px] fw-bold mb-1">City Field Label</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={heroData.cityLabel ?? "City"}
                      onChange={(e) => setHeroData({ ...heroData, cityLabel: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label text-[11px] fw-bold mb-1">Pick-up Label</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={heroData.pickupLabel ?? "Pick-up"}
                      onChange={(e) => setHeroData({ ...heroData, pickupLabel: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label text-[11px] fw-bold mb-1">Drop-off Label</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={heroData.dropoffLabel ?? "Drop-off"}
                      onChange={(e) => setHeroData({ ...heroData, dropoffLabel: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label text-[11px] fw-bold mb-1">Daily Start Label</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={heroData.startDateLabel ?? "Pick-up date & time"}
                      onChange={(e) => setHeroData({ ...heroData, startDateLabel: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label text-[11px] fw-bold mb-1">Daily Return Label</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={heroData.returnDateLabel ?? "Return date & time"}
                      onChange={(e) => setHeroData({ ...heroData, returnDateLabel: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label text-[11px] fw-bold mb-1">Monthly Start Label</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={heroData.monthlyStartDateLabel ?? "Start date & time"}
                      onChange={(e) => setHeroData({ ...heroData, monthlyStartDateLabel: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label text-[11px] fw-bold mb-1">Monthly Plan Field Label</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={heroData.planDurationLabel ?? "Plan duration"}
                      onChange={(e) => setHeroData({ ...heroData, planDurationLabel: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="form-label text-[11px] fw-bold mb-1">Monthly Plan Display Text</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={heroData.monthlyPlanValueText ?? "Monthly rental plan"}
                      onChange={(e) => setHeroData({ ...heroData, monthlyPlanValueText: e.target.value })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t">
                  <AdminIconPicker
                    label="City Label Icon"
                    value={heroData.cityIcon || "MapPin"}
                    onChange={(val) => setHeroData({ ...heroData, cityIcon: val })}
                  />
                  <AdminIconPicker
                    label="Pick-up Label Icon"
                    value={heroData.pickupIcon || "MapPin"}
                    onChange={(val) => setHeroData({ ...heroData, pickupIcon: val })}
                  />
                  <AdminIconPicker
                    label="Drop-off Label Icon"
                    value={heroData.dropoffIcon || "Navigation"}
                    onChange={(val) => setHeroData({ ...heroData, dropoffIcon: val })}
                  />
                  <AdminIconPicker
                    label="Pick-up / Start Date Icon"
                    value={heroData.startDateIcon || "Calendar"}
                    onChange={(val) => setHeroData({ ...heroData, startDateIcon: val })}
                  />
                  <AdminIconPicker
                    label="Return Date Icon"
                    value={heroData.returnDateIcon || "Calendar"}
                    onChange={(val) => setHeroData({ ...heroData, returnDateIcon: val })}
                  />
                  <AdminIconPicker
                    label="Monthly Plan Label Icon"
                    value={heroData.monthlyPlanIcon || "CalendarCheck"}
                    onChange={(val) => setHeroData({ ...heroData, monthlyPlanIcon: val })}
                  />
                </div>
              </div>
              )}
            </div>

            {/* Panel 4: Hero City Pickup / Drop-off Stops & Monthly Presets */}
            <div className="admin-data-card overflow-hidden">
              <button
                type="button"
                onClick={() => setHeroPanel("stops")}
                className="w-full p-4 bg-slate-50/70 hover:bg-slate-50 flex items-center justify-between gap-2 text-left border-0 cursor-pointer"
              >
                <div>
                  <div className="text-xs font-extrabold text-[#090e1a] flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#090e1a] text-[#f7d58b] font-mono text-[10px]">04</span>
                    <span>Hero City Pickup / Drop Stops &amp; Monthly Options ({Object.keys(heroData.cityStops || {}).length} Cities)</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Configure airport &amp; hub dropdown stops shown in Hero search bar
                  </div>
                </div>
                {heroPanel === "stops" ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
              </button>
              {heroPanel === "stops" && (
              <div className="p-4 border-t border-slate-100 space-y-4">
                <div className="space-y-2.5">
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                    <div>
                      <h6 className="fw-bold text-dark text-xs mb-0">
                        Monthly Mode Default Option ({(heroData.monthlyDurations || []).length})
                      </h6>
                      <p className="text-muted text-[11px] mb-0">
                        First item sets the default starting month count for the Hero +/- stepper.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setHeroData({
                          ...heroData,
                          monthlyDurations: [
                            ...(heroData.monthlyDurations || []),
                            { months: 1, label: "1 Month" },
                          ],
                        })
                      }
                      className="btn btn-sm btn-outline-primary rounded-pill px-3 text-xs d-inline-flex align-items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Duration</span>
                    </button>
                  </div>
                  <div className="row g-2">
                    {(heroData.monthlyDurations || []).map((dur, dIdx) => (
                      <div key={dIdx} className="col-12 col-sm-6">
                        <div className="d-flex items-center gap-2 p-2 border rounded-3 bg-white">
                          <input
                            type="number"
                            min={1}
                            max={60}
                            className="form-control form-control-sm"
                            style={{ width: "70px" }}
                            value={dur.months}
                            onChange={(e) => {
                              const next = [...(heroData.monthlyDurations || [])];
                              next[dIdx] = { ...next[dIdx], months: Math.max(1, Number(e.target.value) || 1) };
                              setHeroData({ ...heroData, monthlyDurations: next });
                            }}
                            title="Months count"
                          />
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Display label (e.g. 3 Months)"
                            value={dur.label}
                            onChange={(e) => {
                              const next = [...(heroData.monthlyDurations || [])];
                              next[dIdx] = { ...next[dIdx], label: e.target.value };
                              setHeroData({ ...heroData, monthlyDurations: next });
                            }}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setHeroData({
                                ...heroData,
                                monthlyDurations: (heroData.monthlyDurations || []).filter((_, i) => i !== dIdx),
                              })
                            }
                            className="btn btn-sm btn-outline-danger p-1.5 rounded shrink-0"
                            title="Remove Duration"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* City Stops */}
                <div className="pt-3 border-top space-y-3">
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                    <div>
                      <h6 className="fw-bold text-dark text-xs mb-0">
                        City Pickup &amp; Drop-off Stops ({Object.keys(heroData.cityStops || {}).length} Cities)
                      </h6>
                      <p className="text-muted text-[11px] mb-0">
                        Customize Pick-up &amp; Drop-off stops per city slug.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const slug = window.prompt("Enter city slug (e.g. noida, jaipur):", "delhi-ncr")?.trim().toLowerCase();
                        if (!slug) return;
                        const stops = { ...(heroData.cityStops || {}) };
                        if (!stops[slug]) {
                          stops[slug] = {
                            cityLabel: slug.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()),
                            pickup: [{ value: `${slug} Airport Terminal`, label: "Airport Terminal" }],
                            drop: [{ value: "Same as Pickup Location", label: "Same as pickup" }],
                          };
                          setHeroData({ ...heroData, cityStops: stops });
                        }
                      }}
                      className="btn btn-sm btn-outline-primary rounded-pill px-3 text-xs d-inline-flex align-items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add City Group</span>
                    </button>
                  </div>

                  {Object.entries(heroData.cityStops || {}).map(([cityKey, grp]) => (
                    <div key={cityKey} className="p-3 rounded-3 border bg-slate-50/60 space-y-3">
                      <div className="d-flex flex-wrap items-center justify-content-between gap-2 pb-2 border-bottom">
                        <div className="d-flex items-center gap-2">
                          <span className="badge bg-amber-100 text-amber-800 font-mono text-[10px]">{cityKey}</span>
                          <input
                            type="text"
                            className="form-control form-control-sm fw-bold"
                            style={{ width: "170px" }}
                            value={grp.cityLabel || cityKey}
                            onChange={(e) => {
                              const stops = { ...(heroData.cityStops || {}) };
                              stops[cityKey] = { ...grp, cityLabel: e.target.value };
                              setHeroData({ ...heroData, cityStops: stops });
                            }}
                            placeholder="City Label"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const stops = { ...(heroData.cityStops || {}) };
                            delete stops[cityKey];
                            setHeroData({ ...heroData, cityStops: stops });
                          }}
                          className="btn btn-sm btn-outline-danger text-xs px-2 py-1"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="row g-3">
                        <div className="col-12 col-md-6 space-y-2">
                          <div className="d-flex items-center justify-content-between">
                            <span className="text-[11px] fw-bold text-slate-700">Pick-up Stops ({(grp.pickup || []).length})</span>
                            <button
                              type="button"
                              onClick={() => {
                                const stops = { ...(heroData.cityStops || {}) };
                                stops[cityKey] = {
                                  ...grp,
                                  pickup: [...(grp.pickup || []), { value: "New Pickup Stop", label: "New Pickup Stop" }],
                                };
                                setHeroData({ ...heroData, cityStops: stops });
                              }}
                              className="btn btn-sm btn-light border text-[11px] px-2 py-0.5"
                            >
                              + Add Pick-up
                            </button>
                          </div>
                          {(grp.pickup || []).map((st, sIdx) => (
                            <div key={sIdx} className="d-flex items-center gap-1.5">
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder="Label"
                                value={st.label}
                                onChange={(e) => {
                                  const stops = { ...(heroData.cityStops || {}) };
                                  const next = [...(grp.pickup || [])];
                                  next[sIdx] = { ...next[sIdx], label: e.target.value, value: next[sIdx].value || e.target.value };
                                  stops[cityKey] = { ...grp, pickup: next };
                                  setHeroData({ ...heroData, cityStops: stops });
                                }}
                              />
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder="Full value"
                                value={st.value}
                                onChange={(e) => {
                                  const stops = { ...(heroData.cityStops || {}) };
                                  const next = [...(grp.pickup || [])];
                                  next[sIdx] = { ...next[sIdx], value: e.target.value };
                                  stops[cityKey] = { ...grp, pickup: next };
                                  setHeroData({ ...heroData, cityStops: stops });
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const stops = { ...(heroData.cityStops || {}) };
                                  stops[cityKey] = { ...grp, pickup: (grp.pickup || []).filter((_, i) => i !== sIdx) };
                                  setHeroData({ ...heroData, cityStops: stops });
                                }}
                                className="btn btn-sm btn-outline-danger p-1 shrink-0"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>

                        <div className="col-12 col-md-6 space-y-2">
                          <div className="d-flex items-center justify-content-between">
                            <span className="text-[11px] fw-bold text-slate-700">Drop-off Stops ({(grp.drop || []).length})</span>
                            <button
                              type="button"
                              onClick={() => {
                                const stops = { ...(heroData.cityStops || {}) };
                                stops[cityKey] = {
                                  ...grp,
                                  drop: [...(grp.drop || []), { value: "New Drop-off Stop", label: "New Drop-off Stop" }],
                                };
                                setHeroData({ ...heroData, cityStops: stops });
                              }}
                              className="btn btn-sm btn-light border text-[11px] px-2 py-0.5"
                            >
                              + Add Drop-off
                            </button>
                          </div>
                          {(grp.drop || []).map((st, sIdx) => (
                            <div key={sIdx} className="d-flex items-center gap-1.5">
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder="Label"
                                value={st.label}
                                onChange={(e) => {
                                  const stops = { ...(heroData.cityStops || {}) };
                                  const next = [...(grp.drop || [])];
                                  next[sIdx] = { ...next[sIdx], label: e.target.value, value: next[sIdx].value || e.target.value };
                                  stops[cityKey] = { ...grp, drop: next };
                                  setHeroData({ ...heroData, cityStops: stops });
                                }}
                              />
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder="Full value"
                                value={st.value}
                                onChange={(e) => {
                                  const stops = { ...(heroData.cityStops || {}) };
                                  const next = [...(grp.drop || [])];
                                  next[sIdx] = { ...next[sIdx], value: e.target.value };
                                  stops[cityKey] = { ...grp, drop: next };
                                  setHeroData({ ...heroData, cityStops: stops });
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const stops = { ...(heroData.cityStops || {}) };
                                  stops[cityKey] = { ...grp, drop: (grp.drop || []).filter((_, i) => i !== sIdx) };
                                  setHeroData({ ...heroData, cityStops: stops });
                                }}
                                className="btn btn-sm btn-outline-danger p-1 shrink-0"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              )}
            </div>
          </div>

          {/* Right Column: Hero Video / Backdrop Upload & Compact Preview */}
          <div className="col-12 col-xl-5">
            <div className="card border pastel-card pastel-card-mint">
              <div className="card-header bg-transparent border-bottom d-flex align-items-center justify-content-between p-3.5">
                <div className="d-flex align-items-center gap-2">
                  <Video className="w-4 h-4 text-emerald-600" />
                  <h6 className="mb-0 fw-bold text-dark">Hero Video &amp; Backdrop Media</h6>
                </div>
                <div className="btn-group btn-group-sm" role="group" aria-label="Hero media mode">
                  <button
                    type="button"
                    className={`btn ${
                      (heroData.mediaMode || "video") === "video"
                        ? "btn-dark"
                        : "btn-outline-secondary"
                    } text-xs px-2.5`}
                    onClick={() => setHeroData({ ...heroData, mediaMode: "video" })}
                  >
                    Live Video
                  </button>
                  <button
                    type="button"
                    className={`btn ${
                      heroData.mediaMode === "image"
                        ? "btn-dark"
                        : "btn-outline-secondary"
                    } text-xs px-2.5`}
                    onClick={() => setHeroData({ ...heroData, mediaMode: "image" })}
                  >
                    Static Image
                  </button>
                </div>
              </div>
              <div className="card-body p-4">
                {/* Video Upload & Path when in Live Video mode */}
                {(heroData.mediaMode || "video") === "video" && (
                  <div className="mb-3 p-3 rounded-4 border bg-white">
                    <div className="d-flex align-items-center justify-content-between mb-2">
                      <span className="fw-bold text-dark text-xs d-flex align-items-center gap-1.5">
                        <Video className="w-3.5 h-3.5 text-amber-600" />
                        Looping Hero Video (.mp4 / .webm)
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary rounded-pill px-2.5 py-0.5 text-[11px] fw-semibold"
                        onClick={() => videoInputRef.current?.click()}
                        disabled={isUploadingVideo}
                      >
                        {isUploadingVideo ? "Uploading..." : "Upload Video"}
                      </button>
                      <input
                        type="file"
                        ref={videoInputRef}
                        onChange={handleVideoUpload}
                        accept="video/mp4,video/webm"
                        className="d-none"
                      />
                    </div>
                    <div className="input-group input-group-sm">
                      <input
                        type="text"
                        className="form-control"
                        value={heroData.videoUrl || ""}
                        onChange={(e) => setHeroData({ ...heroData, videoUrl: e.target.value })}
                        placeholder="/assets/video/vroomo-car-rental-video.mp4"
                      />
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() =>
                          setHeroData({
                            ...heroData,
                            videoUrl: "/assets/video/vroomo-car-rental-video.mp4",
                          })
                        }
                      >
                        Reset Default
                      </button>
                    </div>
                    <div className="form-text text-[11px] text-muted mt-1">
                      Supports MP4/WebM up to 25MB. Stored in /uploads/hero-video/.
                    </div>
                  </div>
                )}

                {/* Upload Box for Poster / Fallback Image */}
                <div
                  className="border-2 border-dashed rounded-4 p-3 text-center mb-3 position-relative"
                  style={{
                    backgroundColor: "#f8fafc",
                    borderColor: "#cbd5e1",
                    cursor: "pointer",
                  }}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileUpload}
                    accept="image/jpeg,image/png,image/webp"
                    className="d-none"
                  />

                  {isUploading ? (
                    <div className="py-3">
                      <RefreshCw className="w-6 h-6 text-primary animate-spin mx-auto mb-1" />
                      <p className="fw-bold text-xs text-dark mb-0">Uploading poster/backdrop image...</p>
                    </div>
                  ) : (
                    <div className="py-1">
                      <UploadCloud className="w-7 h-7 text-emerald-600 mx-auto mb-1" />
                      <h6 className="fw-bold text-dark text-xs mb-0.5">
                        {(heroData.mediaMode || "video") === "video"
                          ? "Upload Video Poster / Fallback Image"
                          : "Upload Static Hero Background Image"}
                      </h6>
                      <p className="text-muted text-[11px] mb-0">
                        PNG, JPG, WebP (Max 8MB)
                      </p>
                    </div>
                  )}
                </div>

                {uploadError && (
                  <div className="alert alert-danger py-2 px-3 text-xs rounded-3 mb-3 d-flex align-items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}

                {/* Direct Poster / Fallback Path Input */}
                <div className="mb-3">
                  <label className="form-label fw-bold text-dark text-xs mb-1">
                    {(heroData.mediaMode || "video") === "video"
                      ? "Video Poster Image Path / URL"
                      : "Active Background Image Path / URL"}
                  </label>
                  <div className="input-group input-group-sm">
                    <input
                      type="text"
                      className="form-control"
                      value={heroData.posterImage || heroData.bgImage || ""}
                      onChange={(e) =>
                        setHeroData({
                          ...heroData,
                          bgImage: e.target.value,
                          posterImage: e.target.value,
                        })
                      }
                      placeholder="/assets/img/hero-video-poster.jpg"
                    />
                    <button
                      type="button"
                      className="btn btn-outline-primary"
                      onClick={() => setMediaTarget("hero")}
                      title="Pick an uploaded image from Media Library"
                    >
                      <FolderOpen className="w-3.5 h-3.5 me-1 d-inline" />
                      Media Library
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      onClick={() =>
                        setHeroData({
                          ...heroData,
                          bgImage: "/assets/img/hero-video-poster.jpg",
                          posterImage: "/assets/img/hero-video-poster.jpg",
                        })
                      }
                      title="Reset to default hero poster"
                    >
                      Reset Default
                    </button>
                  </div>
                </div>

                {/* Compact Live Media Thumbnail */}
                <div className="rounded-4 overflow-hidden border bg-[#090e1a] position-relative" style={{ aspectRatio: "16/9" }}>
                  {(heroData.mediaMode || "video") === "video" && heroData.videoUrl ? (
                    <video
                      key={heroData.videoUrl}
                      src={heroData.videoUrl}
                      poster={heroData.posterImage || heroData.bgImage || "/assets/img/hero-video-poster.jpg"}
                      muted
                      loop
                      autoPlay
                      playsInline
                      className="w-100 h-100 object-fit-cover"
                    />
                  ) : (
                    <img
                      src={heroData.bgImage || heroData.posterImage || "/assets/img/hero-video-poster.jpg"}
                      alt="Hero Backdrop Preview"
                      className="w-100 h-100 object-fit-cover"
                    />
                  )}
                  <span className="position-absolute bottom-0 start-0 m-2 badge bg-dark/80 text-white text-[10px]">
                    Active {(heroData.mediaMode || "video") === "video" ? "Video Scene" : "Backdrop Image"}
                  </span>
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* Tab 1b: All Homepage Sections, Headings, Buttons, Benefits, Facts & Steps (Organized Sub-Panels) */}
      {activeTab === "sections" && (
        <div className="space-y-4">
          <div className="admin-data-card p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="admin-pill-bar admin-pill-bar--sm" role="tablist" aria-label="Homepage section editor">
              {[
                { key: "locations", label: "Locations Header" },
                { key: "fleet", label: "Fleet Showcase" },
                { key: "offers", label: "Offers & Coupons" },
                { key: "whyUs", label: "Why Us & 4 Steps" },
                { key: "reviews", label: "Reviews & Travel Desk" },
                { key: "faqs", label: "FAQs & SEO Strip" },
              ].map((sp) => (
                <button
                  key={sp.key}
                  type="button"
                  role="tab"
                  aria-selected={sectionPanel === sp.key}
                  onClick={() => setSectionPanel(sp.key as any)}
                  className={`admin-pill-btn ${sectionPanel === sp.key ? "active" : ""}`}
                >
                  {sp.label}
                </button>
              ))}
            </div>
            <Link href="/admin/cms/seo" className="text-xs font-bold text-[#c59b27] hover:underline shrink-0">
              Page Titles &amp; Meta SEO &rarr;
            </Link>
          </div>

          <div className="row g-4">
            {/* Locations Section */}
            {sectionPanel === "locations" && (
            <div className="col-12">
              <div className="admin-data-card overflow-hidden">
                <div className="bg-slate-50/80 border-b border-slate-200/80 px-4 py-3">
                  <h6 className="mb-0 fw-bold text-[#090e1a]">Section 2: Choose Location Headings &amp; CTA</h6>
                </div>
                <div className="p-4 row g-3">
                  <div className="col-12">
                    <AdminIconPicker
                      label="Eyebrow Icon"
                      value={sections.locationsSection?.eyebrowIcon || "MapPin"}
                      onChange={(val) =>
                        setSections({
                          ...sections,
                          locationsSection: { ...sections.locationsSection!, eyebrowIcon: val },
                        })
                      }
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-[11px] fw-bold mb-1">Eyebrow Pill</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.locationsSection?.eyebrow || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          locationsSection: { ...sections.locationsSection!, eyebrow: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-[11px] fw-bold mb-1">Card Button Text</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.locationsSection?.ctaText || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          locationsSection: { ...sections.locationsSection!, ctaText: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-[11px] fw-bold mb-1">Title</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.locationsSection?.title || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          locationsSection: { ...sections.locationsSection!, title: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-[11px] fw-bold mb-1">Title Gold Highlight</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.locationsSection?.titleHighlight || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          locationsSection: { ...sections.locationsSection!, titleHighlight: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label text-[11px] fw-bold mb-1">Subtitle</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.locationsSection?.subtitle || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          locationsSection: { ...sections.locationsSection!, subtitle: e.target.value },
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
            )}

            {/* Most Booked Cars Section */}
            {sectionPanel === "fleet" && (
            <div className="col-12">
              <div className="admin-data-card overflow-hidden">
                <div className="bg-slate-50/80 border-b border-slate-200/80 px-4 py-3">
                  <h6 className="mb-0 fw-bold text-[#090e1a]">Section 3: Most Booked Cars Headings &amp; Button</h6>
                </div>
                <div className="p-4 row g-3">
                  <div className="col-12">
                    <AdminIconPicker
                      label="Eyebrow Icon"
                      value={sections.fleetSection?.eyebrowIcon || "Flame"}
                      onChange={(val) =>
                        setSections({
                          ...sections,
                          fleetSection: { ...sections.fleetSection!, eyebrowIcon: val },
                        })
                      }
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-[11px] fw-bold mb-1">Eyebrow Tag</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.fleetSection?.eyebrow || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          fleetSection: { ...sections.fleetSection!, eyebrow: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-[11px] fw-bold mb-1">Car Card CTA Text</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.fleetSection?.cardButtonText || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          fleetSection: { ...sections.fleetSection!, cardButtonText: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-[11px] fw-bold mb-1">Title</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.fleetSection?.title || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          fleetSection: { ...sections.fleetSection!, title: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-[11px] fw-bold mb-1">Title Gold Highlight</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.fleetSection?.titleHighlight || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          fleetSection: { ...sections.fleetSection!, titleHighlight: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label text-[11px] fw-bold mb-1">Subtitle</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.fleetSection?.subtitle || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          fleetSection: { ...sections.fleetSection!, subtitle: e.target.value },
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
            )}

            {/* Exclusive Offers Section */}
            {sectionPanel === "offers" && (
            <div className="col-12">
              <div className="admin-data-card overflow-hidden">
                <div className="bg-slate-50/80 border-b border-slate-200/80 px-4 py-3">
                  <h6 className="mb-0 fw-bold text-[#090e1a]">Section 4: Exclusive Offers Headings &amp; Code Label</h6>
                </div>
                <div className="p-4 row g-3">
                  <div className="col-12 col-md-4">
                    <AdminIconPicker
                      label="Eyebrow Icon"
                      value={sections.offersSection?.eyebrowIcon || "Sparkles"}
                      onChange={(val) =>
                        setSections({
                          ...sections,
                          offersSection: { ...sections.offersSection!, eyebrowIcon: val },
                        })
                      }
                    />
                  </div>
                  <div className="col-6 col-md-4">
                    <label className="form-label text-[11px] fw-bold mb-1">Eyebrow Pill</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.offersSection?.eyebrow || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          offersSection: { ...sections.offersSection!, eyebrow: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6 col-md-4">
                    <label className="form-label text-[11px] fw-bold mb-1">Promo Code Button Prefix</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.offersSection?.codeLabel || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          offersSection: { ...sections.offersSection!, codeLabel: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6 col-md-3">
                    <label className="form-label text-[11px] fw-bold mb-1">Title</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.offersSection?.title || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          offersSection: { ...sections.offersSection!, title: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6 col-md-3">
                    <label className="form-label text-[11px] fw-bold mb-1">Title Gold Highlight</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.offersSection?.titleHighlight || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          offersSection: { ...sections.offersSection!, titleHighlight: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-12 col-md-6">
                    <label className="form-label text-[11px] fw-bold mb-1">Subtitle</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.offersSection?.subtitle || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          offersSection: { ...sections.offersSection!, subtitle: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-12 col-md-4">
                    <label className="form-label text-[11px] fw-bold mb-1">Percentage Offer Badge Text</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.offersSection?.percentageTag ?? "Special Percentage Savings"}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          offersSection: { ...sections.offersSection!, percentageTag: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-12 col-md-4">
                    <label className="form-label text-[11px] fw-bold mb-1">Fixed Discount Badge Text</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.offersSection?.fixedTag ?? "Welcome Deal"}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          offersSection: { ...sections.offersSection!, fixedTag: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-12 col-md-4">
                    <label className="form-label text-[11px] fw-bold mb-1">Default Card Subtext</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.offersSection?.defaultSubtext ?? "Valid on luxury self-drive fleet in Delhi NCR & Lucknow."}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          offersSection: { ...sections.offersSection!, defaultSubtext: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label text-[11px] fw-bold mb-1">
                      Default Offer Card Images (comma-separated URLs matching cards 1–3)
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm font-monospace"
                      value={(sections.offersSection?.cardImages || ["/assets/img/cars/11.jpg", "/assets/img/cars/7.jpg", "/assets/img/cars/3.jpg"]).join(", ")}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          offersSection: {
                            ...sections.offersSection!,
                            cardImages: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                          },
                        })
                      }
                    />
                  </div>

                  {/* Per-Coupon Visual Card Overrides CRUD */}
                  <div className="col-12 pt-2 border-top space-y-2">
                    <div className="d-flex flex-wrap items-center justify-content-between gap-2">
                      <div>
                        <span className="text-[11px] fw-bold text-slate-800 d-block">
                          Per-Coupon Card Overrides ({(sections.offersSection?.cardOverrides || []).length})
                        </span>
                        <span className="text-[10.5px] text-muted">
                          Optional: override badge tag, headline, subtext, or background image for a specific live coupon code (codes managed in <Link href="/admin/coupons">Coupons &amp; Offers</Link>).
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSections({
                            ...sections,
                            offersSection: {
                              ...sections.offersSection!,
                              cardOverrides: [
                                ...(sections.offersSection?.cardOverrides || []),
                                { code: "WELCOME10", tag: "Welcome Deal", title: "", subtext: "", imageUrl: "" },
                              ],
                            },
                          })
                        }
                        className="btn btn-sm btn-outline-primary rounded-pill px-3 text-xs d-inline-flex align-items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Card Override</span>
                      </button>
                    </div>
                    {(sections.offersSection?.cardOverrides || []).map((ov, oIdx) => (
                      <div key={oIdx} className="row g-2 align-items-center p-2 border rounded-3 bg-slate-50">
                        <div className="col-6 col-md-2">
                          <input
                            type="text"
                            className="form-control form-control-sm font-monospace fw-bold"
                            placeholder="CODE"
                            value={ov.code}
                            onChange={(e) => {
                              const next = [...(sections.offersSection?.cardOverrides || [])];
                              next[oIdx] = { ...next[oIdx], code: e.target.value.toUpperCase() };
                              setSections({ ...sections, offersSection: { ...sections.offersSection!, cardOverrides: next } });
                            }}
                          />
                        </div>
                        <div className="col-6 col-md-2">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Badge tag"
                            value={ov.tag || ""}
                            onChange={(e) => {
                              const next = [...(sections.offersSection?.cardOverrides || [])];
                              next[oIdx] = { ...next[oIdx], tag: e.target.value };
                              setSections({ ...sections, offersSection: { ...sections.offersSection!, cardOverrides: next } });
                            }}
                          />
                        </div>
                        <div className="col-12 col-md-3">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Custom title (optional)"
                            value={ov.title || ""}
                            onChange={(e) => {
                              const next = [...(sections.offersSection?.cardOverrides || [])];
                              next[oIdx] = { ...next[oIdx], title: e.target.value };
                              setSections({ ...sections, offersSection: { ...sections.offersSection!, cardOverrides: next } });
                            }}
                          />
                        </div>
                        <div className="col-10 col-md-4">
                          <input
                            type="text"
                            className="form-control form-control-sm font-monospace"
                            placeholder="Image URL (e.g. /uploads/cars/...)"
                            value={ov.imageUrl || ""}
                            onChange={(e) => {
                              const next = [...(sections.offersSection?.cardOverrides || [])];
                              next[oIdx] = { ...next[oIdx], imageUrl: e.target.value };
                              setSections({ ...sections, offersSection: { ...sections.offersSection!, cardOverrides: next } });
                            }}
                          />
                        </div>
                        <div className="col-2 col-md-1 text-end">
                          <button
                            type="button"
                            onClick={() => {
                              const next = (sections.offersSection?.cardOverrides || []).filter((_, i) => i !== oIdx);
                              setSections({ ...sections, offersSection: { ...sections.offersSection!, cardOverrides: next } });
                            }}
                            className="btn btn-sm btn-outline-danger p-1.5 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            )}
          </div>

          {/* Section 5: Why Drivers Prefer PrimeRides & Milestone Counters (Exact Homepage Order) */}
          {sectionPanel === "whyUs" && (
          <div className="admin-data-card p-4 sm:p-5 bg-white">
            <h6 className="fw-bold text-dark mb-3">
              Section 5: Why Drivers Prefer PrimeRides &amp; Milestone Counters (Full CRUD)
            </h6>
            <div className="row g-3 mb-4">
              <div className="col-12 col-md-6">
                <AdminIconPicker
                  label="Section Eyebrow Icon"
                  value={sections.aboutSection?.eyebrowIcon || "Sparkles"}
                  onChange={(val) =>
                    setSections({
                      ...sections,
                      aboutSection: { ...sections.aboutSection!, eyebrowIcon: val },
                    })
                  }
                />
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label text-[11px] fw-bold mb-1">Eyebrow</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={sections.aboutSection?.eyebrow || ""}
                  onChange={(e) =>
                    setSections({
                      ...sections,
                      aboutSection: { ...sections.aboutSection!, eyebrow: e.target.value },
                    })
                  }
                />
              </div>
              <div className="col-12 col-md-4">
                <label className="form-label text-[11px] fw-bold mb-1">Title</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={sections.aboutSection?.title || ""}
                  onChange={(e) =>
                    setSections({
                      ...sections,
                      aboutSection: { ...sections.aboutSection!, title: e.target.value },
                    })
                  }
                />
              </div>
              <div className="col-12 col-md-4">
                <label className="form-label text-[11px] fw-bold mb-1">Title Highlight</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={sections.aboutSection?.titleHighlight || ""}
                  onChange={(e) =>
                    setSections({
                      ...sections,
                      aboutSection: { ...sections.aboutSection!, titleHighlight: e.target.value },
                    })
                  }
                />
              </div>
              <div className="col-12 col-md-4">
                <label className="form-label text-[11px] fw-bold mb-1">Rating Badge</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={sections.aboutSection?.ratingValue || ""}
                  onChange={(e) =>
                    setSections({
                      ...sections,
                      aboutSection: { ...sections.aboutSection!, ratingValue: e.target.value },
                    })
                  }
                />
              </div>
              <div className="col-12 col-md-8">
                <label className="form-label text-[11px] fw-bold mb-1">Subtitle</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={sections.aboutSection?.subtitle || ""}
                  onChange={(e) =>
                    setSections({
                      ...sections,
                      aboutSection: { ...sections.aboutSection!, subtitle: e.target.value },
                    })
                  }
                />
              </div>
              <div className="col-12 col-md-4">
                <label className="form-label text-[11px] fw-bold mb-1">Rating Caption</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={sections.aboutSection?.ratingCaption || ""}
                  onChange={(e) =>
                    setSections({
                      ...sections,
                      aboutSection: { ...sections.aboutSection!, ratingCaption: e.target.value },
                    })
                  }
                />
              </div>
            </div>

            {/* Facts Counters CRUD */}
            <div className="border-top pt-3 mb-4">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <span className="fw-bold text-xs text-dark">
                  Milestone Counter Stats ({(sections.aboutSection?.facts || []).length})
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary rounded-pill text-xs"
                  onClick={() =>
                    setSections({
                      ...sections,
                      aboutSection: {
                        ...sections.aboutSection!,
                        facts: [
                          ...(sections.aboutSection?.facts || []),
                          { value: 100, decimals: 0, suffix: "+", label: "New Stat" },
                        ],
                      },
                    })
                  }
                >
                  + Add Counter
                </button>
              </div>
              <div className="row g-2">
                {(sections.aboutSection?.facts || []).map((f, idx) => (
                  <div key={idx} className="col-12 col-md-6 col-xl-3">
                    <div className="p-2.5 rounded-3 border bg-light space-y-1.5">
                      <div className="d-flex gap-1.5">
                        <input
                          type="number"
                          className="form-control form-control-sm"
                          value={f.value}
                          onChange={(e) => {
                            const next = [...(sections.aboutSection?.facts || [])];
                            next[idx] = { ...next[idx], value: Number(e.target.value) || 0 };
                            setSections({
                              ...sections,
                              aboutSection: { ...sections.aboutSection!, facts: next },
                            });
                          }}
                          placeholder="Value"
                        />
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          style={{ maxWidth: "70px" }}
                          value={f.suffix}
                          onChange={(e) => {
                            const next = [...(sections.aboutSection?.facts || [])];
                            next[idx] = { ...next[idx], suffix: e.target.value };
                            setSections({
                              ...sections,
                              aboutSection: { ...sections.aboutSection!, facts: next },
                            });
                          }}
                          placeholder="K+"
                        />
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() =>
                            setSections({
                              ...sections,
                              aboutSection: {
                                ...sections.aboutSection!,
                                facts: (sections.aboutSection?.facts || []).filter((_, i) => i !== idx),
                              },
                            })
                          }
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={f.label}
                        onChange={(e) => {
                          const next = [...(sections.aboutSection?.facts || [])];
                          next[idx] = { ...next[idx], label: e.target.value };
                          setSections({
                            ...sections,
                            aboutSection: { ...sections.aboutSection!, facts: next },
                          });
                        }}
                        placeholder="Stat Label"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Benefits CRUD */}
            <div className="border-top pt-3 mb-4">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <span className="fw-bold text-xs text-dark">
                  Advantage Benefit Cards ({(sections.aboutSection?.benefits || []).length})
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary rounded-pill text-xs"
                  onClick={() =>
                    setSections({
                      ...sections,
                      aboutSection: {
                        ...sections.aboutSection!,
                        benefits: [
                          ...(sections.aboutSection?.benefits || []),
                          { icon: "ShieldCheck", title: "New Benefit", desc: "Describe benefit" },
                        ],
                      },
                    })
                  }
                >
                  + Add Benefit Card
                </button>
              </div>
              <div className="row g-3">
                {(sections.aboutSection?.benefits || []).map((b, idx) => (
                  <div key={idx} className="col-12 col-md-6">
                    <div className="p-3 rounded-3 border bg-light d-flex flex-column gap-2">
                      <div className="d-flex gap-2">
                        <input
                          type="text"
                          className="form-control form-control-sm fw-bold"
                          value={b.title}
                          onChange={(e) => {
                            const next = [...(sections.aboutSection?.benefits || [])];
                            next[idx] = { ...next[idx], title: e.target.value };
                            setSections({
                              ...sections,
                              aboutSection: { ...sections.aboutSection!, benefits: next },
                            });
                          }}
                        />
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() =>
                            setSections({
                              ...sections,
                              aboutSection: {
                                ...sections.aboutSection!,
                                benefits: (sections.aboutSection?.benefits || []).filter((_, i) => i !== idx),
                              },
                            })
                          }
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={b.desc}
                        onChange={(e) => {
                          const next = [...(sections.aboutSection?.benefits || [])];
                          next[idx] = { ...next[idx], desc: e.target.value };
                          setSections({
                            ...sections,
                            aboutSection: { ...sections.aboutSection!, benefits: next },
                          });
                        }}
                      />
                      <AdminIconPicker
                        label="Benefit Icon"
                        value={b.icon || "ShieldCheck"}
                        onChange={(val) => {
                          const next = [...(sections.aboutSection?.benefits || [])];
                          next[idx] = { ...next[idx], icon: val };
                          setSections({
                            ...sections,
                            aboutSection: { ...sections.aboutSection!, benefits: next },
                          });
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 6: Book Your Car in 4 Easy Steps CRUD */}
            <div className="border-top pt-3">
              <h6 className="fw-bold text-dark mb-3">
                Section 6: Book Your Car in 4 Easy Steps (Full CRUD)
              </h6>
              <div className="row g-2 mb-3">
                <div className="col-12 col-md-6">
                  <AdminIconPicker
                    label="Process Eyebrow Icon"
                    value={sections.aboutSection?.processEyebrowIcon || "Route"}
                    onChange={(val) =>
                      setSections({
                        ...sections,
                        aboutSection: { ...sections.aboutSection!, processEyebrowIcon: val },
                      })
                    }
                  />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label text-[11px] fw-bold mb-1">Process Eyebrow</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={sections.aboutSection?.processEyebrow || ""}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        aboutSection: { ...sections.aboutSection!, processEyebrow: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label text-[11px] fw-bold mb-1">Process Title</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={sections.aboutSection?.processTitle || ""}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        aboutSection: { ...sections.aboutSection!, processTitle: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label text-[11px] fw-bold mb-1">Process Title Highlight</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={sections.aboutSection?.processTitleHighlight || ""}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        aboutSection: { ...sections.aboutSection!, processTitleHighlight: e.target.value },
                      })
                    }
                  />
                </div>
              </div>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <span className="fw-bold text-xs text-dark">
                  Booking Process Steps ({(sections.aboutSection?.processSteps || []).length})
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary rounded-pill text-xs"
                  onClick={() => {
                    const currentSteps = sections.aboutSection?.processSteps || [];
                    const num = String(currentSteps.length + 1).padStart(2, "0");
                    setSections({
                      ...sections,
                      aboutSection: {
                        ...sections.aboutSection!,
                        processSteps: [
                          ...currentSteps,
                          { number: num, icon: "fa-solid fa-car", title: "New Step", description: "Step details" },
                        ],
                      },
                    });
                  }}
                >
                  + Add Step
                </button>
              </div>
              <div className="row g-3">
                {(sections.aboutSection?.processSteps || []).map((st, idx) => (
                  <div key={idx} className="col-12 col-md-6">
                    <div className="p-3 rounded-3 border bg-light d-flex flex-column gap-2">
                      <div className="d-flex gap-2">
                        <input
                          type="text"
                          className="form-control form-control-sm fw-bold"
                          style={{ maxWidth: "60px" }}
                          value={st.number}
                          onChange={(e) => {
                            const next = [...(sections.aboutSection?.processSteps || [])];
                            next[idx] = { ...next[idx], number: e.target.value };
                            setSections({
                              ...sections,
                              aboutSection: { ...sections.aboutSection!, processSteps: next },
                            });
                          }}
                        />
                        <input
                          type="text"
                          className="form-control form-control-sm fw-bold"
                          value={st.title}
                          onChange={(e) => {
                            const next = [...(sections.aboutSection?.processSteps || [])];
                            next[idx] = { ...next[idx], title: e.target.value };
                            setSections({
                              ...sections,
                              aboutSection: { ...sections.aboutSection!, processSteps: next },
                            });
                          }}
                        />
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() =>
                            setSections({
                              ...sections,
                              aboutSection: {
                                ...sections.aboutSection!,
                                processSteps: (sections.aboutSection?.processSteps || []).filter((_, i) => i !== idx),
                              },
                            })
                          }
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={st.description}
                        onChange={(e) => {
                          const next = [...(sections.aboutSection?.processSteps || [])];
                          next[idx] = { ...next[idx], description: e.target.value };
                          setSections({
                            ...sections,
                            aboutSection: { ...sections.aboutSection!, processSteps: next },
                          });
                        }}
                      />
                      <AdminIconPicker
                        label="Step Icon"
                        value={st.icon || "fa-solid fa-car"}
                        onChange={(val) => {
                          const next = [...(sections.aboutSection?.processSteps || [])];
                          next[idx] = { ...next[idx], icon: val };
                          setSections({
                            ...sections,
                            aboutSection: { ...sections.aboutSection!, processSteps: next },
                          });
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          )}

          <div className="row g-4">
            {/* Testimonials & Blog Section */}
            {sectionPanel === "reviews" && (
            <div className="col-12">
              <div className="admin-data-card overflow-hidden">
                <div className="bg-slate-50/80 border-b border-slate-200/80 px-4 py-3">
                  <h6 className="mb-0 fw-bold text-[#090e1a]">Sections 7 &amp; 8: Reviews &amp; Travel Desk Headings</h6>
                </div>
                <div className="p-4 row g-3">
                  <div className="col-12">
                    <label className="form-label text-[11px] fw-bold mb-1">Testimonials Pill Badge</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.testimonialsSection?.badgeText || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          testimonialsSection: { ...sections.testimonialsSection!, badgeText: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-[11px] fw-bold mb-1">Reviews Title</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.testimonialsSection?.title || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          testimonialsSection: { ...sections.testimonialsSection!, title: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-[11px] fw-bold mb-1">Reviews Highlight</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.testimonialsSection?.titleHighlight || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          testimonialsSection: { ...sections.testimonialsSection!, titleHighlight: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label text-[11px] fw-bold mb-1">Reviews Subtitle</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.testimonialsSection?.subtitle || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          testimonialsSection: { ...sections.testimonialsSection!, subtitle: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-12 border-top pt-2 mt-2">
                    <AdminIconPicker
                      label="Travel Desk Eyebrow Icon"
                      value={sections.blogSection?.eyebrowIcon || "Newspaper"}
                      onChange={(val) =>
                        setSections({
                          ...sections,
                          blogSection: { ...sections.blogSection!, eyebrowIcon: val },
                        })
                      }
                    />
                  </div>
                  <div className="col-4">
                    <label className="form-label text-[11px] fw-bold mb-1">Blog Eyebrow</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.blogSection?.eyebrow || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          blogSection: { ...sections.blogSection!, eyebrow: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-4">
                    <label className="form-label text-[11px] fw-bold mb-1">Blog Title</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.blogSection?.title || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          blogSection: { ...sections.blogSection!, title: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-4">
                    <label className="form-label text-[11px] fw-bold mb-1">Blog Highlight</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.blogSection?.titleHighlight || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          blogSection: { ...sections.blogSection!, titleHighlight: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-[11px] fw-bold mb-1">Card Button</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.blogSection?.cardButtonText || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          blogSection: { ...sections.blogSection!, cardButtonText: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-[11px] fw-bold mb-1">View All Guides Button</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.blogSection?.viewAllButtonText || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          blogSection: { ...sections.blogSection!, viewAllButtonText: e.target.value },
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
            )}

            {/* FAQ & SEO Guide Buttons + /locations Strip */}
            {sectionPanel === "faqs" && (
            <div className="col-12">
              <div className="admin-data-card overflow-hidden">
                <div className="bg-slate-50/80 border-b border-slate-200/80 px-4 py-3">
                  <h6 className="mb-0 fw-bold text-[#090e1a]">Sections 9 &amp; 10: FAQ, SEO Guide &amp; Locations Bar</h6>
                </div>
                <div className="p-4 row g-3">
                  <div className="col-12">
                    <AdminIconPicker
                      label="FAQ Eyebrow Icon"
                      value={sections.faqSection?.eyebrowIcon || "HelpCircle"}
                      onChange={(val) =>
                        setSections({
                          ...sections,
                          faqSection: { ...sections.faqSection!, eyebrowIcon: val },
                        })
                      }
                    />
                  </div>
                  <div className="col-4">
                    <label className="form-label text-[11px] fw-bold mb-1">FAQ Eyebrow</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.faqSection?.eyebrow || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          faqSection: { ...sections.faqSection!, eyebrow: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-4">
                    <label className="form-label text-[11px] fw-bold mb-1">FAQ Title</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.faqSection?.title || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          faqSection: { ...sections.faqSection!, title: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-4">
                    <label className="form-label text-[11px] fw-bold mb-1">FAQ Highlight</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.faqSection?.titleHighlight || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          faqSection: { ...sections.faqSection!, titleHighlight: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label text-[11px] fw-bold mb-1">FAQ Subtitle</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.faqSection?.subtitle || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          faqSection: { ...sections.faqSection!, subtitle: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-[11px] fw-bold mb-1">FAQ CTA Button Text</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.faqSection?.ctaText || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          faqSection: { ...sections.faqSection!, ctaText: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-[11px] fw-bold mb-1">FAQ CTA Route</label>
                    <input
                      type="text"
                      className="form-control form-control-sm font-monospace"
                      value={sections.faqSection?.ctaHref || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          faqSection: { ...sections.faqSection!, ctaHref: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6 border-top pt-2">
                    <label className="form-label text-[11px] fw-bold mb-1">SEO Expand Button</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.seoSection?.expandButtonText || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          seoSection: { ...sections.seoSection!, expandButtonText: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-6 border-top pt-2">
                    <label className="form-label text-[11px] fw-bold mb-1">SEO Collapse Button</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={sections.seoSection?.collapseButtonText || ""}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          seoSection: { ...sections.seoSection!, collapseButtonText: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="col-12 border-top pt-2">
                    <div className="p-2.5 rounded-3 bg-amber-50/60 border border-amber-200/80 d-flex flex-wrap align-items-center justify-content-between gap-2">
                      <span className="text-[11px] text-slate-700 font-medium">
                        /locations action strip, hub cards &amp; assistance FAQs are now managed together in Rental Hubs.
                      </span>
                      <Link href="/admin/locations" className="text-[11px] font-bold text-[#9a7514] hover:underline">
                        Open /admin/locations &rarr;
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Trust Bar Highlights (FULL CRUD) */}
      {activeTab === "trust" && (
        <div>
          <div className="card border pastel-card pastel-card-amber mb-4">
            <div className="card-header bg-transparent border-bottom d-flex align-items-center justify-content-between p-3.5">
              <div>
                <h6 className="mb-0 fw-bold text-dark">Trust Bar Highlights CRUD</h6>
                <p className="text-muted text-xs mb-0">
                  Manage the luxury trust features displayed across the entire homepage trustbar.
                </p>
              </div>
              <div className="d-flex align-items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetTrustToDefaults}
                  className="btn btn-sm btn-outline-secondary rounded-pill px-3 text-xs"
                >
                  Reset Defaults
                </button>
                <button
                  type="button"
                  onClick={handleAddTrustHighlight}
                  className="btn btn-sm btn-primary rounded-pill px-3 text-xs d-flex align-items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Highlight Item</span>
                </button>
              </div>
            </div>
            <div className="card-body p-4">
              <div className="row g-3">
                {trustHighlights.map((item: any, idx: number) => (
                  <div key={idx} className="col-12 col-md-6">
                    <div className="card border rounded-4 shadow-xs h-100 bg-white">
                      <div className="card-header bg-light bg-opacity-50 border-bottom p-3 d-flex align-items-center justify-content-between">
                        <div className="d-flex align-items-center gap-2">
                          <span className="badge bg-warning bg-opacity-25 text-warning-emphasis rounded-circle p-1.5 fw-bold text-xs d-inline-flex align-items-center justify-content-center" style={{ width: "26px", height: "26px" }}>
                            {idx + 1}
                          </span>
                          <span className="fw-bold text-dark text-xs">
                            {item.title || "Untitled Highlight"}
                          </span>
                        </div>
                        <div className="d-flex align-items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveTrustHighlight(idx, "up")}
                            className="btn btn-sm btn-light p-1 text-secondary rounded"
                            title="Move Up"
                          >
                            <MoveUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === trustHighlights.length - 1}
                            onClick={() => handleMoveTrustHighlight(idx, "down")}
                            className="btn btn-sm btn-light p-1 text-secondary rounded"
                            title="Move Down"
                          >
                            <MoveDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTrustHighlight(idx)}
                            className="btn btn-sm btn-outline-danger p-1 rounded ms-1"
                            title="Remove Highlight"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="card-body p-3">
                        <div className="row g-2.5">
                          <div className="col-12">
                            <AdminIconPicker
                              label="Icon (Class / Name / Inline SVG / Upload)"
                              value={item.iconName || item.icon || "ShieldCheck"}
                              onChange={(val) => handleUpdateTrustHighlight(idx, "iconName", val)}
                            />
                          </div>
                          <div className="col-12">
                            <label className="form-label fw-bold text-dark text-[11px] mb-1">
                              Highlight Headline
                            </label>
                            <input
                              type="text"
                              className="form-control form-control-sm rounded-3"
                              value={item.title || ""}
                              onChange={(e) => handleUpdateTrustHighlight(idx, "title", e.target.value)}
                              placeholder="e.g. Unlimited Kilometers"
                            />
                          </div>
                          <div className="col-12">
                            <label className="form-label fw-bold text-dark text-[11px] mb-1">
                              Short Explanation
                            </label>
                            <textarea
                              rows={2}
                              className="form-control form-control-sm rounded-3"
                              value={item.desc || ""}
                              onChange={(e) => handleUpdateTrustHighlight(idx, "desc", e.target.value)}
                              placeholder="e.g. No per-km limits or hidden penalties"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: City Hubs Spotlight (Full CRUD) */}
      {activeTab === "hubs" && (
        <div className="card border pastel-card pastel-card-blue">
          <div className="card-header bg-transparent border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2 p-3.5">
            <div>
              <h6 className="mb-0 fw-bold text-dark">
                City Hubs Spotlight CRUD ({hubs.length})
              </h6>
              <p className="text-muted text-xs mb-0">
                Add, edit, reorder, or remove City Hub cards displayed in the Choose Your Location section.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setHubs([
                  ...hubs,
                  {
                    id: `hub-${Date.now()}`,
                    city: "New City Hub",
                    tag: "Express Hub",
                    badgeIcon: "MapPin",
                    fleetCount: "25+ Cars Available",
                    desc: "Describe airport pickup desks and doorstep delivery availability.",
                    img: "/assets/img/locations/delhi.jpg",
                    href: "/cars",
                    whatsappEnabled: true,
                    whatsappLabel: "WhatsApp",
                    whatsappNumber: "+919045301702",
                    whatsappMessage: "Hi PrimeRides, I want to book a car in New City Hub.",
                  },
                ])
              }
              className="btn btn-sm btn-primary rounded-pill px-3 text-xs d-flex align-items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add City Hub</span>
            </button>
          </div>
          <div className="card-body p-4">
            {hubs.length === 0 ? (
              <div className="text-center py-8 text-xs text-muted border border-dashed rounded-4">
                No City Hubs configured. Click Add City Hub to create one.
              </div>
            ) : (
              <div className="row g-4">
                {hubs.map((hub: HomepageHubItem, idx: number) => (
                  <div key={hub.id || idx} className="col-12 col-lg-6">
                    <div className="card border rounded-4 shadow-xs h-100 bg-white">
                      <div className="card-header bg-light border-bottom p-3 d-flex align-items-center justify-content-between gap-2">
                        <div className="d-flex align-items-center gap-2">
                          <span className="badge bg-primary-subtle text-primary rounded-pill px-2 py-0.5 text-[11px] fw-bold">
                            #{idx + 1}
                          </span>
                          <span className="fw-bold text-dark text-xs">
                            {hub.city || "Untitled Hub"}
                          </span>
                        </div>
                        <div className="d-flex align-items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => {
                              const next = [...hubs];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              setHubs(next);
                            }}
                            className="btn btn-sm btn-light p-1 text-secondary rounded"
                            title="Move Up"
                          >
                            <MoveUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === hubs.length - 1}
                            onClick={() => {
                              const next = [...hubs];
                              [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                              setHubs(next);
                            }}
                            className="btn btn-sm btn-light p-1 text-secondary rounded"
                            title="Move Down"
                          >
                            <MoveDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setHubs(hubs.filter((_, i) => i !== idx))}
                            className="btn btn-sm btn-outline-danger p-1 rounded ms-1"
                            title="Delete Hub"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="card-body p-3.5 space-y-2.5">
                        <div className="row g-2">
                          <div className="col-6">
                            <label className="form-label fw-bold text-dark text-[11px] mb-1">
                              City Title
                            </label>
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              value={hub.city || ""}
                              onChange={(e) => {
                                const next = [...hubs];
                                next[idx] = { ...next[idx], city: e.target.value };
                                setHubs(next);
                              }}
                            />
                          </div>
                          <div className="col-6">
                            <label className="form-label fw-bold text-dark text-[11px] mb-1">
                              Badge Tag
                            </label>
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              value={hub.tag || ""}
                              onChange={(e) => {
                                const next = [...hubs];
                                next[idx] = { ...next[idx], tag: e.target.value };
                                setHubs(next);
                              }}
                            />
                          </div>
                          <div className="col-6">
                            <label className="form-label fw-bold text-dark text-[11px] mb-1">
                              Fleet Count Pill
                            </label>
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              value={hub.fleetCount || ""}
                              onChange={(e) => {
                                const next = [...hubs];
                                next[idx] = { ...next[idx], fleetCount: e.target.value };
                                setHubs(next);
                              }}
                            />
                          </div>
                          <div className="col-6">
                            <label className="form-label fw-bold text-dark text-[11px] mb-1">
                              CTA Target URL
                            </label>
                            <input
                              type="text"
                              className="form-control form-control-sm font-monospace"
                              value={hub.href || ""}
                              onChange={(e) => {
                                const next = [...hubs];
                                next[idx] = { ...next[idx], href: e.target.value };
                                setHubs(next);
                              }}
                              placeholder="/cars?location=Delhi%20NCR"
                            />
                          </div>
                        </div>

                        <AdminIconPicker
                          label="Hub Badge Icon"
                          value={hub.badgeIcon || "PlaneLanding"}
                          onChange={(val) => {
                            const next = [...hubs];
                            next[idx] = { ...next[idx], badgeIcon: val };
                            setHubs(next);
                          }}
                        />

                        <div>
                          <label className="form-label fw-bold text-dark text-[11px] mb-1">
                            Landmark Photo URL
                          </label>
                          <div className="input-group input-group-sm">
                            <input
                              type="text"
                              className="form-control font-monospace"
                              value={hub.img || ""}
                              onChange={(e) => {
                                const next = [...hubs];
                                next[idx] = { ...next[idx], img: e.target.value };
                                setHubs(next);
                              }}
                              placeholder="/assets/img/locations/delhi.jpg"
                            />
                            <button
                              type="button"
                              className="btn btn-outline-primary"
                              onClick={() => setMediaTarget(idx)}
                            >
                              Library
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="form-label fw-bold text-dark text-[11px] mb-1">
                            Coverage &amp; Logistics Description
                          </label>
                          <textarea
                            rows={2}
                            className="form-control form-control-sm"
                            value={hub.desc || ""}
                            onChange={(e) => {
                              const next = [...hubs];
                              next[idx] = { ...next[idx], desc: e.target.value };
                              setHubs(next);
                            }}
                          />
                        </div>

                        {/* Per-Hub WhatsApp Button Configuration */}
                        <div className="pt-2.5 mt-2 border-top space-y-2 bg-emerald-50/40 p-2.5 rounded-3 border border-emerald-200/70">
                          <div className="d-flex align-items-center justify-content-between">
                            <span className="fw-bold text-dark text-[11px] d-flex align-items-center gap-1.5">
                              <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Hub WhatsApp Button (Next to Explore Cars)</span>
                            </span>
                            <div className="form-check form-switch mb-0">
                              <input
                                type="checkbox"
                                className="form-check-input"
                                checked={hub.whatsappEnabled !== false}
                                onChange={(e) => {
                                  const next = [...hubs];
                                  next[idx] = { ...next[idx], whatsappEnabled: e.target.checked };
                                  setHubs(next);
                                }}
                              />
                            </div>
                          </div>
                          <div className="row g-2">
                            <div className="col-5">
                              <label className="form-label text-[10px] text-muted mb-0.5">Button Label</label>
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                value={hub.whatsappLabel ?? "WhatsApp"}
                                onChange={(e) => {
                                  const next = [...hubs];
                                  next[idx] = { ...next[idx], whatsappLabel: e.target.value };
                                  setHubs(next);
                                }}
                                placeholder="WhatsApp"
                              />
                            </div>
                            <div className="col-7">
                              <label className="form-label text-[10px] text-muted mb-0.5">WhatsApp Number</label>
                              <input
                                type="text"
                                className="form-control form-control-sm font-monospace"
                                value={hub.whatsappNumber ?? ""}
                                onChange={(e) => {
                                  const next = [...hubs];
                                  next[idx] = { ...next[idx], whatsappNumber: e.target.value };
                                  setHubs(next);
                                }}
                                placeholder="+919045301702"
                              />
                            </div>
                            <div className="col-12">
                              <label className="form-label text-[10px] text-muted mb-0.5">Prefilled WhatsApp Message</label>
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                value={hub.whatsappMessage ?? ""}
                                onChange={(e) => {
                                  const next = [...hubs];
                                  next[idx] = { ...next[idx], whatsappMessage: e.target.value };
                                  setHubs(next);
                                }}
                                placeholder="Hi PrimeRides, I want to book a car from this hub."
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Wedding & Luxury Cars With Chauffeur */}
      {activeTab === "wedding" && (() => {
        const w = sections.weddingSection || DEFAULT_HOMEPAGE_CONFIG.sections!.weddingSection!;
        const updateW = (updates: Partial<typeof w>) =>
          setSections((prev) => ({
            ...prev,
            weddingSection: {
              ...(prev.weddingSection || DEFAULT_HOMEPAGE_CONFIG.sections!.weddingSection!),
              ...updates,
            },
          }));

        return (
          <div className="card border pastel-card pastel-card-peach">
            <div className="card-header bg-transparent border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2 p-3.5">
              <div>
                <h6 className="mb-0 fw-bold text-dark d-flex align-items-center gap-2">
                  <Crown className="w-4 h-4 text-[#c59b27]" />
                  <span>Wedding &amp; Luxury Cars With Chauffeur (Homepage Showcase)</span>
                </h6>
                <p className="text-muted text-xs mb-0">
                  Compact luxury section highlighting decorated bridal convoys, VIP SUVs, and uniformed chauffeurs.
                </p>
              </div>
              <div className="form-check form-switch mb-0">
                <input
                  id="weddingSectionEnabled"
                  type="checkbox"
                  className="form-check-input"
                  checked={w.enabled !== false}
                  onChange={(e) => updateW({ enabled: e.target.checked })}
                />
                <label htmlFor="weddingSectionEnabled" className="form-check-label text-xs fw-bold text-dark">
                  Show Section on Homepage
                </label>
              </div>
            </div>

            <div className="card-body p-4 space-y-4">
              <div className="row g-3">
                <div className="col-12 col-md-4">
                  <AdminIconPicker
                    label="Eyebrow Badge Icon"
                    value={w.eyebrowIcon || "Crown"}
                    onChange={(val) => updateW({ eyebrowIcon: val })}
                  />
                </div>
                <div className="col-12 col-md-4">
                  <label className="form-label fw-bold text-dark text-xs mb-1">Eyebrow Label</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={w.eyebrow || ""}
                    onChange={(e) => updateW({ eyebrow: e.target.value })}
                    placeholder="WEDDING & VIP CHAUFFEUR"
                  />
                </div>
                <div className="col-12 col-md-4">
                  <label className="form-label fw-bold text-dark text-xs mb-1">Photo Floating Badge Text</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={w.imageBadge || ""}
                    onChange={(e) => updateW({ imageBadge: e.target.value })}
                    placeholder="VIP Event Concierge • Bridal Decor Ready"
                  />
                </div>
              </div>

              <div>
                <AdminImageUpload
                  label="Showcase Vehicle / Convoy Photo"
                  value={w.bgImage || "/assets/img/cars/11.jpg"}
                  onChange={(url) => updateW({ bgImage: url })}
                  folder="cms"
                  helperText="Upload directly or choose from Media Library (recommended landscape luxury car photo)."
                />
              </div>

              <div className="row g-3">
                <div className="col-12 col-md-6">
                  <label className="form-label fw-bold text-dark text-xs mb-1">Headline</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={w.title || ""}
                    onChange={(e) => updateW({ title: e.target.value })}
                    placeholder="Wedding & Luxury Cars"
                  />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label fw-bold text-dark text-xs mb-1">Gold Highlighted Phrase</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={w.titleHighlight || ""}
                    onChange={(e) => updateW({ titleHighlight: e.target.value })}
                    placeholder="With Chauffeur"
                  />
                </div>
                <div className="col-12">
                  <label className="form-label fw-bold text-dark text-xs mb-1">Subtitle / Description</label>
                  <textarea
                    rows={2}
                    className="form-control form-control-sm"
                    value={w.subtitle || ""}
                    onChange={(e) => updateW({ subtitle: e.target.value })}
                  />
                </div>
              </div>

              <div className="row g-3 pt-2 border-top">
                <div className="col-12 col-md-3">
                  <label className="form-label fw-bold text-dark text-xs mb-1">Primary Button Text</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={w.primaryCtaText || ""}
                    onChange={(e) => updateW({ primaryCtaText: e.target.value })}
                  />
                </div>
                <div className="col-12 col-md-3">
                  <label className="form-label fw-bold text-dark text-xs mb-1">Primary Button Link</label>
                  <input
                    type="text"
                    className="form-control form-control-sm font-monospace"
                    value={w.primaryCtaHref || ""}
                    onChange={(e) => updateW({ primaryCtaHref: e.target.value })}
                  />
                </div>
                <div className="col-12 col-md-3">
                  <label className="form-label fw-bold text-dark text-xs mb-1">WhatsApp Button Text</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={w.secondaryCtaText || ""}
                    onChange={(e) => updateW({ secondaryCtaText: e.target.value })}
                  />
                </div>
                <div className="col-12 col-md-3">
                  <label className="form-label fw-bold text-dark text-xs mb-1">WhatsApp Number</label>
                  <input
                    type="text"
                    className="form-control form-control-sm font-monospace"
                    value={w.whatsappNumber || ""}
                    onChange={(e) => updateW({ whatsappNumber: e.target.value })}
                  />
                </div>
                <div className="col-12">
                  <label className="form-label fw-bold text-dark text-xs mb-1">Prefilled WhatsApp Message</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={w.whatsappMessage || ""}
                    onChange={(e) => updateW({ whatsappMessage: e.target.value })}
                  />
                </div>
              </div>

              {/* Wedding Highlights CRUD */}
              <div className="pt-3 border-top space-y-3">
                <div className="d-flex align-items-center justify-content-between">
                  <div>
                    <div className="fw-bold text-dark text-xs">
                      Chauffeur &amp; Event Highlights ({(w.highlights || []).length})
                    </div>
                    <div className="text-muted text-[11px]">
                      Shown as crisp icon feature pills inside the Wedding &amp; Luxury Chauffeur card.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateW({
                        highlights: [
                          ...(w.highlights || []),
                          { icon: "Crown", title: "New Chauffeur Feature", desc: "Describe VIP service benefit" },
                        ],
                      })
                    }
                    className="btn btn-sm btn-outline-primary rounded-pill px-3 text-xs d-flex align-items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Feature Pill</span>
                  </button>
                </div>

                <div className="row g-3">
                  {(w.highlights || []).map((hl, idx) => (
                    <div key={idx} className="col-12 col-md-4">
                      <div className="p-3 bg-white border rounded-3 space-y-2 h-100">
                        <div className="d-flex align-items-center justify-content-between">
                          <span className="badge bg-amber-100 text-amber-800 text-[10px]">Pill #{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateW({
                                highlights: (w.highlights || []).filter((_, i) => i !== idx),
                              })
                            }
                            className="btn btn-sm btn-outline-danger p-1 rounded"
                            title="Delete Feature"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                        <AdminIconPicker
                          label="Icon"
                          value={hl.icon || "Crown"}
                          onChange={(val) => {
                            const next = [...(w.highlights || [])];
                            next[idx] = { ...next[idx], icon: val };
                            updateW({ highlights: next });
                          }}
                        />
                        <input
                          type="text"
                          className="form-control form-control-sm fw-bold"
                          value={hl.title || ""}
                          onChange={(e) => {
                            const next = [...(w.highlights || [])];
                            next[idx] = { ...next[idx], title: e.target.value };
                            updateW({ highlights: next });
                          }}
                          placeholder="Feature Title"
                        />
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          value={hl.desc || ""}
                          onChange={(e) => {
                            const next = [...(w.highlights || [])];
                            next[idx] = { ...next[idx], desc: e.target.value };
                            updateW({ highlights: next });
                          }}
                          placeholder="Short Subtitle"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Tab 3b: SEO Guide Rich CKEditor */}
      {activeTab === "seoGuide" && (
        <div className="row g-4">
          <div className="col-12">
            <div className="card border pastel-card pastel-card-sky">
              <div className="card-header bg-transparent border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2 p-3.5">
                <div>
                  <h6 className="mb-0 fw-bold text-dark">Homepage SEO Guide Prose (Rich Editor) &amp; Keywords</h6>
                  <p className="text-muted text-xs mb-0">
                    Edit headings, rich formatted body prose, tables, lists, links, and search keyword chips with complete control.
                  </p>
                </div>
                {!seoGuide.richHtml && (
                  <button
                    type="button"
                    onClick={() => {
                      const generated = [
                        `<h3>${seoGuide.introHeading || "Premium Self-Drive Car Rentals"}</h3>`,
                        `<p>${seoGuide.introBody || ""}</p>`,
                        `<h3>${seoGuide.airportHeading || "Airport & Doorstep Handover"}</h3>`,
                        `<p>${seoGuide.airportBody || ""}</p>`,
                        seoGuide.benefits?.length
                          ? `<h3>${seoGuide.benefitsHeading || "Why Book with PrimeRides?"}</h3><ul>${seoGuide.benefits
                              .map((b) => `<li><strong>${b.title}:</strong> ${b.desc}</li>`)
                              .join("")}</ul>`
                          : "",
                        seoGuide.roadTripRoutes?.length
                          ? `<h3>${seoGuide.routesHeading || "Popular Road Trip Routes"}</h3><ul>${seoGuide.roadTripRoutes
                              .map(
                                (r) =>
                                  `<li><strong>${r.title}:</strong> ${r.route} (Recommended: ${r.recommendedCars})</li>`
                              )
                              .join("")}</ul>`
                          : "",
                      ]
                        .filter(Boolean)
                        .join("\n");
                      setSeoGuide({ ...seoGuide, richHtml: generated });
                    }}
                    className="btn btn-sm btn-outline-primary rounded-pill text-xs fw-bold"
                  >
                    Import Current Structured Content into Editor
                  </button>
                )}
              </div>
              <div className="card-body p-4 space-y-4">
                <div className="row g-3">
                  <div className="col-12 col-md-7">
                    <label className="form-label fw-bold text-dark text-xs mb-1">Guide Section Heading</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={seoGuide.heading}
                      onChange={(e) => setSeoGuide({ ...seoGuide, heading: e.target.value })}
                    />
                  </div>
                  <div className="col-12 col-md-5">
                    <label className="form-label fw-bold text-dark text-xs mb-1">Guide Subheading</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={seoGuide.subtitle}
                      onChange={(e) => setSeoGuide({ ...seoGuide, subtitle: e.target.value })}
                    />
                  </div>
                </div>

                <RichHtmlEditor
                  label="Complete SEO Guide Content (WYSIWYG Visual Editor + Source HTML)"
                  value={seoGuide.richHtml || ""}
                  onChange={(html) => setSeoGuide({ ...seoGuide, richHtml: html })}
                  helperText="Supports Headings (H2/H3/H4), Bold/Italic/Underline, Bullet/Numbered Lists, Links, Tables, Alignment, and direct HTML source mode."
                  minHeight={360}
                />

                <div className="space-y-3 pt-2 border-top">
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                    <div>
                      <label className="form-label fw-bold text-dark text-xs mb-0">
                        Popular Search Keywords &amp; Target URLs ({(seoGuide.popularSearches || []).length})
                      </label>
                      <div className="text-[11px] text-muted">
                        Add keyword text and its clickable link URL. Remove all keywords to hide this heading completely on website.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSeoGuide({
                          ...seoGuide,
                          popularSearches: [
                            ...(seoGuide.popularSearches || []),
                            { label: "Luxury Car Rental Delhi", url: "/cars" },
                          ],
                        })
                      }
                      className="btn btn-sm btn-outline-primary rounded-pill px-3 text-xs d-flex align-items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Keyword Link</span>
                    </button>
                  </div>

                  {(seoGuide.popularSearches || []).length === 0 ? (
                    <div className="p-3 rounded-3 border border-dashed text-center text-xs text-muted bg-slate-50">
                      No keywords added — &quot;Popular Searches &amp; Keywords&quot; heading is hidden on website.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {(seoGuide.popularSearches || []).map((item: any, kIdx: number) => {
                        const kwObj =
                          typeof item === "string"
                            ? { label: item, url: "/cars" }
                            : { label: item?.label || "", url: item?.url || "/cars" };
                        return (
                          <div key={kIdx} className="row g-2 align-items-center">
                            <div className="col-12 col-md-5">
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder="Keyword label (e.g. Self Drive Delhi)"
                                value={kwObj.label}
                                onChange={(e) => {
                                  const next = [...(seoGuide.popularSearches || [])].map((x: any) =>
                                    typeof x === "string" ? { label: x, url: "/cars" } : { label: x?.label || "", url: x?.url || "/cars" }
                                  );
                                  next[kIdx] = { ...kwObj, label: e.target.value };
                                  setSeoGuide({ ...seoGuide, popularSearches: next });
                                }}
                              />
                            </div>
                            <div className="col-10 col-md-6">
                              <input
                                type="text"
                                className="form-control form-control-sm font-monospace"
                                placeholder="Target URL (e.g. /cars?location=delhi-ncr or https://...)"
                                value={kwObj.url}
                                onChange={(e) => {
                                  const next = [...(seoGuide.popularSearches || [])].map((x: any) =>
                                    typeof x === "string" ? { label: x, url: "/cars" } : { label: x?.label || "", url: x?.url || "/cars" }
                                  );
                                  next[kIdx] = { ...kwObj, url: e.target.value };
                                  setSeoGuide({ ...seoGuide, popularSearches: next });
                                }}
                              />
                            </div>
                            <div className="col-2 col-md-1 text-end">
                              <button
                                type="button"
                                onClick={() => {
                                  const next = (seoGuide.popularSearches || []).filter((_: any, i: number) => i !== kIdx);
                                  setSeoGuide({ ...seoGuide, popularSearches: next });
                                }}
                                className="btn btn-sm btn-outline-danger p-1.5 rounded"
                                title="Remove Keyword"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div>
                  <label className="form-label fw-bold text-dark text-xs mb-1">
                    Keywords Block Heading Label
                  </label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={sections.seoSection?.keywordsLabel ?? "Popular Searches:"}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        seoSection: {
                          ...(sections.seoSection || DEFAULT_HOMEPAGE_CONFIG.sections!.seoSection!),
                          keywordsLabel: e.target.value,
                        },
                      })
                    }
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      <MediaPickerModal
        isOpen={mediaTarget !== null}
        onClose={() => setMediaTarget(null)}
        defaultFolder={mediaTarget === "hero" ? "hero" : "cms"}
        currentUrl={
          mediaTarget === "hero"
            ? heroData.posterImage || heroData.bgImage
            : mediaTarget === "wedding"
            ? sections.weddingSection?.bgImage
            : typeof mediaTarget === "number"
            ? hubs[mediaTarget]?.img
            : undefined
        }
        onSelect={(url) => {
          if (mediaTarget === "hero") {
            setHeroData((prev) => ({ ...prev, bgImage: url, posterImage: url }));
          } else if (mediaTarget === "wedding") {
            setSections((prev) => ({
              ...prev,
              weddingSection: {
                ...(prev.weddingSection || DEFAULT_HOMEPAGE_CONFIG.sections!.weddingSection!),
                bgImage: url,
              },
            }));
          } else if (typeof mediaTarget === "number") {
            const next = [...hubs];
            next[mediaTarget] = { ...next[mediaTarget], img: url };
            setHubs(next);
          }
          setMediaTarget(null);
        }}
      />
    </PageContainer>
  );
}
