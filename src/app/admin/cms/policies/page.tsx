"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Shield,
  Save,
  CheckCircle2,
  ExternalLink,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  Scale,
  Lock,
  FileText,
  UploadCloud,
  Percent,
} from "lucide-react";
import {
  AdminCard,
  AdminButton,
  AdminBadge,
  PageContainer,
  PageHeader,
} from "@/components/admin/ui";
import {
  PoliciesConfig,
  PolicyClause,
  PolicyDocumentSection,
  DEFAULT_POLICIES_CONFIG,
} from "@/types/siteSettings";

export default function AdminCmsPoliciesPage() {
  const [policies, setPolicies] = useState<PoliciesConfig>(DEFAULT_POLICIES_CONFIG);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"terms" | "privacy" | "clauses" | "commercial">("terms");
  const [expandedId, setExpandedId] = useState<string | null>("rental-terms");
  const [expandedDocSec, setExpandedDocSec] = useState<string | null>("eligibility");
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab");
    if (tabParam === "commercial" || tabParam === "terms" || tabParam === "privacy" || tabParam === "clauses") {
      setActiveTab(tabParam);
    }

    fetch("/api/v1/admin/cms/policies")
      .then((res) => res.json())
      .then((json) => {
        if (json.data) {
          setPolicies({
            ...DEFAULT_POLICIES_CONFIG,
            ...json.data,
            commercialTerms: {
              ...DEFAULT_POLICIES_CONFIG.commercialTerms!,
              ...(json.data.commercialTerms || {}),
              points:
                Array.isArray(json.data.commercialTerms?.points) &&
                json.data.commercialTerms.points.length > 0
                  ? json.data.commercialTerms.points
                  : DEFAULT_POLICIES_CONFIG.commercialTerms!.points,
            },
            bookingPayment: {
              ...DEFAULT_POLICIES_CONFIG.bookingPayment!,
              ...(json.data.bookingPayment || {}),
            },
            termsSections: json.data.termsSections?.length
              ? json.data.termsSections
              : DEFAULT_POLICIES_CONFIG.termsSections,
            privacySections: json.data.privacySections?.length
              ? json.data.privacySections
              : DEFAULT_POLICIES_CONFIG.privacySections,
          });
        }
      })
      .catch((err) => console.error("Failed to load policies:", err))
      .finally(() => setIsLoading(false));
  }, []);

  const handleCommercialPdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingPdf(true);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "documents");
      const res = await fetch("/api/v1/admin/upload", { method: "POST", body: fd });
      const json = await res.json();
      const uploadedUrl = json?.url || json?.data?.url;
      if (!res.ok || !uploadedUrl) {
        throw new Error(json.error || "PDF upload failed");
      }
      setPolicies((prev) => ({
        ...prev,
        commercialTerms: {
          ...(prev.commercialTerms || DEFAULT_POLICIES_CONFIG.commercialTerms!),
          pdfUrl: uploadedUrl,
        },
      }));
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to upload PDF");
    } finally {
      setIsUploadingPdf(false);
      e.target.value = "";
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setIsSaved(false);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/admin/cms/policies", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(policies),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save policies");

      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to save policies");
    } finally {
      setIsSaving(false);
    }
  };

  // Helper for Terms & Privacy Document Sections CRUD
  const updateDocSections = (
    field: "termsSections" | "privacySections",
    updater: (prev: PolicyDocumentSection[]) => PolicyDocumentSection[]
  ) => {
    setPolicies((prev) => {
      const base =
        prev[field] && prev[field]!.length > 0
          ? prev[field]!
          : DEFAULT_POLICIES_CONFIG[field] || [];
      return { ...prev, [field]: updater(base) };
    });
  };

  const addDocSection = (field: "termsSections" | "privacySections") => {
    const id = `sec-${Date.now()}`;
    updateDocSections(field, (prev) => [
      ...prev,
      {
        id,
        title: `${prev.length + 1}. New Legal Section`,
        content: ["Describe the policy requirement or disclosure rule here."],
      },
    ]);
    setExpandedDocSec(id);
  };

  // Clauses CRUD
  const updateClause = (id: string, updates: Partial<PolicyClause>) => {
    setPolicies((prev) => ({
      ...prev,
      clauses: prev.clauses.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    }));
  };

  const addPointToClause = (clauseId: string) => {
    setPolicies((prev) => ({
      ...prev,
      clauses: prev.clauses.map((c) =>
        c.id === clauseId
          ? { ...c, points: [...c.points, "New policy clause specification point..."] }
          : c
      ),
    }));
  };

  const updatePoint = (clauseId: string, pointIndex: number, text: string) => {
    setPolicies((prev) => ({
      ...prev,
      clauses: prev.clauses.map((c) => {
        if (c.id !== clauseId) return c;
        const next = [...c.points];
        next[pointIndex] = text;
        return { ...c, points: next };
      }),
    }));
  };

  const removePoint = (clauseId: string, pointIndex: number) => {
    setPolicies((prev) => ({
      ...prev,
      clauses: prev.clauses.map((c) =>
        c.id === clauseId
          ? { ...c, points: c.points.filter((_, i) => i !== pointIndex) }
          : c
      ),
    }));
  };

  const addClause = () => {
    const newId = `clause-${Date.now()}`;
    const newClause: PolicyClause = {
      id: newId,
      title: "New Rental Policy Clause",
      revision: "Rev 1.0",
      category: "Compliance",
      content: "Describe the customer compliance or rental rule summary here.",
      points: ["Enter specification rule 1..."],
      lastUpdated: new Date().toISOString().slice(0, 10),
      isActive: true,
    };
    setPolicies((prev) => ({ ...prev, clauses: [...prev.clauses, newClause] }));
    setExpandedId(newId);
  };

  const deleteClause = (clauseId: string) => {
    if (!confirm("Remove this policy clause? Click Save Policies to persist removal.")) return;
    setPolicies((prev) => ({
      ...prev,
      clauses: prev.clauses.filter((c) => c.id !== clauseId),
    }));
    if (expandedId === clauseId) setExpandedId(null);
  };

  const renderDocSectionsEditor = (
    field: "termsSections" | "privacySections",
    label: string
  ) => {
    const list =
      policies[field] && policies[field]!.length > 0
        ? policies[field]!
        : DEFAULT_POLICIES_CONFIG[field] || [];

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {label} Sections ({list.length})
            </h3>
            <p className="text-xs text-slate-500">
              Add, edit, or delete sections and bullet points displayed on the public page.
            </p>
          </div>
          <AdminButton type="button" variant="secondary" size="sm" onClick={() => addDocSection(field)}>
            <Plus className="w-3.5 h-3.5" />
            <span>Add Section</span>
          </AdminButton>
        </div>

        {list.map((sec, idx) => {
          const isOpen = expandedDocSec === sec.id;
          return (
            <AdminCard
              key={sec.id}
              className={`border rounded-3 overflow-hidden bg-white shadow-xs ${
                isOpen ? "border-[#c59b27]" : "border-[#e8edf2]"
              }`}
            >
              <div
                onClick={() => setExpandedDocSec(isOpen ? null : sec.id)}
                className="p-4 flex items-center justify-between cursor-pointer bg-slate-50/50 hover:bg-slate-50"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-amber-50 text-[#c59b27] border border-amber-200 flex items-center justify-center font-bold text-xs shrink-0">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">{sec.title}</div>
                    <div className="text-[11px] text-slate-500">{sec.content.length} bullet points</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {isOpen ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
                </div>
              </div>

              {isOpen && (
                <div className="p-4 border-t border-slate-100 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-2">
                      <label className="text-xs font-bold text-slate-700">Section Heading</label>
                      <input
                        type="text"
                        value={sec.title}
                        onChange={(e) =>
                          updateDocSections(field, (prev) =>
                            prev.map((item) =>
                              item.id === sec.id ? { ...item, title: e.target.value } : item
                            )
                          )
                        }
                        className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700">Anchor ID</label>
                      <input
                        type="text"
                        value={sec.id}
                        onChange={(e) =>
                          updateDocSections(field, (prev) =>
                            prev.map((item) =>
                              item.id === sec.id ? { ...item, id: e.target.value } : item
                            )
                          )
                        }
                        className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg font-mono mt-1"
                      />
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700">Section Bullet Points</label>
                      <button
                        type="button"
                        onClick={() =>
                          updateDocSections(field, (prev) =>
                            prev.map((item) =>
                              item.id === sec.id
                                ? { ...item, content: [...item.content, "New policy statement..."] }
                                : item
                            )
                          )
                        }
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#c59b27]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Bullet</span>
                      </button>
                    </div>
                    {sec.content.map((line, lineIdx) => (
                      <div key={lineIdx} className="flex items-center gap-2">
                        <span className="text-xs font-mono text-slate-400 w-5 text-right">{lineIdx + 1}.</span>
                        <input
                          type="text"
                          value={line}
                          onChange={(e) =>
                            updateDocSections(field, (prev) =>
                              prev.map((item) => {
                                if (item.id !== sec.id) return item;
                                const next = [...item.content];
                                next[lineIdx] = e.target.value;
                                return { ...item, content: next };
                              })
                            )
                          }
                          className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateDocSections(field, (prev) =>
                              prev.map((item) =>
                                item.id === sec.id
                                  ? { ...item, content: item.content.filter((_, i) => i !== lineIdx) }
                                  : item
                              )
                            )
                          }
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        if (!confirm(`Delete "${sec.title}"?`)) return;
                        updateDocSections(field, (prev) => prev.filter((item) => item.id !== sec.id));
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Section</span>
                    </button>
                  </div>
                </div>
              )}
            </AdminCard>
          );
        })}
      </div>
    );
  };

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Compliance & Legal"
        title="Terms, Privacy & Rental Policies"
        description="Full CRUD management for /terms, /privacy, sidebar navigation labels, legal CTA buttons, and active policy addendums."
        icon={<Shield className="w-5 h-5 text-[#c59b27]" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/terms"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border border-[#e8edf2] text-slate-700 bg-white hover:bg-slate-50"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>/terms</span>
            </Link>
            <Link
              href="/privacy"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border border-[#e8edf2] text-slate-700 bg-white hover:bg-slate-50"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>/privacy</span>
            </Link>
            <AdminButton
              onClick={handleSave}
              disabled={isSaving || isLoading}
              className="inline-flex items-center gap-2 bg-[#c59b27] hover:bg-[#b0871e] text-white px-4 py-2 text-xs font-bold rounded-lg shadow-sm"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? "Saving..." : "Save All Policies"}</span>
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
          <span><strong>Policies Published!</strong> /terms and /privacy have been updated.</span>
        </div>
      )}

      <div className="mb-5">
        <ul className="nav nav-pills nav-pills-custom mb-0">
          <li className="nav-item">
            <button
              type="button"
              onClick={() => setActiveTab("terms")}
              className={`nav-link ${activeTab === "terms" ? "active" : ""}`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Terms &amp; Conditions (/terms)</span>
            </button>
          </li>
          <li className="nav-item">
            <button
              type="button"
              onClick={() => setActiveTab("privacy")}
              className={`nav-link ${activeTab === "privacy" ? "active" : ""}`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Privacy Policy (/privacy)</span>
            </button>
          </li>
          <li className="nav-item">
            <button
              type="button"
              onClick={() => setActiveTab("clauses")}
              className={`nav-link ${activeTab === "clauses" ? "active" : ""}`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Policy Addendum Clauses ({policies.clauses.length})</span>
            </button>
          </li>
          <li className="nav-item">
            <button
              type="button"
              onClick={() => setActiveTab("commercial")}
              className={`nav-link ${activeTab === "commercial" ? "active" : ""}`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Key Commercial PDF &amp; Payment Rules</span>
            </button>
          </li>
        </ul>
      </div>

      {activeTab === "terms" && (
        <div className="space-y-6">
          <AdminCard className="p-6 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
              Terms Page Header, Sidebar &amp; Bottom CTA Buttons
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700">Page Title</label>
                <input
                  type="text"
                  value={policies.termsPageTitle || ""}
                  onChange={(e) => setPolicies({ ...policies, termsPageTitle: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Breadcrumb Label</label>
                <input
                  type="text"
                  value={policies.termsBreadcrumb || ""}
                  onChange={(e) => setPolicies({ ...policies, termsBreadcrumb: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Sidebar Heading</label>
                <input
                  type="text"
                  value={policies.termsSidebarHeading || ""}
                  onChange={(e) => setPolicies({ ...policies, termsSidebarHeading: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Addendum Badge</label>
                <input
                  type="text"
                  value={policies.termsAddendumBadge || ""}
                  onChange={(e) => setPolicies({ ...policies, termsAddendumBadge: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Effective Label</label>
                <input
                  type="text"
                  value={policies.termsEffectiveDate || ""}
                  onChange={(e) => setPolicies({ ...policies, termsEffectiveDate: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Bottom CTA Heading</label>
                <input
                  type="text"
                  value={policies.termsCtaHeading || ""}
                  onChange={(e) => setPolicies({ ...policies, termsCtaHeading: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div className="md:col-span-3">
                <label className="text-xs font-bold text-slate-700">Bottom CTA Subtitle</label>
                <input
                  type="text"
                  value={policies.termsCtaSubtitle || ""}
                  onChange={(e) => setPolicies({ ...policies, termsCtaSubtitle: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Primary Button Text</label>
                <input
                  type="text"
                  value={policies.termsCtaPrimaryText || ""}
                  onChange={(e) => setPolicies({ ...policies, termsCtaPrimaryText: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Primary Button Route</label>
                <input
                  type="text"
                  value={policies.termsCtaPrimaryHref || ""}
                  onChange={(e) => setPolicies({ ...policies, termsCtaPrimaryHref: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg font-mono mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Secondary Button Text</label>
                <input
                  type="text"
                  value={policies.termsCtaSecondaryText || ""}
                  onChange={(e) => setPolicies({ ...policies, termsCtaSecondaryText: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
            </div>
          </AdminCard>

          {renderDocSectionsEditor("termsSections", "Terms & Conditions")}
        </div>
      )}

      {activeTab === "privacy" && (
        <div className="space-y-6">
          <AdminCard className="p-6 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
              Privacy Page Header, Commitment Banner &amp; Bottom CTA Buttons
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700">Page Title</label>
                <input
                  type="text"
                  value={policies.privacyPageTitle || ""}
                  onChange={(e) => setPolicies({ ...policies, privacyPageTitle: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Breadcrumb Label</label>
                <input
                  type="text"
                  value={policies.privacyBreadcrumb || ""}
                  onChange={(e) => setPolicies({ ...policies, privacyBreadcrumb: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Sidebar Heading</label>
                <input
                  type="text"
                  value={policies.privacySidebarHeading || ""}
                  onChange={(e) => setPolicies({ ...policies, privacySidebarHeading: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Updated Label</label>
                <input
                  type="text"
                  value={policies.privacyUpdatedLabel || ""}
                  onChange={(e) => setPolicies({ ...policies, privacyUpdatedLabel: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-xs font-bold text-slate-700">Commitment Banner Title</label>
                <input
                  type="text"
                  value={policies.privacyBannerTitle || ""}
                  onChange={(e) => setPolicies({ ...policies, privacyBannerTitle: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div className="md:col-span-3">
                <label className="text-xs font-bold text-slate-700">Commitment Banner Body</label>
                <textarea
                  rows={2}
                  value={policies.privacyBannerBody || ""}
                  onChange={(e) => setPolicies({ ...policies, privacyBannerBody: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Bottom CTA Heading</label>
                <input
                  type="text"
                  value={policies.privacyCtaHeading || ""}
                  onChange={(e) => setPolicies({ ...policies, privacyCtaHeading: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-xs font-bold text-slate-700">Bottom CTA Subtitle</label>
                <input
                  type="text"
                  value={policies.privacyCtaSubtitle || ""}
                  onChange={(e) => setPolicies({ ...policies, privacyCtaSubtitle: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Primary Button Text</label>
                <input
                  type="text"
                  value={policies.privacyCtaPrimaryText || ""}
                  onChange={(e) => setPolicies({ ...policies, privacyCtaPrimaryText: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Primary Button Route</label>
                <input
                  type="text"
                  value={policies.privacyCtaPrimaryHref || ""}
                  onChange={(e) => setPolicies({ ...policies, privacyCtaPrimaryHref: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg font-mono mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Secondary Button Text</label>
                <input
                  type="text"
                  value={policies.privacyCtaSecondaryText || ""}
                  onChange={(e) => setPolicies({ ...policies, privacyCtaSecondaryText: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg mt-1"
                />
              </div>
            </div>
          </AdminCard>

          {renderDocSectionsEditor("privacySections", "Privacy Policy")}
        </div>
      )}

      {activeTab === "clauses" && (
        <div className="space-y-6">
          <AdminCard className="p-6 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm font-bold text-slate-900">Active Policy Addendum Header &amp; Preamble</h2>
              <p className="text-xs text-slate-500">Seen in the Active Policy Addendum block on /terms.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Eyebrow</label>
                <input
                  type="text"
                  value={policies.eyebrow}
                  onChange={(e) => setPolicies({ ...policies, eyebrow: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Addendum Title</label>
                <input
                  type="text"
                  value={policies.title}
                  onChange={(e) => setPolicies({ ...policies, title: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-xs font-bold text-slate-700">General Disclosure Description</label>
                <textarea
                  rows={2}
                  value={policies.description}
                  onChange={(e) => setPolicies({ ...policies, description: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </AdminCard>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Registered Policy Clauses ({policies.clauses.length})</h3>
                <p className="text-xs text-slate-500">Edit clause text, revisions, active status, and itemized binding points.</p>
              </div>
              <div className="flex items-center gap-2">
                <AdminButton type="button" variant="secondary" size="sm" onClick={addClause}>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Policy Clause</span>
                </AdminButton>
                <AdminBadge variant="success">Legal Sync Active</AdminBadge>
              </div>
            </div>

            {policies.clauses.map((clause, cIdx) => {
              const isExpanded = expandedId === clause.id;
              return (
                <AdminCard
                  key={clause.id}
                  className={`border transition-all rounded-3 overflow-hidden bg-white shadow-xs ${
                    isExpanded ? "border-[#c59b27] ring-1 ring-[#c59b27]/20" : "border-[#e8edf2] hover:border-slate-300"
                  }`}
                >
                  <div
                    onClick={() => setExpandedId(isExpanded ? null : clause.id)}
                    className="p-4 sm:p-5 flex items-center justify-between cursor-pointer select-none bg-slate-50/40 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-amber-50 text-[#c59b27] border border-amber-200/80 flex items-center justify-center font-bold text-xs shrink-0">
                        {cIdx + 1}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-slate-900 truncate">{clause.title}</h4>
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-[#e8edf2]">
                            {clause.revision}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                            {clause.category}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{clause.content}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[11px] text-slate-400 font-medium hidden sm:inline">
                        {clause.points.length} specifications
                      </span>
                      <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="p-5 border-t border-slate-100 space-y-5">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5 sm:col-span-2">
                          <label className="text-xs font-bold text-slate-700">Clause Heading</label>
                          <input
                            type="text"
                            value={clause.title}
                            onChange={(e) => updateClause(clause.id, { title: e.target.value })}
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700">Revision Identifier</label>
                          <input
                            type="text"
                            value={clause.revision}
                            onChange={(e) => updateClause(clause.id, { revision: e.target.value })}
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div className="space-y-1.5 sm:col-span-3">
                          <label className="text-xs font-bold text-slate-700">Summary Preamble</label>
                          <textarea
                            rows={2}
                            value={clause.content}
                            onChange={(e) => updateClause(clause.id, { content: e.target.value })}
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>

                      <div className="space-y-2.5 pt-2 border-t border-slate-100">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-slate-700">Binding Specifications &amp; Rules</label>
                          <button
                            type="button"
                            onClick={() => addPointToClause(clause.id)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#c59b27] hover:text-[#b0871e]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Specification Point</span>
                          </button>
                        </div>

                        <div className="space-y-2">
                          {clause.points.map((point, pIdx) => (
                            <div key={pIdx} className="flex items-center gap-2">
                              <span className="text-xs font-mono font-bold text-slate-400 w-6 text-right shrink-0">
                                {pIdx + 1}.
                              </span>
                              <input
                                type="text"
                                value={point}
                                onChange={(e) => updatePoint(clause.id, pIdx, e.target.value)}
                                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                              />
                              <button
                                type="button"
                                onClick={() => removePoint(clause.id, pIdx)}
                                className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50"
                                title="Remove Point"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                        <span>Last audited: {clause.lastUpdated}</span>
                        <div className="flex items-center gap-4">
                          <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700">
                            <input
                              type="checkbox"
                              checked={clause.isActive}
                              onChange={(e) => updateClause(clause.id, { isActive: e.target.checked })}
                              className="w-4 h-4 text-[#c59b27] rounded accent-[#c59b27]"
                            />
                            <span>Active in Customer Disclosures</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => deleteClause(clause.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete Clause</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </AdminCard>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === "commercial" && (() => {
        const comm = policies.commercialTerms || DEFAULT_POLICIES_CONFIG.commercialTerms!;
        const pay = policies.bookingPayment || DEFAULT_POLICIES_CONFIG.bookingPayment!;
        const updateComm = (updates: Partial<typeof comm>) =>
          setPolicies((prev) => ({
            ...prev,
            commercialTerms: { ...(prev.commercialTerms || DEFAULT_POLICIES_CONFIG.commercialTerms!), ...updates },
          }));
        const updatePay = (updates: Partial<typeof pay>) =>
          setPolicies((prev) => ({
            ...prev,
            bookingPayment: { ...(prev.bookingPayment || DEFAULT_POLICIES_CONFIG.bookingPayment!), ...updates },
          }));

        return (
          <div className="space-y-6">
            {/* 1. Booking Modal Key Commercial Terms PDF & Hover Summary */}
            <AdminCard className="p-6 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#c59b27]" />
                    <span>Booking Modal — Key Commercial Terms (PDF &amp; Hover Summary)</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Users must tick this mandatory checkbox inside the Trip Schedule &amp; Reservation Details modal before submitting, and can hover to preview bullet points or click to read the PDF.
                  </p>
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800 bg-amber-50 px-3 py-1.5 rounded-full border border-amber-200">
                  <input
                    type="checkbox"
                    checked={comm.enabled !== false}
                    onChange={(e) => updateComm({ enabled: e.target.checked })}
                    className="w-4 h-4 accent-[#c59b27]"
                  />
                  <span>Require Acceptance Before Booking</span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Upload Key Commercial Terms PDF (.pdf, max 15MB)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1c274c] text-white text-xs font-bold cursor-pointer hover:bg-[#111936] mb-0">
                      <UploadCloud className="w-3.5 h-3.5 text-[#f7d58b]" />
                      <span>{isUploadingPdf ? "Uploading PDF..." : "Upload PDF File"}</span>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        onChange={handleCommercialPdfUpload}
                        disabled={isUploadingPdf}
                        className="hidden"
                      />
                    </label>
                    {comm.pdfUrl && (
                      <a
                        href={comm.pdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#c59b27]/40 bg-amber-50 text-[#8a6814] text-xs font-bold hover:bg-amber-100"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>View Current PDF</span>
                      </a>
                    )}
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    PDF File URL (auto-filled on upload or paste custom link)
                  </label>
                  <input
                    type="text"
                    value={comm.pdfUrl || ""}
                    onChange={(e) => updateComm({ pdfUrl: e.target.value })}
                    placeholder="/uploads/documents/key-commercial-terms.pdf"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Checkbox Prefix Text</label>
                  <input
                    type="text"
                    value={comm.checkboxLabel || ""}
                    onChange={(e) => updateComm({ checkboxLabel: e.target.value })}
                    placeholder="I have read and agree to the"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Clickable PDF Link Label</label>
                  <input
                    type="text"
                    value={comm.linkLabel || ""}
                    onChange={(e) => updateComm({ linkLabel: e.target.value })}
                    placeholder="Key Commercial Terms (PDF)"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Hover Preview Card Title</label>
                  <input
                    type="text"
                    value={comm.hoverTitle || ""}
                    onChange={(e) => updateComm({ hoverTitle: e.target.value })}
                    placeholder="Key Commercial Highlights"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Hover Bullet Points CRUD */}
              <div className="space-y-2.5 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-xs font-bold text-slate-800 block">
                      Key Commercial Hover Summary Points ({(comm.points || []).length})
                    </label>
                    <span className="text-[11px] text-slate-500">
                      Shown immediately in a tooltip card when the traveler hovers over or taps the Key Commercial Terms link.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateComm({ points: [...(comm.points || []), "New commercial policy point..."] })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[#9a7514] text-xs font-bold hover:bg-amber-100 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Point</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {(comm.points || []).map((pt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-xs font-mono text-slate-400 w-6 text-right shrink-0">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        value={pt}
                        onChange={(e) => {
                          const next = [...(comm.points || [])];
                          next[idx] = e.target.value;
                          updateComm({ points: next });
                        }}
                        className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateComm({
                            points: (comm.points || []).filter((_, i) => i !== idx),
                          })
                        }
                        className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                        title="Remove Point"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </AdminCard>

            {/* 2. Payment Checkout Split Rules (2 Options Only) */}
            <AdminCard className="p-6 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Percent className="w-4 h-4 text-[#c59b27]" />
                  <span>Customer Checkout — 2-Option Payment Rules</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Immediately after confirming the booking modal, customers are taken to their dashboard payments checkout with exactly two options: Minimum Advance (%) or Full Payment (100%).
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Minimum Advance Percentage (%) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={pay.minAdvancePercentage ?? 20}
                    onChange={(e) => {
                      const val = Math.min(99, Math.max(1, Number(e.target.value) || 20));
                      updatePay({ minAdvancePercentage: val });
                    }}
                    className="w-full px-3 py-2 text-sm font-bold text-[#1c274c] border border-slate-300 rounded-lg"
                  />
                  <span className="text-[11px] text-slate-500 block mt-1">
                    Default: 20%. Enforced automatically on both checkout UI and payment APIs.
                  </span>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Option 1 Title Template</label>
                  <input
                    type="text"
                    value={pay.advanceLabel || ""}
                    onChange={(e) => updatePay({ advanceLabel: e.target.value })}
                    placeholder="Minimum {pct}% Advance"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <span className="text-[11px] text-slate-500 block mt-1">
                    Use <code>{"{pct}"}</code> to insert the live percentage dynamically.
                  </span>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Option 2 Title</label>
                  <input
                    type="text"
                    value={pay.fullLabel || ""}
                    onChange={(e) => updatePay({ fullLabel: e.target.value })}
                    placeholder="Full Booking Payment (100%)"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Option 1 Helper Text</label>
                  <input
                    type="text"
                    value={pay.advanceSubtext || ""}
                    onChange={(e) => updatePay({ advanceSubtext: e.target.value })}
                    placeholder="Lock your vehicle reservation now and settle the remaining balance upon handover."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Option 2 Helper Text</label>
                  <input
                    type="text"
                    value={pay.fullSubtext || ""}
                    onChange={(e) => updatePay({ fullSubtext: e.target.value })}
                    placeholder="Complete 100% rental settlement upfront for zero-balance express vehicle dispatch."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </AdminCard>
          </div>
        );
      })()}
    </PageContainer>
  );
}
