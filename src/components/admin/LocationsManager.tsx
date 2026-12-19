"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  MapPin,
  Building2,
  Car,
  CalendarCheck,
  Plus,
  Edit2,
  Trash2,
  RefreshCw,
  Search,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  ArrowUpRight,
  Compass,
  Eye,
} from "lucide-react";
import {
  PageContainer,
  PageHeader,
  AdminButton,
  AdminModal,
  AdminEmptyState,
  AdminInput,
  AdminTextarea,
} from "@/components/admin/ui";
import TrendArrowBadge from "./ui/TrendArrowBadge";

export interface LocationItem {
  id: number;
  city: string;
  name: string;
  slug: string;
  address?: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  _count: {
    cars: number;
    bookings: number;
  };
}

interface LocationsManagerProps {
  initialLocations: LocationItem[];
  stats: {
    totalHubs: number;
    activeHubs: number;
    totalVehiclesAssigned: number;
    totalReservations: number;
  };
  canManage?: boolean;
}

export default function LocationsManager({
  initialLocations,
  stats: initialStats,
  canManage = true,
}: LocationsManagerProps) {
  const [locations, setLocations] = useState<LocationItem[]>(initialLocations);
  const [stats, setStats] = useState(initialStats);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCity, setFilterCity] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(false);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<LocationItem | null>(null);
  const [formData, setFormData] = useState({
    city: "Delhi NCR",
    name: "",
    slug: "",
    address: "",
    sort_order: 0,
    is_active: true,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Delete State
  const [deletingItem, setDeletingItem] = useState<LocationItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Extract unique cities
  const uniqueCities = useMemo(() => {
    return Array.from(new Set(locations.map((l) => l.city))).filter(Boolean);
  }, [locations]);

  // Filtered Locations
  const filteredLocations = useMemo(() => {
    return locations.filter((loc) => {
      if (filterCity !== "all" && loc.city !== filterCity) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        loc.name.toLowerCase().includes(q) ||
        loc.city.toLowerCase().includes(q) ||
        loc.slug.toLowerCase().includes(q) ||
        (loc.address && loc.address.toLowerCase().includes(q))
      );
    });
  }, [locations, filterCity, searchQuery]);

  const refreshList = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/v1/admin/locations");
      const json = await res.json();
      if (json.success && json.data) {
        setLocations(json.data.locations || []);
        if (json.data.stats) setStats(json.data.stats);
      }
    } catch (err) {
      console.error("Failed to refresh locations:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenCreate = () => {
    if (!canManage) return;
    setEditingItem(null);
    setFormData({
      city: "Delhi NCR",
      name: "",
      slug: "",
      address: "",
      sort_order: locations.length,
      is_active: true,
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: LocationItem) => {
    if (!canManage) return;
    setEditingItem(item);
    setFormData({
      city: item.city,
      name: item.name,
      slug: item.slug,
      address: item.address || "",
      sort_order: item.sort_order,
      is_active: item.is_active,
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleToggleActive = async (item: LocationItem) => {
    if (!canManage) return;
    try {
      const newStatus = !item.is_active;
      const res = await fetch(`/api/v1/admin/locations/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: newStatus }),
      });
      const json = await res.json();
      if (json.success) {
        setLocations((prev) =>
          prev.map((l) => (l.id === item.id ? { ...l, is_active: newStatus } : l))
        );
        setStats((prev) => ({
          ...prev,
          activeHubs: newStatus ? prev.activeHubs + 1 : Math.max(0, prev.activeHubs - 1),
        }));
      }
    } catch (err) {
      console.error("Failed to toggle location status:", err);
    }
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.city.trim()) {
      setFormError("City and Hub Title are required.");
      return;
    }

    setIsSaving(true);
    setFormError(null);

    try {
      const url = editingItem
        ? `/api/v1/admin/locations/${editingItem.id}`
        : "/api/v1/admin/locations";
      const method = editingItem ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save rental hub.");
      }

      await refreshList();
      setIsModalOpen(false);
    } catch (err: any) {
      setFormError(err.message || "An unexpected error occurred.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSubmit = async () => {
    if (!deletingItem) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const res = await fetch(`/api/v1/admin/locations/${deletingItem.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to remove rental hub.");
      }

      await refreshList();
      setDeletingItem(null);
    } catch (err: any) {
      setDeleteError(err.message || "Error removing rental hub.");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Fleet & Operations"
        title="Rental Locations & Hubs"
        description="Manage regional delivery dispatch zones, airport handover centers, and vehicle inventory assignment points."
        icon={<MapPin className="w-5 h-5 text-emerald-600" />}
        actions={
          <div className="d-flex align-items-center gap-2">
            <AdminButton
              variant="white"
              onClick={refreshList}
              disabled={isLoading}
              icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-[#c59b27]" : ""}`} />}
            >
              Refresh
            </AdminButton>
            {canManage && (
              <AdminButton
                variant="primary"
                onClick={handleOpenCreate}
                icon={<Plus className="w-4 h-4" />}
              >
                Add New Hub
              </AdminButton>
            )}
          </div>
        }
      />

      {/* 4 Luxury Pastel KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {/* Total Hubs */}
        <div className="card border pastel-card pastel-card-lavender rounded-3xl overflow-hidden shadow-2xs">
          <div className="card-body p-4 flex flex-col justify-between h-full">
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
                <Building2 className="w-5 h-5" />
              </div>
              <TrendArrowBadge value={`${stats.totalHubs} Hubs`} period="network" pastelTheme="lavender" />
            </div>
            <div>
              <div className="text-slate-500 text-xs font-bold uppercase tracking-wider">
                Total Hubs
              </div>
              <div className="text-2xl font-black text-slate-900 mt-0.5">{stats.totalHubs}</div>
              <div className="text-[11.5px] text-slate-500 mt-1">
                Regional dispatch centers
              </div>
            </div>
          </div>
        </div>

        {/* Active Operations */}
        <div className="card border pastel-card pastel-card-mint rounded-3xl overflow-hidden shadow-2xs">
          <div className="card-body p-4 flex flex-col justify-between h-full">
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <TrendArrowBadge
                value={`${stats.totalHubs > 0 ? Math.round((stats.activeHubs / stats.totalHubs) * 100) : 0}% Live`}
                period="operational"
                pastelTheme="mint"
              />
            </div>
            <div>
              <div className="text-slate-500 text-xs font-bold uppercase tracking-wider">
                Active Operations
              </div>
              <div className="text-2xl font-black text-slate-900 mt-0.5">{stats.activeHubs}</div>
              <div className="text-[11.5px] text-slate-500 mt-1">
                Accepting reservations
              </div>
            </div>
          </div>
        </div>

        {/* Assigned Fleet */}
        <div className="card border pastel-card pastel-card-sky rounded-3xl overflow-hidden shadow-2xs">
          <div className="card-body p-4 flex flex-col justify-between h-full">
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center font-bold">
                <Car className="w-5 h-5" />
              </div>
              <TrendArrowBadge value={`${stats.totalVehiclesAssigned} Cars`} period="fleet" pastelTheme="sky" />
            </div>
            <div>
              <div className="text-slate-500 text-xs font-bold uppercase tracking-wider">
                Assigned Fleet
              </div>
              <div className="text-2xl font-black text-slate-900 mt-0.5">{stats.totalVehiclesAssigned} Cars</div>
              <div className="text-[11.5px] text-slate-500 mt-1">
                Scoped vehicles on ground
              </div>
            </div>
          </div>
        </div>

        {/* Total Bookings */}
        <div className="card border pastel-card pastel-card-peach rounded-3xl overflow-hidden shadow-2xs">
          <div className="card-body p-4 flex flex-col justify-between h-full">
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
                <CalendarCheck className="w-5 h-5" />
              </div>
              <TrendArrowBadge value={`${stats.totalReservations} Trips`} period="traffic" pastelTheme="peach" />
            </div>
            <div>
              <div className="text-slate-500 text-xs font-bold uppercase tracking-wider">
                Total Reservations
              </div>
              <div className="text-2xl font-black text-slate-900 mt-0.5">{stats.totalReservations}</div>
              <div className="text-[11.5px] text-slate-500 mt-1">
                Lifetime trips dispatched
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-3.5 mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="admin-pill-bar" role="tablist" aria-label="Filter hubs by city">
          <button
            type="button"
            role="tab"
            aria-selected={filterCity === "all"}
            onClick={() => setFilterCity("all")}
            className={`admin-pill-btn ${filterCity === "all" ? "active" : ""}`}
          >
            <span>All Cities</span>
            <span className="admin-pill-count">{locations.length}</span>
          </button>
          {uniqueCities.map((city) => {
            const cityCount = locations.filter((l) => l.city === city).length;
            const isSelected = filterCity === city;
            return (
              <button
                key={city}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setFilterCity(city)}
                className={`admin-pill-btn ${isSelected ? "active" : ""}`}
              >
                <MapPin className={`w-3.5 h-3.5 ${isSelected ? "text-[#f7d58b]" : "text-[#c59b27]"}`} />
                <span>{city}</span>
                <span className="admin-pill-count">{cityCount}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-auto sm:min-w-[280px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="admin-search-locations"
            name="admin-search-locations"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search hub, address, code..."
            aria-label="Search locations by hub, address, or code"
            className="w-full text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3.5 py-2 focus:bg-white focus:border-[#c59b27] focus:outline-none transition-all"
          />
        </div>
      </div>

      {/* Hub Cards Grid */}
      {filteredLocations.length === 0 ? (
        <AdminEmptyState
          icon={<MapPin className="w-8 h-8 text-slate-400" />}
          title="No rental hubs found"
          description="Create your first regional operations hub to assign fleet vehicles and enable city-specific reservations."
          action={
            canManage ? (
              <AdminButton variant="primary" onClick={handleOpenCreate} icon={<Plus className="w-4 h-4" />}>
                Add Rental Hub
              </AdminButton>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredLocations.map((hub) => {
            const isLucknow = (hub.city || hub.name || "").toLowerCase().includes("luck");
            const hubImg = `/assets/img/locations/${isLucknow ? "lucknow" : "delhi"}.jpg`;
            const highlightTag = isLucknow ? "Doorstep Delivery Hub" : "Airport Terminal 3 Hub";

            return (
              <div
                key={hub.id}
                className="group bg-white rounded-3xl border border-slate-200/90 shadow-sm hover:border-[#c59b27]/60 hover:shadow-lg transition-all duration-300 flex flex-col justify-between overflow-hidden relative"
              >
                {/* Top Landmark Image Banner */}
                <div className="relative h-48 w-full overflow-hidden bg-slate-900">
                  <img
                    src={hubImg}
                    alt={`${hub.name} Rental Hub`}
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent" />

                  {/* Tag Badge */}
                  <div className="absolute top-3.5 left-3.5 flex items-center gap-1.5 px-3 py-1 bg-black/60 backdrop-blur-md text-amber-300 border border-amber-400/30 rounded-full text-xs font-bold shadow-md">
                    <MapPin className="w-3.5 h-3.5 text-amber-400" />
                    <span>{highlightTag}</span>
                  </div>

                  {/* Active Status Badge */}
                  <button
                    type="button"
                    onClick={() => handleToggleActive(hub)}
                    title={hub.is_active ? "Click to deactivate this hub" : "Click to activate this hub"}
                    className={`absolute top-3.5 right-3.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold backdrop-blur-md shadow-md transition-all cursor-pointer ${
                      hub.is_active
                        ? "bg-emerald-950/80 text-emerald-300 border border-emerald-500/50 hover:bg-emerald-900"
                        : "bg-slate-900/80 text-slate-300 border border-slate-600 hover:bg-slate-800"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        hub.is_active ? "bg-emerald-400 animate-pulse" : "bg-slate-400"
                      }`}
                    />
                    <span>{hub.is_active ? "Operational" : "Disabled"}</span>
                  </button>

                  {/* Bottom Overlay Title on Image */}
                  <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between">
                    <div>
                      <h3
                        className="text-xl font-black !text-white hub-card-title drop-shadow tracking-tight mb-0.5"
                        style={{ color: "#ffffff" }}
                      >
                        {hub.name}
                      </h3>
                      <p className="text-xs font-medium !text-slate-200 hub-card-sub drop-shadow flex items-center gap-1.5 mb-0" style={{ color: "#e2e8f0" }}>
                        <span className="font-semibold !text-white hub-card-sub" style={{ color: "#ffffff" }}>{hub.city}</span>
                        <span className="!text-slate-300">•</span>
                        <span className="font-mono text-[11px] !text-amber-300" style={{ color: "#fcd34d" }}>/{hub.slug}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 px-2.5 py-1 bg-black/40 backdrop-blur-md rounded-lg !text-white text-xs font-bold border border-white/20 shadow-sm" style={{ color: "#ffffff" }}>
                      <Car className="w-3.5 h-3.5 text-amber-300" />
                      <span>{hub._count.cars} Fleet</span>
                    </div>
                  </div>
                </div>

                {/* Hub Details Body */}
                <div className="p-5 flex flex-col flex-1">
                  {/* Hub Address */}
                  <div className="flex items-start gap-2.5 text-xs text-slate-700 bg-slate-50/90 rounded-2xl p-3 border border-slate-200/80 mb-3">
                    <Compass className="w-4 h-4 text-[#c59b27] shrink-0 mt-0.5" />
                    <span className="leading-relaxed font-medium">
                      {hub.address || "Address details not yet specified for this pickup location."}
                    </span>
                  </div>

                  {/* 2-Column Metrics */}
                  <div className="grid grid-cols-2 gap-3 mt-auto pt-2">
                    <div className="p-3 rounded-2xl bg-white border border-slate-200/80 shadow-2xs flex items-center justify-between">
                      <div>
                        <span className="text-slate-400 text-[10px] font-bold uppercase tracking-wider block">
                          Assigned Fleet
                        </span>
                        <span className="font-extrabold text-[#1c274c] text-sm mt-0.5 block">
                          {hub._count.cars} Vehicles
                        </span>
                      </div>
                      <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                        <Car className="w-4 h-4" />
                      </div>
                    </div>

                    <div className="p-3 rounded-2xl bg-white border border-slate-200/80 shadow-2xs flex items-center justify-between">
                      <div>
                        <span className="text-slate-400 text-[10px] font-bold uppercase tracking-wider block">
                          Total Reservations
                        </span>
                        <span className="font-extrabold text-[#1c274c] text-sm mt-0.5 block">
                          {hub._count.bookings} Trips
                        </span>
                      </div>
                      <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                        <CalendarCheck className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Actions Footer */}
                <div className="px-5 py-3.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2">
                  <Link
                    href={`/admin/cars?location=${hub.id}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:border-[#c59b27] bg-white hover:bg-amber-50/60 text-slate-700 hover:text-[#c59b27] text-xs font-bold transition-all shadow-2xs"
                  >
                    <Eye className="w-3.5 h-3.5 text-indigo-500" />
                    <span>View Cars ({hub._count.cars})</span>
                  </Link>

                  <div className="flex items-center gap-2">
                    <a
                      href={`/cars?location=${encodeURIComponent(hub.city)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="w-9 h-9 rounded-xl border border-slate-200 hover:border-slate-300 bg-white text-slate-500 hover:text-slate-800 flex items-center justify-center transition-all shadow-2xs"
                      title="View Public Cars in this City"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(hub)}
                          className="w-9 h-9 rounded-xl border border-slate-200 hover:border-indigo-300 bg-white hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 flex items-center justify-center transition-all shadow-2xs cursor-pointer"
                          title="Edit Hub Details"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeletingItem(hub);
                            setDeleteError(null);
                          }}
                          className="w-9 h-9 rounded-xl border border-rose-200 hover:border-rose-400 bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white flex items-center justify-center transition-all shadow-2xs cursor-pointer"
                          title="Remove Hub"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <AdminModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingItem ? `Edit Hub — ${editingItem.name}` : "Create Regional Rental Hub"}
        subtitle="Specify geographic city, address details, and public pickup parameters."
      >
        <form onSubmit={handleSaveSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-medium">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AdminInput
              label="Regional City"
              required
              value={formData.city}
              onChange={(e) => setFormData({ ...formData, city: e.target.value })}
              placeholder="e.g. Delhi NCR, Lucknow, Gurgaon"
            />

            <AdminInput
              label="Hub Display Title"
              required
              value={formData.name}
              onChange={(e) => {
                const val = e.target.value;
                const autoSlug = val.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
                setFormData({
                  ...formData,
                  name: val,
                  slug: editingItem ? formData.slug : autoSlug,
                });
              }}
              placeholder="e.g. Aerocity Luxury Lounge"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AdminInput
              label="URL Identifier / Slug"
              required
              value={formData.slug}
              onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
              placeholder="e.g. aerocity-hub"
              className="font-mono text-xs"
            />

            <AdminInput
              label="Display Sort Order"
              type="number"
              value={formData.sort_order}
              onChange={(e) => setFormData({ ...formData, sort_order: parseInt(e.target.value) || 0 })}
            />
          </div>

          <div>
            <AdminTextarea
              label="Physical Pickup Address"
              rows={3}
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              placeholder="Full landmark, airport terminal counter, or valet station address..."
            />
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            <input
              type="checkbox"
              id="isActiveSwitch"
              checked={formData.is_active}
              onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
              className="w-4 h-4 rounded text-[#c59b27] focus:ring-[#c59b27] border-slate-300 cursor-pointer"
            />
            <label htmlFor="isActiveSwitch" className="text-xs font-bold text-slate-700 select-none cursor-pointer">
              Hub is Operational &amp; Visible to Customers (Accepting Bookings)
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-[#c59b27] to-[#d4af37] text-slate-950 hover:brightness-105 shadow-sm transition-all cursor-pointer"
            >
              {isSaving ? "Saving..." : editingItem ? "Update Hub" : "Create Hub"}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Delete Confirmation Modal */}
      {deletingItem && (
        <AdminModal
          isOpen={!!deletingItem}
          onClose={() => setDeletingItem(null)}
          title="Remove Rental Hub"
          subtitle="Are you sure you want to delete this regional operations hub?"
        >
          <div className="space-y-4">
            {deleteError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-medium">
                {deleteError}
              </div>
            )}
            <p className="text-xs text-slate-600 leading-relaxed mb-0">
              Deleting <strong className="text-slate-900">{deletingItem.name}</strong> will remove it from customer booking options.
              {deletingItem._count.cars > 0 && (
                <span className="text-red-600 font-semibold block mt-2 p-2.5 bg-red-50/80 border border-red-200/80 rounded-xl">
                  Warning: {deletingItem._count.cars} vehicles are currently assigned to this hub. Reassign them before deleting.
                </span>
              )}
            </p>
            <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeletingItem(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteSubmit}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white shadow-xs transition-colors cursor-pointer"
              >
                {isDeleting ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </AdminModal>
      )}
    </PageContainer>
  );
}
