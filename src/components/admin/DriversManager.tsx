"use client";

import React, { useMemo, useState } from "react";
import {
  IdCard,
  Phone,
  Mail,
  Plus,
  Edit2,
  Trash2,
  Search,
  CheckCircle2,
  Clock,
  Star,
  AlertCircle,
  UserCheck,
  UserX,
  RefreshCw,
} from "lucide-react";
import {
  PageContainer,
  PageHeader,
  AdminButton,
  AdminModal,
  AdminEmptyState,
  AdminInput,
} from "@/components/admin/ui";

export interface DriverItem {
  id: number;
  name: string;
  phone: string;
  email?: string | null;
  license_number: string;
  is_available: boolean;
  is_active: boolean;
  rating: number;
  active_bookings_count: number;
  created_at: string;
  updated_at: string;
}

interface DriversManagerProps {
  initialDrivers: DriverItem[];
  canManage: boolean;
}

export default function DriversManager({ initialDrivers, canManage }: DriversManagerProps) {
  const [drivers, setDrivers] = useState<DriverItem[]>(initialDrivers);
  const [searchQuery, setSearchQuery] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState<"all" | "available" | "unavailable" | "inactive">("all");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState<DriverItem | null>(null);
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formLicense, setFormLicense] = useState("");
  const [formIsAvailable, setFormIsAvailable] = useState(true);
  const [formIsActive, setFormIsActive] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const refreshDrivers = async () => {
    setIsRefreshing(true);
    setBannerError(null);
    try {
      const res = await fetch("/api/v1/admin/drivers");
      const json = await res.json();
      if (json.success && Array.isArray(json.data?.drivers)) {
        setDrivers(json.data.drivers);
      }
    } catch {
      setBannerError("Unable to refresh driver list.");
    } finally {
      setIsRefreshing(false);
    }
  };

  const openAddModal = () => {
    setEditingDriver(null);
    setFormName("");
    setFormPhone("");
    setFormEmail("");
    setFormLicense("");
    setFormIsAvailable(true);
    setFormIsActive(true);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (d: DriverItem) => {
    setEditingDriver(d);
    setFormName(d.name);
    setFormPhone(d.phone);
    setFormEmail(d.email || "");
    setFormLicense(d.license_number);
    setFormIsAvailable(d.is_available);
    setFormIsActive(d.is_active);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFormError(null);

    try {
      const url = editingDriver
        ? `/api/v1/admin/drivers/${editingDriver.id}`
        : "/api/v1/admin/drivers";
      const method = editingDriver ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formName.trim(),
          phone: formPhone.trim(),
          email: formEmail.trim() || null,
          license_number: formLicense.trim().toUpperCase(),
          is_available: formIsAvailable,
          is_active: formIsActive,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFormError(json.error || "Failed to save driver details.");
        setIsSubmitting(false);
        return;
      }

      if (editingDriver) {
        setDrivers((prev) =>
          prev.map((d) => (d.id === editingDriver.id ? json.data : d))
        );
      } else {
        setDrivers((prev) => [json.data, ...prev]);
      }

      setIsModalOpen(false);
    } catch (err: any) {
      setFormError(err.message || "Network error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleAvailability = async (d: DriverItem) => {
    if (!canManage) return;
    setTogglingId(d.id);
    setBannerError(null);
    try {
      const res = await fetch(`/api/v1/admin/drivers/${d.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_available: !d.is_available }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBannerError(json.error || "Failed to update availability.");
        return;
      }
      setDrivers((prev) => prev.map((item) => (item.id === d.id ? json.data : item)));
    } catch {
      setBannerError("Network error while updating driver availability.");
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (d: DriverItem) => {
    if (!canManage) return;
    if (!confirm(`Remove chauffeur "${d.name}" from the active roster?`)) {
      return;
    }
    setBannerError(null);
    try {
      const res = await fetch(`/api/v1/admin/drivers/${d.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBannerError(json.error || "Unable to remove driver.");
        return;
      }
      setDrivers((prev) => prev.filter((item) => item.id !== d.id));
    } catch {
      setBannerError("Network error while removing driver.");
    }
  };

  const filteredDrivers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return drivers.filter((d) => {
      if (availabilityFilter === "available" && (!d.is_active || !d.is_available)) return false;
      if (availabilityFilter === "unavailable" && (!d.is_active || d.is_available)) return false;
      if (availabilityFilter === "inactive" && d.is_active) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.phone.toLowerCase().includes(q) ||
        d.license_number.toLowerCase().includes(q) ||
        (d.email || "").toLowerCase().includes(q)
      );
    });
  }, [drivers, searchQuery, availabilityFilter]);

  const stats = useMemo(
    () => ({
      total: drivers.length,
      available: drivers.filter((d) => d.is_active && d.is_available).length,
      active: drivers.filter((d) => d.is_active).length,
      assigned: drivers.reduce((sum, d) => sum + (d.active_bookings_count || 0), 0),
    }),
    [drivers]
  );

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Fleet Operations & Dispatch"
        title="Chauffeurs & Drivers Roster"
        description="Manage verified drivers, commercial licenses, live availability status, and reservation assignments."
        icon={<IdCard className="w-5 h-5 text-amber-700" />}
        actions={
          <div className="flex items-center gap-2">
            <AdminButton
              variant="secondary"
              size="sm"
              onClick={refreshDrivers}
              isLoading={isRefreshing}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Refresh
            </AdminButton>
            {canManage && (
              <AdminButton
                variant="primary"
                size="sm"
                onClick={openAddModal}
                icon={<Plus className="w-4 h-4" />}
              >
                Add Chauffeur
              </AdminButton>
            )}
          </div>
        }
      />

      {bannerError && (
        <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{bannerError}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            className="text-rose-600 hover:text-rose-900 text-xs font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Total Drivers
          </span>
          <span className="text-2xl font-black text-[#1c274c] font-heading mt-1 block">
            {stats.total}
          </span>
        </div>
        <div className="p-3.5 rounded-2xl bg-white border border-emerald-200/80 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
            Available Now
          </span>
          <span className="text-2xl font-black text-emerald-700 font-heading mt-1 block">
            {stats.available}
          </span>
        </div>
        <div className="p-3.5 rounded-2xl bg-white border border-amber-200/80 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 block">
            Active Roster
          </span>
          <span className="text-2xl font-black text-amber-800 font-heading mt-1 block">
            {stats.active}
          </span>
        </div>
        <div className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
            Assigned Trips
          </span>
          <span className="text-2xl font-black text-[#1c274c] font-heading mt-1 block">
            {stats.assigned}
          </span>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, phone, email, or DL number..."
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-300 text-xs text-slate-800 focus:border-[#c59b27] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "all", label: "All" },
              { key: "available", label: "Available" },
              { key: "unavailable", label: "Busy / Off-Duty" },
              { key: "inactive", label: "Inactive" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setAvailabilityFilter(tab.key)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                availabilityFilter === tab.key
                  ? "bg-[#1c274c] text-[#f7d58b] border-[#1c274c]"
                  : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filteredDrivers.length === 0 ? (
        <AdminEmptyState
          icon={<IdCard className="w-8 h-8 text-amber-600" />}
          title="No Chauffeurs Found"
          description={
            drivers.length === 0
              ? "Add your verified chauffeurs so operations staff can dispatch them to Chauffeur-Driven bookings."
              : "No drivers match the current search or availability filter."
          }
          action={
            canManage && drivers.length === 0 ? (
              <AdminButton variant="primary" size="sm" onClick={openAddModal} icon={<Plus className="w-4 h-4" />}>
                Add First Chauffeur
              </AdminButton>
            ) : undefined
          }
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Chauffeur</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">License No.</th>
                  <th className="py-3 px-4">Status &amp; Availability</th>
                  <th className="py-3 px-4">Trips</th>
                  {canManage && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredDrivers.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-[#1c274c]">{d.name}</div>
                      <div className="flex items-center gap-1 text-[11px] text-amber-700 font-semibold mt-0.5">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                        <span>{d.rating.toFixed(1)}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 text-slate-700 font-mono text-[11.5px]">
                        <Phone className="w-3 h-3 text-slate-400" />
                        <span>{d.phone}</span>
                      </div>
                      {d.email && (
                        <div className="flex items-center gap-1.5 text-slate-500 text-[11px] mt-0.5">
                          <Mail className="w-3 h-3 text-slate-400" />
                          <span>{d.email}</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-700">
                      {d.license_number}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!d.is_active ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-slate-100 text-slate-600 border border-slate-300">
                            <UserX className="w-3 h-3" />
                            Inactive
                          </span>
                        ) : d.is_available ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            Available
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <Clock className="w-3 h-3" />
                            Off-Duty / Busy
                          </span>
                        )}

                        {canManage && d.is_active && (
                          <button
                            type="button"
                            disabled={togglingId === d.id}
                            onClick={() => handleToggleAvailability(d)}
                            className="px-2 py-0.5 rounded-lg text-[10px] font-bold border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer disabled:opacity-50"
                          >
                            {togglingId === d.id
                              ? "..."
                              : d.is_available
                              ? "Mark Busy"
                              : "Mark Available"}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-700">
                      {d.active_bookings_count} active
                    </td>
                    {canManage && (
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <AdminButton
                            variant="secondary"
                            size="sm"
                            onClick={() => openEditModal(d)}
                            icon={<Edit2 className="w-3 h-3" />}
                          >
                            Edit
                          </AdminButton>
                          <AdminButton
                            variant="danger"
                            size="sm"
                            onClick={() => handleDelete(d)}
                            icon={<Trash2 className="w-3 h-3" />}
                          >
                            Remove
                          </AdminButton>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {filteredDrivers.map((d) => (
              <div key={d.id} className="p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-[#1c274c] text-sm">{d.name}</div>
                    <div className="font-mono text-[11px] text-slate-600 mt-0.5">{d.phone}</div>
                    <div className="font-mono text-[11px] text-slate-500 mt-0.5">DL: {d.license_number}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      !d.is_active
                        ? "bg-slate-100 text-slate-600 border-slate-300"
                        : d.is_available
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-amber-50 text-amber-800 border-amber-200"
                    }`}
                  >
                    {!d.is_active ? "Inactive" : d.is_available ? "Available" : "Busy"}
                  </span>
                </div>
                {canManage && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {d.is_active && (
                      <AdminButton
                        variant="secondary"
                        size="sm"
                        disabled={togglingId === d.id}
                        onClick={() => handleToggleAvailability(d)}
                      >
                        {d.is_available ? "Mark Busy" : "Mark Available"}
                      </AdminButton>
                    )}
                    <AdminButton variant="secondary" size="sm" onClick={() => openEditModal(d)}>
                      Edit
                    </AdminButton>
                    <AdminButton variant="danger" size="sm" onClick={() => handleDelete(d)}>
                      Remove
                    </AdminButton>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add / Edit Chauffeur Modal */}
      <AdminModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingDriver ? `Edit Chauffeur — ${editingDriver.name}` : "Register New Chauffeur"}
        subtitle="Verified commercial drivers eligible for Chauffeur-Driven luxury bookings."
        footer={
          <div className="flex justify-end gap-2 w-full">
            <AdminButton type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </AdminButton>
            <AdminButton type="submit" form="driver-roster-form" variant="primary" isLoading={isSubmitting} icon={<UserCheck className="w-4 h-4" />}>
              {editingDriver ? "Save Changes" : "Register Chauffeur"}
            </AdminButton>
          </div>
        }
      >
        <form id="driver-roster-form" onSubmit={handleSubmit} className="space-y-3.5">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
              {formError}
            </div>
          )}

          <AdminInput
            label="Full Name *"
            required
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            placeholder="e.g. Rajesh Kumar"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AdminInput
              label="Mobile Number *"
              required
              value={formPhone}
              onChange={(e) => setFormPhone(e.target.value)}
              placeholder="+91 98765 43210"
            />
            <AdminInput
              label="Driving License Number *"
              required
              value={formLicense}
              onChange={(e) => setFormLicense(e.target.value.toUpperCase())}
              placeholder="DL04 20190012345"
            />
          </div>

          <AdminInput
            label="Email Address (Optional)"
            type="email"
            value={formEmail}
            onChange={(e) => setFormEmail(e.target.value)}
            placeholder="driver@primerides.in"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer text-xs font-bold text-slate-800">
              <input
                type="checkbox"
                checked={formIsAvailable}
                onChange={(e) => setFormIsAvailable(e.target.checked)}
                className="w-4 h-4 text-[#c59b27] rounded"
              />
              <span>Available for Dispatch</span>
            </label>

            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer text-xs font-bold text-slate-800">
              <input
                type="checkbox"
                checked={formIsActive}
                onChange={(e) => setFormIsActive(e.target.checked)}
                className="w-4 h-4 text-[#c59b27] rounded"
              />
              <span>Active Roster Account</span>
            </label>
          </div>
        </form>
      </AdminModal>
    </PageContainer>
  );
}
