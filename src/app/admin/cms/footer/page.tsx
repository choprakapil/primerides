"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  FileText,
  ExternalLink,
  Save,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  MoveUp,
  MoveDown,
  Phone,
  Mail,
  Clock,
  MapPin,
  Sparkles,
  Link2,
  Building,
  Shield,
  Layers,
  Tag,
} from "lucide-react";
import {
  PageContainer,
  PageHeader,
  AdminButton,
} from "@/components/admin/ui";
import TrendArrowBadge from "@/components/admin/ui/TrendArrowBadge";
import { DEFAULT_FOOTER_CONFIG, FooterConfig } from "@/types/siteSettings";

const QUICK_LINK_PRESETS = [
  { label: "Home", href: "/" },
  { label: "About Us", href: "/about" },
  { label: "Our Fleet", href: "/cars" },
  { label: "Travel Blogs", href: "/blogs" },
  { label: "FAQs & Policies", href: "/faq" },
  { label: "Contact Us", href: "/contact" },
  { label: "Terms & Agreement", href: "/terms" },
  { label: "Privacy Policy", href: "/privacy" },
];

export default function AdminCmsFooterPage() {
  const [footerConfig, setFooterConfig] = useState<FooterConfig>(DEFAULT_FOOTER_CONFIG);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Active Tab: "content" | "links" | "hubs"
  const [activeTab, setActiveTab] = useState<"content" | "links" | "hubs">("content");

  // New Link & New Hub State
  const [newLinkLabel, setNewLinkLabel] = useState("");
  const [newLinkHref, setNewLinkHref] = useState("");
  const [newCatLabel, setNewCatLabel] = useState("");
  const [newCatHref, setNewCatHref] = useState("");
  const [newPolLabel, setNewPolLabel] = useState("");
  const [newPolHref, setNewPolHref] = useState("");
  const [newHubName, setNewHubName] = useState("");
  const [newHubTag, setNewHubTag] = useState("Express Hub");

  useEffect(() => {
    fetch("/api/v1/admin/cms/footer")
      .then((res) => res.json())
      .then((json) => {
        if (json.data) {
          setFooterConfig({
            ...DEFAULT_FOOTER_CONFIG,
            ...json.data,
            categoryLinks: json.data.categoryLinks?.length ? json.data.categoryLinks : DEFAULT_FOOTER_CONFIG.categoryLinks,
            policyLinks: json.data.policyLinks?.length ? json.data.policyLinks : DEFAULT_FOOTER_CONFIG.policyLinks,
            socialLinks: {
              ...DEFAULT_FOOTER_CONFIG.socialLinks,
              ...(json.data.socialLinks || {}),
            },
          });
        }
      })
      .catch((err) => console.error("Error loading footer config:", err))
      .finally(() => setIsLoading(false));
  }, []);

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    setIsSaved(false);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/v1/admin/cms/footer", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(footerConfig),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to save footer configuration");
      }

      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || "An error occurred while saving footer settings.");
    } finally {
      setIsSaving(false);
    }
  };

  // Quick Links CRUD
  const handleAddLink = (customLabel?: string, customHref?: string) => {
    const label = (customLabel || newLinkLabel).trim();
    const href = (customHref || newLinkHref).trim();
    if (!label || !href) return;

    setFooterConfig((prev) => ({
      ...prev,
      quickLinks: [...prev.quickLinks, { label, href }],
    }));

    if (!customLabel) {
      setNewLinkLabel("");
      setNewLinkHref("");
    }
  };

  const handleDeleteLink = (index: number) => {
    setFooterConfig((prev) => ({
      ...prev,
      quickLinks: prev.quickLinks.filter((_, idx) => idx !== index),
    }));
  };

  const handleMoveLink = (index: number, direction: "up" | "down") => {
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= footerConfig.quickLinks.length) return;

    const list = [...footerConfig.quickLinks];
    const temp = list[index];
    list[index] = list[targetIdx];
    list[targetIdx] = temp;

    setFooterConfig((prev) => ({ ...prev, quickLinks: list }));
  };

  // City Hubs CRUD
  const handleAddHub = () => {
    if (!newHubName.trim()) return;
    setFooterConfig((prev) => ({
      ...prev,
      cityHubs: [...prev.cityHubs, { name: newHubName.trim(), tag: newHubTag.trim() }],
    }));
    setNewHubName("");
  };

  const handleDeleteHub = (index: number) => {
    setFooterConfig((prev) => ({
      ...prev,
      cityHubs: prev.cityHubs.filter((_, idx) => idx !== index),
    }));
  };

  return (
    <PageContainer>
      <PageHeader
        eyebrow="CMS & Brand Identity"
        title="Footer & Legal Navigation"
        description="Configure global website footer branding, quick navigation links, regional airport pickup desks, and legal copyright notices."
        icon={<FileText className="w-5 h-5 text-indigo-600" />}
        actions={
          <div className="d-flex align-items-center gap-2">
            <Link
              href="/"
              target="_blank"
              className="btn btn-sm btn-outline-secondary rounded-pill d-inline-flex align-items-center gap-1.5 px-3 shadow-xs"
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
              {isSaving ? "Publishing Footer..." : "Save Footer Changes"}
            </AdminButton>
          </div>
        }
      />

      {isSaved && (
        <div className="alert alert-success d-flex align-items-center gap-3 rounded-4 shadow-sm border-0 mb-4 p-3.5 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-success shrink-0" />
          <div>
            <strong className="d-block fw-bold text-dark text-sm">Footer Settings Published!</strong>
            <span className="text-muted text-xs">
              Your footer content, quick links, and airport hub addresses are now synchronized across the entire website.
            </span>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="alert alert-danger d-flex align-items-center gap-3 rounded-4 shadow-sm border-0 mb-4 p-3.5">
          <AlertCircle className="w-5 h-5 text-danger shrink-0" />
          <div>
            <strong className="d-block fw-bold text-danger text-sm">Save Failed</strong>
            <span className="text-muted text-xs">{errorMsg}</span>
          </div>
        </div>
      )}

      {/* 4 Luxury Pastel KPI Summary Cards */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card h-100 border pastel-card pastel-card-peach">
            <div className="card-body p-3.5">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <div className="avatar avatar-md rounded-circle bg-amber-100 text-amber-800 d-flex align-items-center justify-content-center">
                  <Link2 className="w-5 h-5" />
                </div>
                <TrendArrowBadge value="Published" period="Footer" pastelTheme="peach" />
              </div>
              <div className="text-muted text-xs font-semibold text-uppercase tracking-wider">
                Quick Navigation Links
              </div>
              <div className="h3 mb-0 fw-bold text-dark mt-0.5">{footerConfig.quickLinks.length}</div>
              <div className="text-[11px] text-muted mt-1">
                Direct footer navigation targets
              </div>
            </div>
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card h-100 border pastel-card pastel-card-mint">
            <div className="card-body p-3.5">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <div className="avatar avatar-md rounded-circle bg-emerald-100 text-emerald-700 d-flex align-items-center justify-content-center">
                  <MapPin className="w-5 h-5" />
                </div>
                <TrendArrowBadge value="NCR & UP" period="Operational" pastelTheme="mint" />
              </div>
              <div className="text-muted text-xs font-semibold text-uppercase tracking-wider">
                Operating Hub Desks
              </div>
              <div className="h3 mb-0 fw-bold text-dark mt-0.5">{footerConfig.cityHubs.length}</div>
              <div className="text-[11px] text-muted mt-1">
                Prominently featured handover hubs
              </div>
            </div>
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card h-100 border pastel-card pastel-card-sky">
            <div className="card-body p-3.5">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <div className="avatar avatar-md rounded-circle bg-blue-100 text-blue-700 d-flex align-items-center justify-content-center">
                  <Phone className="w-5 h-5" />
                </div>
                <TrendArrowBadge value="24/7 Shield" period="Live" pastelTheme="sky" />
              </div>
              <div className="text-muted text-xs font-semibold text-uppercase tracking-wider">
                Customer Support Hotline
              </div>
              <div className="h4 mb-0 fw-bold text-dark mt-1 text-truncate">
                {footerConfig.supportPhone}
              </div>
              <div className="text-[11px] text-muted mt-1 text-truncate">
                {footerConfig.supportEmail}
              </div>
            </div>
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card h-100 border pastel-card pastel-card-peach">
            <div className="card-body p-3.5">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <div className="avatar avatar-md rounded-circle bg-amber-100 text-amber-700 d-flex align-items-center justify-content-center">
                  <Shield className="w-5 h-5" />
                </div>
                <TrendArrowBadge value="Protected" period="Legal" pastelTheme="peach" />
              </div>
              <div className="text-muted text-xs font-semibold text-uppercase tracking-wider">
                Copyright & Compliance
              </div>
              <div className="h4 mb-0 fw-bold text-dark mt-1 text-truncate">
                © 2026 PrimeRides
              </div>
              <div className="text-[11px] text-muted mt-1">
                Terms, Privacy & Refund policy wired
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs Pills */}
      <div className="mb-4">
        <ul className="nav nav-pills nav-pills-custom mb-0">
          <li className="nav-item">
            <button
              type="button"
              onClick={() => setActiveTab("content")}
              className={`nav-link ${activeTab === "content" ? "active" : ""}`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Company Bio &amp; Support Hotline</span>
            </button>
          </li>
          <li className="nav-item">
            <button
              type="button"
              onClick={() => setActiveTab("links")}
              className={`nav-link ${activeTab === "links" ? "active" : ""}`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Quick Navigation Links ({footerConfig.quickLinks.length})</span>
            </button>
          </li>
          <li className="nav-item">
            <button
              type="button"
              onClick={() => setActiveTab("hubs")}
              className={`nav-link ${activeTab === "hubs" ? "active" : ""}`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Operating Airport Hubs ({footerConfig.cityHubs.length})</span>
            </button>
          </li>
        </ul>
      </div>

      {/* TAB 1: Company Bio & Support */}
      {activeTab === "content" && (
        <div className="row g-4">
          <div className="col-12 col-xl-7">
            <div className="card border pastel-card pastel-card-peach h-100">
              <div className="card-header bg-transparent border-bottom p-3.5">
                <h6 className="mb-0 fw-bold text-dark">Brand Identity, Location &amp; Copyright Notice</h6>
              </div>
              <div className="card-body p-4 space-y-3">
                <div className="mb-3">
                  <label className="form-label fw-bold text-dark text-xs mb-1.5">
                    Legal Copyright Notice
                  </label>
                  <input
                    type="text"
                    className="form-control form-control-sm rounded-3"
                    value={footerConfig.copyrightText}
                    onChange={(e) => setFooterConfig({ ...footerConfig, copyrightText: e.target.value })}
                    placeholder="© 2026 PrimeRides Mobility Private Limited. All rights reserved."
                  />
                  <div className="form-text text-muted text-[11px]">
                    Rendered on the bottom-most legal bar.
                  </div>
                </div>

                <div className="row g-2 mb-3">
                  <div className="col-12 col-sm-6">
                    <label className="form-label fw-bold text-dark text-xs mb-1">Footer Brand Name</label>
                    <input
                      type="text"
                      className="form-control form-control-sm rounded-3"
                      value={footerConfig.brandDisplayName || ""}
                      onChange={(e) => setFooterConfig({ ...footerConfig, brandDisplayName: e.target.value })}
                      placeholder="PrimeRides"
                    />
                  </div>
                  <div className="col-12 col-sm-6">
                    <label className="form-label fw-bold text-dark text-xs mb-1">Bottom Design Credit</label>
                    <input
                      type="text"
                      className="form-control form-control-sm rounded-3"
                      value={footerConfig.designCredit || ""}
                      onChange={(e) => setFooterConfig({ ...footerConfig, designCredit: e.target.value })}
                      placeholder="Designed by Book MY Digital"
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-bold text-dark text-xs mb-1">Location Summary Line</label>
                    <input
                      type="text"
                      className="form-control form-control-sm rounded-3"
                      value={footerConfig.locationSummary || ""}
                      onChange={(e) => setFooterConfig({ ...footerConfig, locationSummary: e.target.value })}
                      placeholder="Delhi NCR & Lucknow, India"
                    />
                  </div>
                </div>

                <div className="pt-2 border-top">
                  <div className="fw-bold text-dark text-xs mb-2">Footer Section &amp; Column Headings</div>
                  <div className="row g-2">
                    <div className="col-6 col-md-4">
                      <label className="form-label text-[11px] text-muted mb-0.5">Support Label</label>
                      <input
                        type="text"
                        className="form-control form-control-sm rounded-3"
                        value={footerConfig.supportHeading || ""}
                        onChange={(e) => setFooterConfig({ ...footerConfig, supportHeading: e.target.value })}
                        placeholder="24/7 CUSTOMER SUPPORT"
                      />
                    </div>
                    <div className="col-6 col-md-4">
                      <label className="form-label text-[11px] text-muted mb-0.5">Categories Column</label>
                      <input
                        type="text"
                        className="form-control form-control-sm rounded-3"
                        value={footerConfig.categoriesHeading || ""}
                        onChange={(e) => setFooterConfig({ ...footerConfig, categoriesHeading: e.target.value })}
                        placeholder="FLEET CATEGORIES"
                      />
                    </div>
                    <div className="col-6 col-md-4">
                      <label className="form-label text-[11px] text-muted mb-0.5">Quick Links Column</label>
                      <input
                        type="text"
                        className="form-control form-control-sm rounded-3"
                        value={footerConfig.linksHeading || ""}
                        onChange={(e) => setFooterConfig({ ...footerConfig, linksHeading: e.target.value })}
                        placeholder="IMPORTANT LINKS"
                      />
                    </div>
                    <div className="col-6 col-md-6">
                      <label className="form-label text-[11px] text-muted mb-0.5">Policies Column</label>
                      <input
                        type="text"
                        className="form-control form-control-sm rounded-3"
                        value={footerConfig.policiesHeading || ""}
                        onChange={(e) => setFooterConfig({ ...footerConfig, policiesHeading: e.target.value })}
                        placeholder="POLICIES"
                      />
                    </div>
                    <div className="col-6 col-md-6">
                      <label className="form-label text-[11px] text-muted mb-0.5">Contact Column</label>
                      <input
                        type="text"
                        className="form-control form-control-sm rounded-3"
                        value={footerConfig.contactHeading || ""}
                        onChange={(e) => setFooterConfig({ ...footerConfig, contactHeading: e.target.value })}
                        placeholder="CONTACT DETAILS"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="col-12 col-xl-5">
            <div className="card border pastel-card pastel-card-mint h-100">
              <div className="card-header bg-transparent border-bottom p-3.5">
                <h6 className="mb-0 fw-bold text-dark">Support Hotline & Hours</h6>
              </div>
              <div className="card-body p-4 space-y-3">
                <div className="mb-3">
                  <label className="form-label fw-bold text-dark text-xs mb-1.5">Footer Mobile / Support Number</label>
                  <input
                    type="text"
                    className="form-control form-control-sm rounded-3"
                    value={footerConfig.supportPhone}
                    onChange={(e) => setFooterConfig({ ...footerConfig, supportPhone: e.target.value })}
                    placeholder="+91 88000 03301"
                  />
                  <div className="form-text text-[11px] text-muted">Shown in Footer Support bar &amp; Contact Details column.</div>
                </div>

                <div className="mb-3">
                  <label className="form-label fw-bold text-dark text-xs mb-1.5">Footer Email ID</label>
                  <input
                    type="email"
                    className="form-control form-control-sm rounded-3"
                    value={footerConfig.supportEmail}
                    onChange={(e) => setFooterConfig({ ...footerConfig, supportEmail: e.target.value })}
                    placeholder="support@primerides.in"
                  />
                </div>

                <div className="pt-2 border-top space-y-2">
                  <div className="fw-bold text-dark text-xs">Footer Social Media Profiles (leave URL empty to hide icon)</div>
                  <div>
                    <label className="form-label text-[11px] text-muted mb-0.5">Facebook URL</label>
                    <input
                      type="text"
                      className="form-control form-control-sm rounded-3 font-monospace"
                      value={footerConfig.socialLinks?.facebook || ""}
                      onChange={(e) =>
                        setFooterConfig({
                          ...footerConfig,
                          socialLinks: { ...(footerConfig.socialLinks || {}), facebook: e.target.value },
                        })
                      }
                      placeholder="https://facebook.com/primerides (optional)"
                    />
                  </div>
                  <div>
                    <label className="form-label text-[11px] text-muted mb-0.5">Instagram URL</label>
                    <input
                      type="text"
                      className="form-control form-control-sm rounded-3 font-monospace"
                      value={footerConfig.socialLinks?.instagram || ""}
                      onChange={(e) =>
                        setFooterConfig({
                          ...footerConfig,
                          socialLinks: { ...(footerConfig.socialLinks || {}), instagram: e.target.value },
                        })
                      }
                      placeholder="https://instagram.com/primerides.in"
                    />
                  </div>
                  <div>
                    <label className="form-label text-[11px] text-muted mb-0.5">YouTube URL (optional)</label>
                    <input
                      type="text"
                      className="form-control form-control-sm rounded-3 font-monospace"
                      value={footerConfig.socialLinks?.youtube || ""}
                      onChange={(e) =>
                        setFooterConfig({
                          ...footerConfig,
                          socialLinks: { ...(footerConfig.socialLinks || {}), youtube: e.target.value },
                        })
                      }
                      placeholder="https://youtube.com/@primerides"
                    />
                  </div>
                  <div>
                    <label className="form-label text-[11px] text-muted mb-0.5">LinkedIn URL (optional)</label>
                    <input
                      type="text"
                      className="form-control form-control-sm rounded-3 font-monospace"
                      value={footerConfig.socialLinks?.linkedin || ""}
                      onChange={(e) =>
                        setFooterConfig({
                          ...footerConfig,
                          socialLinks: { ...(footerConfig.socialLinks || {}), linkedin: e.target.value },
                        })
                      }
                      placeholder="https://linkedin.com/company/primerides"
                    />
                  </div>
                  <div>
                    <label className="form-label text-[11px] text-muted mb-0.5">X / Twitter URL (optional)</label>
                    <input
                      type="text"
                      className="form-control form-control-sm rounded-3 font-monospace"
                      value={footerConfig.socialLinks?.twitter || ""}
                      onChange={(e) =>
                        setFooterConfig({
                          ...footerConfig,
                          socialLinks: { ...(footerConfig.socialLinks || {}), twitter: e.target.value },
                        })
                      }
                      placeholder="https://x.com/primerides"
                    />
                  </div>
                  <div>
                    <label className="form-label text-[11px] text-muted mb-0.5">Footer WhatsApp Number</label>
                    <input
                      type="text"
                      className="form-control form-control-sm rounded-3 font-monospace"
                      value={footerConfig.socialLinks?.whatsappNumber || ""}
                      onChange={(e) =>
                        setFooterConfig({
                          ...footerConfig,
                          socialLinks: { ...(footerConfig.socialLinks || {}), whatsappNumber: e.target.value },
                        })
                      }
                      placeholder="+918800003301"
                    />
                  </div>
                  <div className="form-check form-switch pt-1">
                    <input
                      id="footerShowWhatsapp"
                      type="checkbox"
                      className="form-check-input"
                      checked={footerConfig.socialLinks?.showWhatsapp !== false}
                      onChange={(e) =>
                        setFooterConfig({
                          ...footerConfig,
                          socialLinks: { ...(footerConfig.socialLinks || {}), showWhatsapp: e.target.checked },
                        })
                      }
                    />
                    <label htmlFor="footerShowWhatsapp" className="form-check-label text-xs fw-semibold text-dark">
                      Show WhatsApp Icon in Footer Socials
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Quick Links CRUD */}
      {activeTab === "links" && (
        <div className="card border pastel-card pastel-card-sky">
          <div className="card-header bg-transparent border-bottom d-flex align-items-center justify-content-between p-3.5">
            <div>
              <h6 className="mb-0 fw-bold text-dark">Quick Navigation Links ({footerConfig.quickLinks.length})</h6>
              <p className="text-muted text-xs mb-0">
                Manage customer links rendered in the Quick Links footer column.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFooterConfig({ ...footerConfig, quickLinks: DEFAULT_FOOTER_CONFIG.quickLinks })}
              className="btn btn-sm btn-outline-secondary rounded-pill px-3 text-xs"
            >
              Reset Defaults
            </button>
          </div>

          <div className="card-body p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
              {footerConfig.quickLinks.map((link, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl border border-[#e8edf2] bg-slate-50/70 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="badge bg-blue-100 text-blue-700 rounded-circle p-1.5 fw-bold text-[11px] d-inline-flex align-items-center justify-content-center"
                        style={{ width: "26px", height: "26px" }}
                      >
                        {idx + 1}
                      </span>
                      <span className="text-xs font-bold text-[#090e1a]">Footer Link #{idx + 1}</span>
                    </div>
                    <div className="btn-group btn-group-sm">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveLink(idx, "up")}
                        className="btn btn-light p-1.5 text-secondary rounded shadow-xs"
                        title="Move Up"
                      >
                        <MoveUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === footerConfig.quickLinks.length - 1}
                        onClick={() => handleMoveLink(idx, "down")}
                        className="btn btn-light p-1.5 text-secondary rounded shadow-xs"
                        title="Move Down"
                      >
                        <MoveDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLink(idx)}
                        className="btn btn-outline-danger p-1.5 ms-1 rounded shadow-xs"
                        title="Remove Link"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10.5px] font-bold uppercase text-slate-500 block mb-1">
                        Link Label
                      </label>
                      <input
                        type="text"
                        className="form-control form-control-sm rounded-3 text-xs fw-bold"
                        value={link.label}
                        onChange={(e) => {
                          const copy = [...footerConfig.quickLinks];
                          copy[idx].label = e.target.value;
                          setFooterConfig({ ...footerConfig, quickLinks: copy });
                        }}
                      />
                    </div>
                    <div>
                      <label className="text-[10.5px] font-bold uppercase text-slate-500 block mb-1">
                        Target Route URL
                      </label>
                      <input
                        type="text"
                        className="form-control form-control-sm rounded-3 text-xs font-monospace"
                        value={link.href}
                        onChange={(e) => {
                          const copy = [...footerConfig.quickLinks];
                          copy[idx].href = e.target.value;
                          setFooterConfig({ ...footerConfig, quickLinks: copy });
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Add New Link */}
            <div className="p-3.5 rounded-4 bg-white border shadow-xs">
              <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
                <div className="fw-bold text-dark text-xs d-flex align-items-center gap-1.5">
                  <Plus className="w-4 h-4 text-primary" />
                  <span>Add Quick Link</span>
                </div>
                <div className="d-flex align-items-center gap-1.5 flex-wrap">
                  <span className="text-muted text-[11px] me-1">Presets:</span>
                  {QUICK_LINK_PRESETS.map((p, pIdx) => (
                    <button
                      key={pIdx}
                      type="button"
                      onClick={() => handleAddLink(p.label, p.href)}
                      className="badge bg-light text-primary border text-[10px] px-2 py-1 rounded-pill fw-semibold hover:bg-primary hover:text-white transition-all"
                    >
                      + {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="row g-2 align-items-center">
                <div className="col-12 col-sm-5">
                  <input
                    type="text"
                    placeholder="Link Label (e.g. Terms & Conditions)"
                    value={newLinkLabel}
                    onChange={(e) => setNewLinkLabel(e.target.value)}
                    className="form-control form-control-sm rounded-3 text-xs"
                  />
                </div>
                <div className="col-12 col-sm-5">
                  <input
                    type="text"
                    placeholder="Target Route (e.g. /terms)"
                    value={newLinkHref}
                    onChange={(e) => setNewLinkHref(e.target.value)}
                    className="form-control form-control-sm rounded-3 text-xs font-monospace"
                  />
                </div>
                <div className="col-12 col-sm-2">
                  <button
                    type="button"
                    onClick={() => handleAddLink()}
                    className="btn btn-sm btn-primary w-100 rounded-3 text-xs fw-semibold"
                  >
                    Add Link
                  </button>
                </div>
              </div>
            </div>

            {/* Fleet Categories Column Links CRUD */}
            <div className="p-3.5 rounded-4 bg-white border shadow-xs mt-4">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <h6 className="mb-0 fw-bold text-dark text-xs">
                  Fleet Categories Column Links ({(footerConfig.categoryLinks || []).length})
                </h6>
                <button
                  type="button"
                  onClick={() =>
                    setFooterConfig({ ...footerConfig, categoryLinks: DEFAULT_FOOTER_CONFIG.categoryLinks })
                  }
                  className="btn btn-sm btn-outline-secondary rounded-pill px-2.5 text-[11px]"
                >
                  Reset Defaults
                </button>
              </div>
              <div className="space-y-2 mb-3">
                {(footerConfig.categoryLinks || []).map((cat, idx) => (
                  <div key={idx} className="row g-2 align-items-center">
                    <div className="col-5">
                      <input
                        type="text"
                        className="form-control form-control-sm text-xs fw-bold"
                        value={cat.label}
                        onChange={(e) => {
                          const next = [...(footerConfig.categoryLinks || [])];
                          next[idx] = { ...next[idx], label: e.target.value };
                          setFooterConfig({ ...footerConfig, categoryLinks: next });
                        }}
                      />
                    </div>
                    <div className="col-6">
                      <input
                        type="text"
                        className="form-control form-control-sm text-xs font-monospace"
                        value={cat.href}
                        onChange={(e) => {
                          const next = [...(footerConfig.categoryLinks || [])];
                          next[idx] = { ...next[idx], href: e.target.value };
                          setFooterConfig({ ...footerConfig, categoryLinks: next });
                        }}
                      />
                    </div>
                    <div className="col-1 text-end">
                      <button
                        type="button"
                        onClick={() =>
                          setFooterConfig({
                            ...footerConfig,
                            categoryLinks: (footerConfig.categoryLinks || []).filter((_, i) => i !== idx),
                          })
                        }
                        className="btn btn-sm btn-outline-danger p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="row g-2">
                <div className="col-5">
                  <input
                    type="text"
                    placeholder="Category Label"
                    value={newCatLabel}
                    onChange={(e) => setNewCatLabel(e.target.value)}
                    className="form-control form-control-sm text-xs"
                  />
                </div>
                <div className="col-5">
                  <input
                    type="text"
                    placeholder="/cars?category=suv"
                    value={newCatHref}
                    onChange={(e) => setNewCatHref(e.target.value)}
                    className="form-control form-control-sm text-xs font-monospace"
                  />
                </div>
                <div className="col-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCatLabel.trim() || !newCatHref.trim()) return;
                      setFooterConfig({
                        ...footerConfig,
                        categoryLinks: [
                          ...(footerConfig.categoryLinks || []),
                          { label: newCatLabel.trim(), href: newCatHref.trim() },
                        ],
                      });
                      setNewCatLabel("");
                      setNewCatHref("");
                    }}
                    className="btn btn-sm btn-primary w-100 text-xs fw-semibold"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            {/* Policies Column Links CRUD */}
            <div className="p-3.5 rounded-4 bg-white border shadow-xs mt-4">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <h6 className="mb-0 fw-bold text-dark text-xs">
                  Policies Column Links ({(footerConfig.policyLinks || []).length})
                </h6>
                <button
                  type="button"
                  onClick={() =>
                    setFooterConfig({ ...footerConfig, policyLinks: DEFAULT_FOOTER_CONFIG.policyLinks })
                  }
                  className="btn btn-sm btn-outline-secondary rounded-pill px-2.5 text-[11px]"
                >
                  Reset Defaults
                </button>
              </div>
              <div className="space-y-2 mb-3">
                {(footerConfig.policyLinks || []).map((pol, idx) => (
                  <div key={idx} className="row g-2 align-items-center">
                    <div className="col-5">
                      <input
                        type="text"
                        className="form-control form-control-sm text-xs fw-bold"
                        value={pol.label}
                        onChange={(e) => {
                          const next = [...(footerConfig.policyLinks || [])];
                          next[idx] = { ...next[idx], label: e.target.value };
                          setFooterConfig({ ...footerConfig, policyLinks: next });
                        }}
                      />
                    </div>
                    <div className="col-6">
                      <input
                        type="text"
                        className="form-control form-control-sm text-xs font-monospace"
                        value={pol.href}
                        onChange={(e) => {
                          const next = [...(footerConfig.policyLinks || [])];
                          next[idx] = { ...next[idx], href: e.target.value };
                          setFooterConfig({ ...footerConfig, policyLinks: next });
                        }}
                      />
                    </div>
                    <div className="col-1 text-end">
                      <button
                        type="button"
                        onClick={() =>
                          setFooterConfig({
                            ...footerConfig,
                            policyLinks: (footerConfig.policyLinks || []).filter((_, i) => i !== idx),
                          })
                        }
                        className="btn btn-sm btn-outline-danger p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="row g-2">
                <div className="col-5">
                  <input
                    type="text"
                    placeholder="Policy Link Label"
                    value={newPolLabel}
                    onChange={(e) => setNewPolLabel(e.target.value)}
                    className="form-control form-control-sm text-xs"
                  />
                </div>
                <div className="col-5">
                  <input
                    type="text"
                    placeholder="/privacy or /terms"
                    value={newPolHref}
                    onChange={(e) => setNewPolHref(e.target.value)}
                    className="form-control form-control-sm text-xs font-monospace"
                  />
                </div>
                <div className="col-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!newPolLabel.trim() || !newPolHref.trim()) return;
                      setFooterConfig({
                        ...footerConfig,
                        policyLinks: [
                          ...(footerConfig.policyLinks || []),
                          { label: newPolLabel.trim(), href: newPolHref.trim() },
                        ],
                      });
                      setNewPolLabel("");
                      setNewPolHref("");
                    }}
                    className="btn btn-sm btn-primary w-100 text-xs fw-semibold"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Operating Hubs CRUD */}
      {activeTab === "hubs" && (
        <div className="card border pastel-card pastel-card-mint">
          <div className="card-header bg-transparent border-bottom d-flex align-items-center justify-content-between p-3.5">
            <div>
              <h6 className="mb-0 fw-bold text-dark">Featured Operating Hubs ({footerConfig.cityHubs.length})</h6>
              <p className="text-muted text-xs mb-0">
                City hubs and airport terminal valet points displayed in the NCR Operating Hubs section.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFooterConfig({ ...footerConfig, cityHubs: DEFAULT_FOOTER_CONFIG.cityHubs })}
              className="btn btn-sm btn-outline-secondary rounded-pill px-3 text-xs"
            >
              Reset Default Hubs
            </button>
          </div>

          <div className="card-body p-4">
            <div className="space-y-3 mb-4">
              {footerConfig.cityHubs.map((hub, idx) => (
                <div key={idx} className="card border rounded-4 shadow-xs bg-white p-3.5">
                  <div className="row g-2 align-items-center">
                    <div className="col-12 col-sm-1 text-center">
                      <span className="badge bg-emerald-100 text-emerald-800 rounded-pill px-2.5 py-1 fw-bold text-[11px]">
                        #{idx + 1}
                      </span>
                    </div>
                    <div className="col-12 col-sm-5">
                      <label className="form-label text-[10px] fw-bold text-uppercase text-muted mb-1">
                        Hub Name / Title
                      </label>
                      <input
                        type="text"
                        className="form-control form-control-sm rounded-3 text-xs fw-bold"
                        value={hub.name}
                        onChange={(e) => {
                          const next = [...footerConfig.cityHubs];
                          next[idx] = { ...next[idx], name: e.target.value };
                          setFooterConfig({ ...footerConfig, cityHubs: next });
                        }}
                      />
                    </div>
                    <div className="col-12 col-sm-3">
                      <label className="form-label text-[10px] fw-bold text-uppercase text-muted mb-1">
                        Hub Tag / Badge
                      </label>
                      <input
                        type="text"
                        className="form-control form-control-sm rounded-3 text-xs"
                        value={hub.tag}
                        onChange={(e) => {
                          const next = [...footerConfig.cityHubs];
                          next[idx] = { ...next[idx], tag: e.target.value };
                          setFooterConfig({ ...footerConfig, cityHubs: next });
                        }}
                      />
                    </div>
                    <div className="col-12 col-sm-3 text-end">
                      <label className="form-label text-[10px] fw-bold text-uppercase text-muted mb-1 d-none d-sm-block">
                        Actions
                      </label>
                      <div className="btn-group btn-group-sm">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => {
                            const next = [...footerConfig.cityHubs];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            setFooterConfig({ ...footerConfig, cityHubs: next });
                          }}
                          className="btn btn-light p-1.5 text-secondary rounded shadow-xs"
                          title="Move Hub Up"
                        >
                          <MoveUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === footerConfig.cityHubs.length - 1}
                          onClick={() => {
                            const next = [...footerConfig.cityHubs];
                            [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                            setFooterConfig({ ...footerConfig, cityHubs: next });
                          }}
                          className="btn btn-light p-1.5 text-secondary rounded shadow-xs"
                          title="Move Hub Down"
                        >
                          <MoveDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteHub(idx)}
                          className="btn btn-outline-danger p-1.5 ms-1 rounded shadow-xs"
                          title="Remove Hub"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Add New Hub */}
            <div className="p-3.5 rounded-4 bg-white border shadow-xs">
              <div className="fw-bold text-dark text-xs mb-3 d-flex align-items-center gap-1.5">
                <Plus className="w-4 h-4 text-primary" />
                <span>Add Featured Hub Desk</span>
              </div>
              <div className="row g-2 align-items-center">
                <div className="col-12 col-sm-6">
                  <input
                    type="text"
                    placeholder="Hub Title (e.g. Noida - Sector 18 Commercial Hub)"
                    value={newHubName}
                    onChange={(e) => setNewHubName(e.target.value)}
                    className="form-control form-control-sm rounded-3 text-xs"
                  />
                </div>
                <div className="col-12 col-sm-4">
                  <input
                    type="text"
                    placeholder="Hub Badge Tag (e.g. Express Desk)"
                    value={newHubTag}
                    onChange={(e) => setNewHubTag(e.target.value)}
                    className="form-control form-control-sm rounded-3 text-xs"
                  />
                </div>
                <div className="col-12 col-sm-2">
                  <button
                    type="button"
                    onClick={handleAddHub}
                    className="btn btn-sm btn-primary w-100 rounded-3 text-xs fw-semibold"
                  >
                    Add Hub
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
