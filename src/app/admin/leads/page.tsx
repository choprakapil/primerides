"use client";

import React, { useState, useEffect } from "react";
import {
  MessageSquareText,
  Search,
  Phone,
  Calendar,
  MapPin,
  Mail,
  MessageSquareText as InquiryIcon,
  User,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  AdminCard,
  AdminButton,
  AdminEmptyState,
  AdminPagination,
  PageContainer,
  PageHeader,
} from "@/components/admin/ui";

interface ContactLead {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  subject: string | null;
  message: string;
  source: string | null;
  status: string;
  created_at: string;
}

export default function AdminLeadsPage() {
  const [leads, setLeads] = useState<ContactLead[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [leadsPage, setLeadsPage] = useState(1);
  const LEADS_PAGE_SIZE = 10;
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const fetchLeads = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/v1/admin/leads?limit=100");
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Unable to load leads (HTTP ${res.status})`);
      }
      const rows = Array.isArray(json.data)
        ? json.data
        : Array.isArray(json.data?.leads)
        ? json.data.leads
        : [];
      setLeads(rows);
    } catch (err: any) {
      setLoadError(err.message || "Failed to load inquiries.");
      setLeads([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, []);

  const handleStatusChange = async (leadId: number, newStatus: string) => {
    setUpdatingId(leadId);
    setActionError(null);
    try {
      const res = await fetch("/api/v1/admin/leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: leadId, status: newStatus }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update lead status.");
      }
      setLeads((prev) =>
        prev.map((l) => (l.id === leadId ? { ...l, status: newStatus } : l))
      );
    } catch (err: any) {
      setActionError(err.message || "Failed to update lead status.");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteLead = async (leadId: number) => {
    if (!confirm("Delete this inquiry lead?")) return;
    setUpdatingId(leadId);
    setActionError(null);
    try {
      const res = await fetch(`/api/v1/admin/leads?id=${leadId}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete lead.");
      }
      setLeads((prev) => prev.filter((l) => l.id !== leadId));
    } catch (err: any) {
      setActionError(err.message || "Failed to delete lead.");
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredLeads = leads.filter((l) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      l.name.toLowerCase().includes(q) ||
      l.phone.includes(searchQuery) ||
      (l.email && l.email.toLowerCase().includes(q)) ||
      (l.subject && l.subject.toLowerCase().includes(q)) ||
      (l.source && l.source.toLowerCase().includes(q)) ||
      (l.message && l.message.toLowerCase().includes(q));

    const matchesStatus =
      selectedStatus === "all" || l.status.toLowerCase() === selectedStatus.toLowerCase();

    return matchesSearch && matchesStatus;
  });

  const countNew = leads.filter((l) => l.status === "new").length;
  const countContacted = leads.filter((l) => l.status === "contacted").length;
  const countConverted = leads.filter((l) => l.status === "converted").length;

  return (
    <PageContainer>
      <PageHeader
        eyebrow="CRM Operations"
        title="Customer Inquiries & Leads"
        description="Review inbound website booking inquiries, callback requests, and outstation inquiries submitted from /contact and vehicle spotlight."
        icon={<MessageSquareText className="w-5 h-5 text-orange-600" />}
        actions={
          <AdminButton
            onClick={fetchLeads}
            disabled={isLoading}
            variant="secondary"
            className="inline-flex items-center gap-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Refresh Leads</span>
          </AdminButton>
        }
      />

      {/* Error Banner */}
      {(loadError || actionError) && (
        <div className="mb-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{loadError || actionError}</span>
          <AdminButton variant="secondary" size="sm" onClick={fetchLeads}>
            Retry
          </AdminButton>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <AdminCard className="p-4 bg-white border border-[#e8edf2] rounded-xl">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Total Inquiries</span>
          <span className="text-2xl font-extrabold text-slate-900 mt-1 block">{leads.length}</span>
        </AdminCard>

        <AdminCard className="p-4 bg-white border border-amber-200 rounded-xl bg-amber-50/30">
          <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider block">New / Uncontacted</span>
          <span className="text-2xl font-extrabold text-amber-900 mt-1 block">{countNew}</span>
        </AdminCard>

        <AdminCard className="p-4 bg-white border border-sky-200 rounded-xl bg-sky-50/30">
          <span className="text-[11px] font-bold text-sky-700 uppercase tracking-wider block">In Discussion</span>
          <span className="text-2xl font-extrabold text-sky-900 mt-1 block">{countContacted}</span>
        </AdminCard>

        <AdminCard className="p-4 bg-white border border-emerald-200 rounded-xl bg-emerald-50/30">
          <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block">Converted to Booking</span>
          <span className="text-2xl font-extrabold text-emerald-900 mt-1 block">{countConverted}</span>
        </AdminCard>
      </div>

      {/* Search & Filter Bar */}
      <div className="admin-filter-shell mb-5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="admin-pill-bar admin-pill-bar--sm" role="tablist" aria-label="Filter leads by status">
          {[
            { key: "all", label: "All Inquiries", count: leads.length },
            { key: "new", label: "New", count: countNew },
            { key: "contacted", label: "Contacted", count: countContacted },
            { key: "converted", label: "Converted", count: countConverted },
            { key: "closed", label: "Closed" },
          ].map((tab) => {
            const isSelected = selectedStatus === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setSelectedStatus(tab.key);
                  setLeadsPage(1);
                }}
                className={`admin-pill-btn ${isSelected ? "active" : ""}`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === "number" && (
                  <span className="admin-pill-count">{tab.count}</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by customer name, phone, car..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setLeadsPage(1);
            }}
            className="w-full h-9 pl-8 pr-4 text-xs font-medium border border-slate-200 rounded-xl outline-none focus:border-[#c59b27] bg-slate-50 focus:bg-white"
          />
        </div>
      </div>

      {/* Inquiries Cards Grid */}
      {filteredLeads.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#e8edf2] p-10 text-center">
          <AdminEmptyState
            title={isLoading ? "Loading customer inquiries..." : "No Inquiries Found"}
            description="No customer inquiries match your active search or status filter."
          />
        </div>
      ) : (
        (() => {
          const totalPages = Math.max(1, Math.ceil(filteredLeads.length / LEADS_PAGE_SIZE));
          const safePage = Math.min(leadsPage, totalPages);
          const pagedLeads = filteredLeads.slice(
            (safePage - 1) * LEADS_PAGE_SIZE,
            safePage * LEADS_PAGE_SIZE
          );

          return (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {pagedLeads.map((lead, idx) => {
                  const serialNo = (safePage - 1) * LEADS_PAGE_SIZE + idx + 1;
                  const cleanPhone = lead.phone.replace(/[^0-9]/g, "");
                  const waText = encodeURIComponent(
                    `Hi ${lead.name}, thank you for reaching out to PrimeRides regarding ${lead.subject || "a self-drive car rental"}. How may we assist you today?`
                  );
                  const waUrl = `https://wa.me/${cleanPhone.length === 10 ? "91" + cleanPhone : cleanPhone}?text=${waText}`;

                  return (
                    <div
                      key={lead.id}
                      className="admin-data-card overflow-hidden flex flex-col justify-between"
                    >
                      {/* Header Strip */}
                      <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#fffdf7] to-slate-50/70 border-b border-slate-100 flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-full bg-[#090e1a] border border-[#c59b27]/60 flex items-center justify-center text-xs font-black text-[#f7d58b] shrink-0">
                            {lead.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#fdf5dd] text-[#78550d] border border-[#e6cf8b] font-mono text-[10px] font-bold">
                                #{String(serialNo).padStart(2, "0")}
                              </span>
                              <span className="font-extrabold text-sm text-[#090e1a] truncate">
                                {lead.name}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#8d6910] font-mono flex items-center gap-2 mt-0.5 flex-wrap">
                              <a href={`tel:${lead.phone}`} className="inline-flex items-center gap-1 hover:underline text-inherit">
                                <Phone className="w-3 h-3 shrink-0" />
                                <span>{lead.phone}</span>
                              </a>
                              {lead.email && (
                                <span className="inline-flex items-center gap-1 text-slate-500 truncate max-w-[200px]">
                                  <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span className="truncate">{lead.email}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-[10.5px] text-slate-500 font-mono flex items-center justify-end gap-1 mb-1">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            {new Date(lead.created_at).toLocaleDateString("en-IN", {
                              day: "2-digit",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                          <select
                            value={lead.status}
                            disabled={updatingId === lead.id}
                            onChange={(e) => handleStatusChange(lead.id, e.target.value)}
                            className={`text-[11px] font-bold px-2.5 py-1 rounded-full border outline-none cursor-pointer ${
                              lead.status === "new"
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : lead.status === "contacted"
                                ? "bg-sky-50 text-sky-800 border-sky-200"
                                : lead.status === "converted"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-slate-100 text-slate-700 border-[#e8edf2]"
                            }`}
                          >
                            <option value="new">New</option>
                            <option value="contacted">Contacted</option>
                            <option value="converted">Converted</option>
                            <option value="closed">Closed</option>
                          </select>
                        </div>
                      </div>

                      {/* Card Body */}
                      <div className="p-4 sm:p-5 space-y-3 flex-1 flex flex-col justify-between">
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-[#78550d] border border-amber-200/80 font-bold">
                              <InquiryIcon className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                              <span>{lead.subject || "General Inquiry"}</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-semibold capitalize">
                              <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
                              <span>{(lead.source || "website").replace(/_/g, " ")}</span>
                            </span>
                          </div>

                          <div className="p-3 rounded-xl bg-slate-50 border-l-4 border-[#c59b27] text-xs text-slate-700 leading-relaxed">
                            {lead.message || "No detailed inquiry note provided."}
                          </div>
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                          <a
                            href={`tel:${lead.phone}`}
                            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white hover:bg-slate-50 text-[#090e1a] border border-slate-200 hover:border-[#c59b27] text-xs font-bold text-decoration-none transition-all"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#8d6910]" />
                            <span>Call</span>
                          </a>

                          <div className="flex items-center gap-1.5">
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-700 transition-colors text-decoration-none"
                              title="Open WhatsApp chat with customer"
                            >
                              <MessageSquareText className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                            <button
                              type="button"
                              disabled={updatingId === lead.id}
                              onClick={() => handleDeleteLead(lead.id)}
                              className="h-8 w-8 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
                              title="Delete Lead"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <AdminPagination
                currentPage={safePage}
                totalItems={filteredLeads.length}
                pageSize={LEADS_PAGE_SIZE}
                onPageChange={setLeadsPage}
                itemLabel="inquiries"
              />
            </>
          );
        })()
      )}
    </PageContainer>
  );
}
