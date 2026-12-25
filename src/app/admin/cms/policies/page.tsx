"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Shield,
  Save,
  CheckCircle2,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Percent,
  Upload,
  Eye,
  EyeOff,
  Copy,
  Check,
} from "lucide-react";
import {
  PageContainer,
  PageHeader,
  AdminButton,
  AdminCard,
  AdminBadge,
  RichHtmlEditor,
} from "@/components/admin/ui";
import {
  DEFAULT_POLICIES_CONFIG,
  getPolicyPageHref,
  normalizePolicySlug,
  type PoliciesConfig,
  type PolicyPageItem,
} from "@/types/siteSettings";

export default function AdminPoliciesCmsPage() {
  const searchParams = useSearchParams();
  const [policies, setPolicies] = useState<PoliciesConfig>(DEFAULT_POLICIES_CONFIG);
  const [activeTab, setActiveTab] = useState<"pages" | "commercial">(
    searchParams?.get("tab") === "commercial" ? "commercial" : "pages"
  );
  const [expandedPageId, setExpandedPageId] = useState<string | null>("policy-terms");
  const [customSlugIds, setCustomSlugIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams?.get("tab") === "commercial") {
      setActiveTab("commercial");
    }
  }, [searchParams]);

  useEffect(() => {
    fetch("/api/v1/admin/cms/policies", { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => {
        if (json?.success && json.data) {
          setPolicies(json.data);
          const firstId = json.data?.policyPages?.[0]?.id;
          if (firstId) setExpandedPageId(firstId);
        }
      })
      .catch(console.error)
      .finally(() => setIsLoading(false));
  }, []);

  const policyPages: PolicyPageItem[] =
    Array.isArray(policies.policyPages) && policies.policyPages.length > 0
      ? policies.policyPages
      : DEFAULT_POLICIES_CONFIG.policyPages || [];

  const handleSave = async () => {
    setIsSaving(true);
    setIsSaved(false);
    setErrorMsg(null);
    try {
      const payload: PoliciesConfig = {
        ...policies,
        policyPages: policyPages.map((p, idx) => ({
          ...p,
          title: p.title.trim() || "Untitled Policy",
          slug: normalizePolicySlug(p.slug || p.title, `policy-${idx + 1}`),
          breadcrumb: (p.breadcrumb || p.title || "Policy").trim(),
          updatedAt: p.updatedAt || new Date().toISOString().slice(0, 10),
          sortOrder: idx + 1,
        })),
      };

      const res = await fetch("/api/v1/admin/cms/policies", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save policies");
      if (json.data) {
        setPolicies(json.data);
      }
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3500);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to save policies");
    } finally {
      setIsSaving(false);
    }
  };

  const updatePolicyPage = (id: string, updates: Partial<PolicyPageItem>) => {
    setPolicies((prev) => ({
      ...prev,
      policyPages: (prev.policyPages || DEFAULT_POLICIES_CONFIG.policyPages || []).map((item) =>
        item.id === id
          ? {
              ...item,
              ...updates,
              updatedAt: new Date().toISOString().slice(0, 10),
            }
          : item
      ),
    }));
  };

  const addPolicyPage = () => {
    const uniqueNum = Date.now().toString().slice(-4);
    const id = `policy-${Date.now()}`;
    const newPage: PolicyPageItem = {
      id,
      title: `New Policy Page`,
      slug: `new-policy-${uniqueNum}`,
      breadcrumb: `New Policy Page`,
      subtitle: "",
      htmlContent: `<h2>Overview</h2><p>Enter your policy details here using headings, lists, links, and formatting.</p>`,
      isActive: true,
      updatedAt: new Date().toISOString().slice(0, 10),
      sortOrder: policyPages.length + 1,
    };
    setPolicies((prev) => ({
      ...prev,
      policyPages: [...(prev.policyPages || DEFAULT_POLICIES_CONFIG.policyPages || []), newPage],
    }));
    setExpandedPageId(id);
  };

  const deletePolicyPage = (page: PolicyPageItem) => {
    if (!confirm(`Delete "${page.title}" (${getPolicyPageHref(page.slug)})? Click Save Changes to persist.`)) {
      return;
    }
    setPolicies((prev) => ({
      ...prev,
      policyPages: (prev.policyPages || DEFAULT_POLICIES_CONFIG.policyPages || []).filter(
        (item) => item.id !== page.id
      ),
    }));
    if (expandedPageId === page.id) setExpandedPageId(null);
  };

  const handleCopyPath = (id: string, pathStr: string) => {
    navigator.clipboard?.writeText(pathStr);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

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

  const comm = policies.commercialTerms || DEFAULT_POLICIES_CONFIG.commercialTerms!;
  const pay = policies.bookingPayment || DEFAULT_POLICIES_CONFIG.bookingPayment!;

  const updateComm = (patch: Partial<typeof comm>) =>
    setPolicies((prev) => ({
      ...prev,
      commercialTerms: {
        ...(prev.commercialTerms || DEFAULT_POLICIES_CONFIG.commercialTerms!),
        ...patch,
      },
    }));

  const updatePay = (patch: Partial<typeof pay>) =>
    setPolicies((prev) => ({
      ...prev,
      bookingPayment: {
        ...(prev.bookingPayment || DEFAULT_POLICIES_CONFIG.bookingPayment!),
        ...patch,
      },
    }));

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Compliance & Legal"
        title="Policy Pages & Booking Rules"
        description="Create unlimited policy pages with a single Main Heading and Rich Editor (CKEditor), plus manage booking commercial rules."
        icon={<Shield className="w-5 h-5 text-[#c59b27]" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === "pages" && (
              <AdminButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={addPolicyPage}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create New Policy Page</span>
              </AdminButton>
            )}
            <AdminButton
              onClick={handleSave}
              disabled={isSaving || isLoading}
              className="inline-flex items-center gap-2 bg-[#c59b27] hover:bg-[#b0871e] text-white px-4 py-2 text-xs font-bold rounded-lg shadow-sm"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? "Saving..." : "Save Changes"}</span>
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
          <span>
            <strong>Saved &amp; Published!</strong> All policy pages and booking payment rules are now live.
          </span>
        </div>
      )}

      <div className="mb-5">
        <ul className="nav nav-pills nav-pills-custom mb-0">
          <li className="nav-item">
            <button
              type="button"
              onClick={() => setActiveTab("pages")}
              className={`nav-link ${activeTab === "pages" ? "active" : ""}`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Policy Pages ({policyPages.length})</span>
            </button>
          </li>
          <li className="nav-item">
            <button
              type="button"
              onClick={() => setActiveTab("commercial")}
              className={`nav-link ${activeTab === "commercial" ? "active" : ""}`}
            >
              <Percent className="w-3.5 h-3.5" />
              <span>Booking Commercial Terms &amp; Advance %</span>
            </button>
          </li>
        </ul>
      </div>

      {activeTab === "pages" && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong className="text-slate-900">Simple Policy Builder:</strong> Give each page a{" "}
              <strong>Main Heading</strong>, a <strong>URL Slug</strong> (e.g. <code>terms</code> &rarr;{" "}
              <code>/terms</code>, <code>privacy</code> &rarr; <code>/privacy</code>, or any custom slug &rarr;{" "}
              <code>/policy/your-slug</code>), and edit the complete body directly inside CKEditor.
            </div>
            <button
              type="button"
              onClick={addPolicyPage}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#090e1a] text-[#f7d58b] font-bold text-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ New Policy Page</span>
            </button>
          </div>

          {policyPages.length === 0 ? (
            <AdminCard className="p-8 text-center bg-white border border-[#e8edf2] rounded-3">
              <p className="text-sm text-slate-500 mb-3">No policy pages added yet.</p>
              <AdminButton type="button" variant="primary" size="sm" onClick={addPolicyPage}>
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Policy Page</span>
              </AdminButton>
            </AdminCard>
          ) : (
            policyPages.map((page, idx) => {
              const isOpen = expandedPageId === page.id;
              const liveRoute = getPolicyPageHref(page.slug);
              return (
                <AdminCard
                  key={page.id}
                  className={`border rounded-3 overflow-hidden bg-white shadow-xs transition-all ${
                    isOpen ? "border-[#c59b27] ring-1 ring-[#c59b27]/20" : "border-[#e8edf2]"
                  }`}
                >
                  <div
                    onClick={() => setExpandedPageId(isOpen ? null : page.id)}
                    className="p-4 flex flex-wrap items-center justify-between gap-3 cursor-pointer bg-slate-50/50 hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-amber-50 text-[#c59b27] border border-amber-200 flex items-center justify-center font-bold text-xs shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {page.title || "Untitled Policy"}
                          </span>
                          <code className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-[#e8edf2]">
                            {liveRoute}
                          </code>
                          <AdminBadge variant={page.isActive !== false ? "success" : "neutral"}>
                            {page.isActive !== false ? "Published" : "Draft"}
                          </AdminBadge>
                        </div>
                        {page.subtitle && (
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">{page.subtitle}</div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleCopyPath(page.id, liveRoute)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 cursor-pointer"
                        title="Copy page path for Header/Footer links"
                      >
                        {copiedId === page.id ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId === page.id ? "Copied" : "Copy URL"}</span>
                      </button>

                      {page.isActive !== false && (
                        <Link
                          href={liveRoute}
                          target="_blank"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Open</span>
                        </Link>
                      )}

                      <button
                        type="button"
                        onClick={() => setExpandedPageId(isOpen ? null : page.id)}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-slate-900 cursor-pointer"
                        aria-label={isOpen ? "Collapse editor" : "Expand editor"}
                      >
                        {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="p-5 border-t border-slate-100 space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                        <div className="md:col-span-5">
                          <label className="text-xs font-bold text-slate-700 block mb-1">
                            Main Heading (Page Title) *
                          </label>
                          <input
                            type="text"
                            value={page.title}
                            onChange={(e) => {
                              const nextTitle = e.target.value;
                              const updates: Partial<PolicyPageItem> = {
                                title: nextTitle,
                                breadcrumb: nextTitle,
                              };
                              if (
                                !customSlugIds[page.id] &&
                                page.slug !== "terms" &&
                                page.slug !== "privacy"
                              ) {
                                updates.slug = normalizePolicySlug(nextTitle, page.slug);
                              }
                              updatePolicyPage(page.id, updates);
                            }}
                            placeholder="e.g. Refund & Cancellation Policy"
                            className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg"
                          />
                        </div>

                        <div className="md:col-span-4">
                          <label className="text-xs font-bold text-slate-700 block mb-1">
                            Page Slug *
                          </label>
                          <input
                            type="text"
                            value={page.slug}
                            onChange={(e) => {
                              setCustomSlugIds((prev) => ({ ...prev, [page.id]: true }));
                              updatePolicyPage(page.id, { slug: normalizePolicySlug(e.target.value, "policy") });
                            }}
                            placeholder="e.g. refund-policy"
                            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                          />
                          <span className="text-[11px] text-slate-500 block mt-1">
                            Live URL: <code>{liveRoute}</code>
                          </span>
                        </div>

                        <div className="md:col-span-3 flex flex-col justify-between">
                          <label className="text-xs font-bold text-slate-700 block mb-1">
                            Visibility Status
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => updatePolicyPage(page.id, { isActive: page.isActive === false })}
                              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer ${
                                page.isActive !== false
                                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                                  : "bg-slate-100 border-slate-200 text-slate-600"
                              }`}
                            >
                              {page.isActive !== false ? (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Published</span>
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  <span>Draft</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => deletePolicyPage(page)}
                              className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                              title="Delete Policy Page"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="md:col-span-12">
                          <label className="text-xs font-bold text-slate-700 block mb-1">
                            Short Intro / Subtitle (Optional)
                          </label>
                          <input
                            type="text"
                            value={page.subtitle || ""}
                            onChange={(e) => updatePolicyPage(page.id, { subtitle: e.target.value })}
                            placeholder="Optional short summary shown at the top of the policy document..."
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1.5">
                          Policy Content (Rich Text Editor / CKEditor)
                        </label>
                        <RichHtmlEditor
                          value={page.htmlContent}
                          onChange={(html) => updatePolicyPage(page.id, { htmlContent: html })}
                          placeholder="Write your complete policy headings, paragraphs, bullet lists, tables, and links here..."
                          minHeight={380}
                        />
                      </div>
                    </div>
                  )}
                </AdminCard>
              );
            })
          )}
        </div>
      )}

      {activeTab === "commercial" && (
        <div className="space-y-6">
          <AdminCard className="p-6 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Booking Modal — Key Commercial Terms Popup
                </h2>
                <p className="text-xs text-slate-500">
                  Travelers open the Key Commercial Terms popup inside &quot;Trip Schedule &amp; Reservation Details&quot; and can click Read before proceeding directly to payment.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={comm.enabled !== false}
                  onChange={(e) => updateComm({ enabled: e.target.checked })}
                  className="rounded border-slate-300 text-[#c59b27]"
                />
                <span>Enable Notice in Booking Modal</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Lead Label</label>
                <input
                  type="text"
                  value={comm.checkboxLabel || ""}
                  onChange={(e) => updateComm({ checkboxLabel: e.target.value })}
                  placeholder="Read"
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Clickable Terms Link Text</label>
                <input
                  type="text"
                  value={comm.linkLabel || ""}
                  onChange={(e) => updateComm({ linkLabel: e.target.value })}
                  placeholder="Key Commercial Terms"
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Popup Modal Heading</label>
                <input
                  type="text"
                  value={comm.hoverTitle || ""}
                  onChange={(e) => updateComm({ hoverTitle: e.target.value })}
                  placeholder="Key Commercial Points"
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Optional Policy Document URL (PDF Upload / Link)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={comm.pdfUrl || ""}
                    onChange={(e) => updateComm({ pdfUrl: e.target.value })}
                    placeholder="Optional document URL"
                    className="flex-1 px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5 text-[#c59b27]" />
                    <span>{isUploadingPdf ? "Uploading..." : "Upload"}</span>
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      className="hidden"
                      onChange={handleCommercialPdfUpload}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="text-xs font-bold text-slate-800 block">
                    Key Commercial Points ({(comm.points || []).length})
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Shown inside the popup modal when the traveler clicks &quot;Read Key Commercial Terms&quot;.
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

          <AdminCard className="p-6 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Percent className="w-4 h-4 text-[#c59b27]" />
                <span>Customer Checkout — 2-Option Payment Rules</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Customers can pay the Minimum Advance (%) or Full Payment (100%). Partial payments stay pending until 100% balance is registered.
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
                  Default: 20%. Enforced automatically on checkout &amp; payment APIs.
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
      )}
    </PageContainer>
  );
}
