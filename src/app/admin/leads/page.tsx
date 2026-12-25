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
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [leadsPage, setLeadsPage] = useState(1);
  const LEADS_PAGE_SIZE = 10;
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const fetchLeads = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/v1/admin/leads?limit=100");
      const json = await res.json();
      const rows = Array.isArray(json.data)
        ? json.data
        : Array.isArray(json.data?.leads)
        ? json.data.leads
        : [];
      setLeads(rows);
    } catch (err) {
      console.error("Failed to load leads:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, []);

  const handleStatusChange = async (leadId: number, newStatus: string) => {
    setUpdatingId(leadId);
    try {
      const res = await fetch("/api/v1/admin/leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: leadId, status: newStatus }),
      });
      if (res.ok) {
        setLeads((prev) =>
          prev.map((l) => (l.id === leadId ? { ...l, status: newStatus } : l))
        );
      }
    } catch (err) {
      console.error("Failed to update lead status:", err);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteLead = async (leadId: number) => {
    if (!confirm("Delete this inquiry lead?")) return;
    setUpdatingId(leadId);
    try {
      const res = await fetch(`/api/v1/admin/leads?id=${leadId}`, { method: "DELETE" });
      if (res.ok) {
        setLeads((prev) => prev.filter((l) => l.id !== leadId));
      }
    } catch (err) {
      console.error("Failed to delete lead:", err);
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
                {pagedLeads.map((lead) => {
                  const cleanPhone = lead.phone.replace(/[^0-9]/g, "");
                  const waText = encodeURIComponent(
                    `Hi ${lead.name}, thank you for reaching out to PrimeRides regarding ${lead.subject || "a self-drive car rental"}. How may we assist you today?`
                  );
                  const waUrl = `https://wa.me/${cleanPhone.length === 10 ? "91" + cleanPhone : cleanPhone}?text=${waText}`;

                  return (
                    <div
                      key={lead.id}
                      className="admin-data-card p-4 sm:p-5 flex flex-col justify-between gap-3.5"
                    >
                      <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-full bg-[#fdf5dd] border border-[#e6cf8b] flex items-center justify-center text-xs font-black text-[#8d6910] shrink-0">
                            {lead.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-extrabold text-sm text-[#090e1a] truncate">
                              {lead.name}
                            </div>
                            <div className="text-[11px] text-[#8d6910] font-mono flex items-center gap-1 mt-0.5">
                              <Phone className="w-3 h-3 shrink-0" />
                              <a href={`tel:${lead.phone}`} className="hover:underline text-inherit">
                                {lead.phone}
                              </a>
                            </div>
                            {lead.email && (
                              <div className="text-[11px] text-slate-500 flex items-center gap-1 truncate">
                                <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className="truncate">{lead.email}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-[11px] text-slate-500 font-mono block mb-1">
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

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Inquiry Subject
                          </span>
                          <div className="flex items-center gap-1.5 font-bold text-[#090e1a] mt-0.5">
                            <InquiryIcon className="w-3.5 h-3.5 text-[#c59b27] shrink-0" />
                            <span>{lead.subject || "General Inquiry"}</span>
                          </div>
                        </div>

                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Source / Channel
                          </span>
                          <div className="flex items-center gap-1.5 font-semibold text-slate-700 capitalize mt-0.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{(lead.source || "website").replace(/_/g, " ")}</span>
                          </div>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50/75 border border-slate-100 text-xs text-slate-600">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                          Message / Note
                        </span>
                        <p className="mb-0 leading-relaxed">{lead.message || "—"}</p>
                      </div>

                      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-end gap-2">
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-full bg-[#25D366]/10 text-[#128C7E] border border-[#25D366]/30 hover:bg-[#25D366]/20 transition-colors text-decoration-none"
                          title="Open WhatsApp chat with customer"
                        >
                          <MessageSquareText className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                        <button
                          type="button"
                          disabled={updatingId === lead.id}
                          onClick={() => handleDeleteLead(lead.id)}
                          className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
                          title="Delete Lead"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
