"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Users,
  ExternalLink,
  Save,
  CheckCircle2,
  Video,
  Globe,
  Sparkles,
  Star,
  ArrowRight,
} from "lucide-react";
import {
  AdminCard,
  AdminButton,
  AdminImageUpload,
  PageContainer,
  PageHeader,
} from "@/components/admin/ui";
import { AboutConfig, DEFAULT_ABOUT_CONFIG } from "@/types/siteSettings";

export default function AdminCmsAboutPage() {
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [aboutData, setAboutData] = useState<AboutConfig>(DEFAULT_ABOUT_CONFIG);

  useEffect(() => {
    fetch("/api/v1/admin/cms/about")
      .then((res) => res.json())
      .then((json) => {
        if (json.data) {
          setAboutData({
            ...DEFAULT_ABOUT_CONFIG,
            ...json.data,
            videoBanner: {
              ...DEFAULT_ABOUT_CONFIG.videoBanner!,
              ...(json.data.videoBanner || {}),
            },
          });
        }
      })
      .catch((err) => console.error("Failed to load about config:", err))
      .finally(() => setIsLoading(false));
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    setIsSaved(false);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/admin/cms/about", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(aboutData),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save about configuration");

      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to save about page content");
    } finally {
      setIsSaving(false);
    }
  };

  const vb = aboutData.videoBanner || DEFAULT_ABOUT_CONFIG.videoBanner!;
  const updateVideoBanner = (updates: Partial<typeof vb>) =>
    setAboutData((prev) => ({
      ...prev,
      videoBanner: {
        ...DEFAULT_ABOUT_CONFIG.videoBanner!,
        ...(prev.videoBanner || {}),
        ...updates,
      },
    }));

  return (
    <PageContainer>
      <PageHeader
        eyebrow="CMS & Content"
        title="About Page Management (/about)"
        description="Manage the About page Video Banner & CTA. Shared sections (Why Drivers Prefer PrimeRides, Testimonials & SEO) stay single-source in their respective tabs."
        icon={<Users className="w-5 h-5 text-[#c59b27]" />}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/about"
              target="_blank"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg border border-[#e8edf2] text-slate-700 bg-white hover:bg-slate-50 hover:text-[#c59b27] transition-all shadow-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Preview Live About Page</span>
            </Link>
            <AdminButton
              onClick={handleSave}
              disabled={isSaving || isLoading}
              className="inline-flex items-center gap-2 bg-[#c59b27] hover:bg-[#b0871e] text-white px-4 py-2 text-xs font-bold rounded-lg shadow-sm disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? "Saving..." : "Save Video Banner"}</span>
            </AdminButton>
          </div>
        }
      />

      {errorMsg && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          <strong>Save Error:</strong> {errorMsg}
        </div>
      )}

      {isSaved && (
        <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-3 text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span><strong>Saved!</strong> Your About page Video Banner updates are live.</span>
        </div>
      )}

      <div className="space-y-6">
        {/* Shared Sections Directory on /about (No Duplicate Forms) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            href="/admin/cms/seo"
            className="p-4 rounded-2xl bg-white border border-[#e8edf2] hover:border-[#c59b27] transition-all shadow-xs text-decoration-none block"
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9a7514]">
                <Globe className="w-3.5 h-3.5" /> Section 1 &amp; Bottom SEO
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className="text-sm font-bold text-[#1c274c]">Header, Breadcrumb &amp; SEO</div>
            <p className="text-xs text-slate-500 mt-1 mb-0">
              Manage /about breadcrumb, meta tags, scripts &amp; bottom rich HTML under Page SEO.
            </p>
          </Link>

          <Link
            href="/admin/cms/homepage?tab=sections"
            className="p-4 rounded-2xl bg-white border border-[#e8edf2] hover:border-[#c59b27] transition-all shadow-xs text-decoration-none block"
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9a7514]">
                <Sparkles className="w-3.5 h-3.5" /> Section 2
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className="text-sm font-bold text-[#1c274c]">Why Drivers Prefer &amp; 4 Steps</div>
            <p className="text-xs text-slate-500 mt-1 mb-0">
              Managed once in Homepage CMS &rarr; All Sections &rarr; Section 5 (reflects on both / and /about).
            </p>
          </Link>

          <Link
            href="/admin/testimonials"
            className="p-4 rounded-2xl bg-white border border-[#e8edf2] hover:border-[#c59b27] transition-all shadow-xs text-decoration-none block"
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9a7514]">
                <Star className="w-3.5 h-3.5" /> Section 4
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className="text-sm font-bold text-[#1c274c]">Google Reviews Carousel</div>
            <p className="text-xs text-slate-500 mt-1 mb-0">
              Add, edit, or reorder verified customer testimonials under Customer Reviews.
            </p>
          </Link>
        </div>

        {/* Dedicated /about Section: Full-Width Journey Video Banner */}
        <AdminCard className="p-6 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-5">
          <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
            <Video className="w-4 h-4 text-[#c59b27]" />
            <div>
              <h3 className="font-bold text-sm text-slate-900 mb-0">
                Section 3: Experience The Journey — Full-Width Video Banner (/about)
              </h3>
              <p className="text-xs text-slate-500 mb-0">
                Controls the full-width video highlight banner, heading, CTA button, YouTube modal embed, and backdrop photo on /about.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Banner Eyebrow</label>
              <input
                type="text"
                value={vb.eyebrow}
                onChange={(e) => updateVideoBanner({ eyebrow: e.target.value })}
                placeholder="Experience The Journey"
                className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Banner Headline</label>
              <input
                type="text"
                value={vb.title}
                onChange={(e) => updateVideoBanner({ title: e.target.value })}
                placeholder="Clean Cars. Smooth Highways. Unforgettable Memories."
                className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-bold text-slate-700">Banner Subtitle</label>
              <textarea
                rows={2}
                value={vb.subtitle}
                onChange={(e) => updateVideoBanner({ subtitle: e.target.value })}
                className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">CTA Button Text</label>
              <input
                type="text"
                value={vb.buttonText}
                onChange={(e) => updateVideoBanner({ buttonText: e.target.value })}
                placeholder="Book Your Next Journey"
                className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">CTA Button Link</label>
              <input
                type="text"
                value={vb.buttonHref}
                onChange={(e) => updateVideoBanner({ buttonHref: e.target.value })}
                placeholder="/cars"
                className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg font-monospace"
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-bold text-slate-700">Modal Video Embed URL (YouTube / Vimeo)</label>
              <input
                type="text"
                value={vb.youtubeUrl}
                onChange={(e) => updateVideoBanner({ youtubeUrl: e.target.value })}
                placeholder="https://www.youtube-nocookie.com/embed/L_LUpnjgPso?autoplay=1"
                className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg font-monospace"
              />
            </div>
            <div className="md:col-span-2">
              <AdminImageUpload
                label="Banner Backdrop Photo"
                value={vb.bgImage || "/assets/img/slider/5.jpg"}
                onChange={(url) => updateVideoBanner({ bgImage: url })}
                folder="cms"
                helperText="Recommended wide landscape 1920x700 image for /about video showcase banner."
              />
            </div>
          </div>
        </AdminCard>
      </div>
    </PageContainer>
  );
}
