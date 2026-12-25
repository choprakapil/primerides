"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  PhoneCall,
  ExternalLink,
  Save,
  CheckCircle2,
  MapPin,
  Mail,
  MessageSquareText,
  AlertCircle,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import {
  AdminCard,
  AdminButton,
  AdminIconPicker,
  PageContainer,
  PageHeader,
} from "@/components/admin/ui";
import { ContactConfig, ContactOfficeItem, DEFAULT_CONTACT_CONFIG } from "@/types/siteSettings";

export default function AdminCmsContactPage() {
  const [contactData, setContactData] = useState<ContactConfig>(DEFAULT_CONTACT_CONFIG);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/v1/admin/cms/contact")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.data) {
          setContactData({
            ...DEFAULT_CONTACT_CONFIG,
            ...json.data,
            offices: Array.isArray(json.data.offices)
              ? json.data.offices
              : DEFAULT_CONTACT_CONFIG.offices,
          });
        }
      })
      .catch((err) => console.error("Failed to load contact config:", err))
      .finally(() => setIsLoading(false));
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    setIsSaved(false);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/v1/admin/cms/contact", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(contactData),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save contact configuration");

      if (json.data) setContactData(json.data);
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to save contact details.");
    } finally {
      setIsSaving(false);
    }
  };

  const offices = contactData.offices || [];

  const updateOffice = (idx: number, patch: Partial<ContactOfficeItem>) => {
    const next = [...offices];
    next[idx] = { ...next[idx], ...patch };
    setContactData({ ...contactData, offices: next });
  };

  const moveOffice = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= offices.length) return;
    const next = [...offices];
    [next[idx], next[target]] = [next[target], next[idx]];
    setContactData({ ...contactData, offices: next });
  };

  const addOffice = () => {
    setContactData({
      ...contactData,
      offices: [
        ...offices,
        {
          id: `office-${Date.now()}`,
          title: "New Office / Hub",
          address: "Enter complete office or terminal valet address...",
          phones: [""],
          icon: "MapPin",
        },
      ],
    });
  };

  const removeOffice = (idx: number) => {
    setContactData({
      ...contactData,
      offices: offices.filter((_, i) => i !== idx),
    });
  };

  return (
    <PageContainer>
      <PageHeader
        eyebrow="CMS & Content"
        title="Contact Us Page Management"
        description="Manage concierge phone numbers, WhatsApp, emails, office address CRUD entries, icons, and quick inquiry copy on /contact."
        icon={<PhoneCall className="w-5 h-5 text-[#c59b27]" />}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/contact"
              target="_blank"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg border border-slate-200 text-slate-700 bg-white hover:bg-slate-50"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open /contact</span>
            </Link>
            <Link
              href="/admin/leads"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg border border-orange-200 text-orange-700 bg-orange-50 hover:bg-orange-100"
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              <span>View Inquiries</span>
            </Link>
            <AdminButton
              onClick={handleSave}
              disabled={isSaving}
              className="inline-flex items-center gap-2 bg-[#c59b27] hover:bg-[#b0871e] text-white px-4 py-2 text-xs font-bold rounded-lg shadow-sm"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? "Saving..." : "Save Contact Page"}</span>
            </AdminButton>
          </div>
        }
      />

      {isSaved && (
        <div className="mb-5 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-3 text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <strong>Contact Page Saved!</strong> All phone, email, office addresses, and icons updated live.
        </div>
      )}

      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-3 text-sm">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {isLoading ? (
        <div className="py-16 text-center text-sm text-slate-500">Loading Contact Configuration...</div>
      ) : (
        <div className="space-y-6">
          {/* Headline & Intro Section */}
          <AdminCard className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Contact Intro Section &amp; Icons</h2>
                <p className="text-xs text-slate-500">
                  Page Banner Title &amp; Breadcrumb for <code>/contact</code> are managed under{" "}
                  <Link href="/admin/cms/seo" className="text-[#c59b27] font-bold hover:underline">
                    Page SEO &amp; Meta Tags
                  </Link>.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Eyebrow Tag</label>
                <input
                  type="text"
                  value={contactData.eyebrow}
                  onChange={(e) => setContactData({ ...contactData, eyebrow: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <AdminIconPicker
                label="Eyebrow Icon"
                value={contactData.eyebrowIcon || "Headphones"}
                onChange={(val) => setContactData({ ...contactData, eyebrowIcon: val })}
              />
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-xs font-bold text-slate-700">Section Headline</label>
                <input
                  type="text"
                  value={contactData.title}
                  onChange={(e) => setContactData({ ...contactData, title: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-xs font-bold text-slate-700">Section Subtitle</label>
                <textarea
                  rows={2}
                  value={contactData.subtitle}
                  onChange={(e) => setContactData({ ...contactData, subtitle: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </AdminCard>

          {/* Direct Channels + Custom Icons */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <AdminCard className="p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
                <PhoneCall className="w-4 h-4 text-[#c59b27]" />
                <h3 className="font-bold text-sm text-slate-900">Hotline &amp; WhatsApp Cards</h3>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Primary 24/7 Hotline Number</label>
                <input
                  type="text"
                  value={contactData.phone}
                  onChange={(e) => setContactData({ ...contactData, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <AdminIconPicker
                label="Hotline Card Icon"
                value={contactData.phoneIcon || "PhoneCall"}
                onChange={(val) => setContactData({ ...contactData, phoneIcon: val })}
              />
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <label className="text-xs font-bold text-slate-700">WhatsApp Concierge Number</label>
                <input
                  type="text"
                  value={contactData.whatsapp}
                  onChange={(e) => setContactData({ ...contactData, whatsapp: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <AdminIconPicker
                label="WhatsApp Card Icon"
                value={contactData.whatsappIcon || "fa-brands fa-whatsapp"}
                onChange={(val) => setContactData({ ...contactData, whatsappIcon: val })}
              />
            </AdminCard>

            <AdminCard className="p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
                <Mail className="w-4 h-4 text-[#c59b27]" />
                <h3 className="font-bold text-sm text-slate-900">Email Desk &amp; Form Button</h3>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Primary Contact Email</label>
                <input
                  type="email"
                  value={contactData.email}
                  onChange={(e) => setContactData({ ...contactData, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Bookings / Support Email</label>
                <input
                  type="email"
                  value={contactData.supportEmail}
                  onChange={(e) => setContactData({ ...contactData, supportEmail: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <AdminIconPicker
                label="Email Card Icon"
                value={contactData.emailIcon || "Mail"}
                onChange={(val) => setContactData({ ...contactData, emailIcon: val })}
              />
            </AdminCard>
          </div>

          {/* Office Addresses Full CRUD */}
          <AdminCard className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#c59b27]" />
                  <span>Office Addresses &amp; Valet Hubs ({offices.length})</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Add, edit, reorder, or remove office addresses shown inside the dark hubs box and pickup dropdown on /contact.
                </p>
              </div>
              <AdminButton type="button" variant="secondary" size="sm" onClick={addOffice}>
                <Plus className="w-3.5 h-3.5" />
                <span>Add Office Address</span>
              </AdminButton>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-2 border-b border-slate-100">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Office Card Heading</label>
                <input
                  type="text"
                  value={contactData.hubsHeading || "Our Office Addresses & Valet Hubs"}
                  onChange={(e) => setContactData({ ...contactData, hubsHeading: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <AdminIconPicker
                label="Office Card Header Icon"
                value={contactData.hubsCardIcon || "Building2"}
                onChange={(val) => setContactData({ ...contactData, hubsCardIcon: val })}
              />
            </div>

            {offices.length === 0 ? (
              <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-500">
                No office addresses added yet. Click <strong>Add Office Address</strong> to create one.
              </div>
            ) : (
              <div className="space-y-3">
                {offices.map((office, idx) => (
                  <div
                    key={office.id || idx}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Office #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveOffice(idx, -1)}
                          className="p-1.5 rounded bg-white border border-slate-200 text-slate-600 disabled:opacity-40"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === offices.length - 1}
                          onClick={() => moveOffice(idx, 1)}
                          className="p-1.5 rounded bg-white border border-slate-200 text-slate-600 disabled:opacity-40"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeOffice(idx)}
                          className="p-1.5 rounded bg-white border border-rose-200 text-rose-600 hover:bg-rose-50"
                          title="Delete Office"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Office / Hub Title
                        </label>
                        <input
                          type="text"
                          value={office.title}
                          onChange={(e) => updateOffice(idx, { title: e.target.value })}
                          className="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <AdminIconPicker
                        label="Office Icon"
                        value={office.icon || "MapPin"}
                        onChange={(val) => updateOffice(idx, { icon: val })}
                      />
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Full Street / Airport Address
                        </label>
                        <textarea
                          rows={2}
                          value={office.address}
                          onChange={(e) => updateOffice(idx, { address: e.target.value })}
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>

                      {/* Clickable Mobile Numbers CRUD */}
                      <div className="md:col-span-2 pt-2 border-t border-slate-200/80 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="block text-[11px] font-bold text-slate-700 mb-0">
                            Clickable Mobile Numbers ({(office.phones || []).length})
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              updateOffice(idx, { phones: [...(office.phones || []), ""] })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[#9a7514] text-[11px] font-bold hover:bg-amber-100 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Mobile Number</span>
                          </button>
                        </div>

                        {(office.phones || []).length === 0 ? (
                          <p className="text-[11px] text-slate-500 mb-0">
                            No separate clickable phone pills added yet. Click &quot;Add Mobile Number&quot; to attach clickable tel: buttons.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(office.phones || []).map((ph, pIdx) => (
                              <div key={pIdx} className="flex items-center gap-1.5">
                                <input
                                  type="tel"
                                  value={ph}
                                  placeholder="e.g. +91 88000 03301"
                                  onChange={(e) => {
                                    const nextPhones = [...(office.phones || [])];
                                    nextPhones[pIdx] = e.target.value;
                                    updateOffice(idx, { phones: nextPhones });
                                  }}
                                  className="flex-1 px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextPhones = (office.phones || []).filter((_, i) => i !== pIdx);
                                    updateOffice(idx, { phones: nextPhones });
                                  }}
                                  className="p-1.5 rounded bg-white border border-rose-200 text-rose-600 hover:bg-rose-50"
                                  title="Remove Phone"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </AdminCard>

          {/* Inquiry Form Copy & CTA Button */}
          <AdminCard className="p-5 sm:p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="font-bold text-sm text-slate-900">Quick Inquiry Form Headings &amp; CTA Button</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Form Title</label>
                <input
                  type="text"
                  value={contactData.formTitle || "Quick Rental Inquiry"}
                  onChange={(e) => setContactData({ ...contactData, formTitle: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Submit Button Label</label>
                <input
                  type="text"
                  value={contactData.submitButtonText || "Send Inquiry on WhatsApp"}
                  onChange={(e) => setContactData({ ...contactData, submitButtonText: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <label className="text-xs font-bold text-slate-700">Form Subtitle</label>
                <input
                  type="text"
                  value={contactData.formSubtitle || ""}
                  onChange={(e) => setContactData({ ...contactData, formSubtitle: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <AdminIconPicker
                label="Submit Button Icon"
                value={contactData.submitIcon || "fa-brands fa-whatsapp"}
                onChange={(val) => setContactData({ ...contactData, submitIcon: val })}
              />
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Footer Note Below Submit</label>
                <input
                  type="text"
                  value={contactData.formFooterNote || ""}
                  onChange={(e) => setContactData({ ...contactData, formFooterNote: e.target.value })}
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
