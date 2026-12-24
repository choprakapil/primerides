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
  Eye,
  Save,
  Globe,
  Clock,
  Check,
  MessageCircle,
} from "lucide-react";
import {
  PageContainer,
  PageHeader,
  AdminButton,
  AdminModal,
  AdminEmptyState,
  AdminInput,
  AdminTextarea,
  AdminImageUpload,
  AdminIconPicker,
} from "@/components/admin/ui";
import SiteIcon from "@/components/SiteIcon";
import TrendArrowBadge from "./ui/TrendArrowBadge";
import {
  DEFAULT_LOCATIONS_PAGE_CMS_CONFIG,
  LocationCardVisualConfig,
  LocationsPageCmsConfig,
} from "@/types/siteSettings";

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
  initialCmsConfig?: LocationsPageCmsConfig;
  stats: {
    totalHubs: number;
    activeHubs: number;
    totalVehiclesAssigned: number;
    totalReservations: number;
  };
  canManage?: boolean;
}

function resolveVisualMeta(
  hub: { slug: string; city: string; name: string; address?: string | null },
  metaMap: Record<string, LocationCardVisualConfig>
): Required<LocationCardVisualConfig> {
  const lowerSlug = (hub.slug || "").toLowerCase();
  const lowerCity = (hub.city || hub.name || "").toLowerCase();
  const matchedKey =
    Object.keys(metaMap).find(
      (k) =>
        k.toLowerCase() === lowerSlug ||
        (k.includes("luck") && lowerCity.includes("luck")) ||
        (k.includes("delhi") && (lowerCity.includes("delhi") || lowerCity.includes("ncr")))
    ) || "";
  const raw = metaMap[lowerSlug] || metaMap[matchedKey] || {};
  const isLucknow = lowerCity.includes("luck") || lowerSlug.includes("luck");

  return {
    image:
      raw.image ||
      `/assets/img/locations/${isLucknow ? "lucknow" : "delhi"}.jpg`,
    tagLabel:
      raw.tagLabel || (isLucknow ? "Express Delivery" : "Airport Terminal 3 Hub"),
    tagIcon: raw.tagIcon || (isLucknow ? "MapPin" : "PlaneLanding"),
    fleetBadgeText: raw.fleetBadgeText || "Verified Fleet",
    subtext:
      raw.subtext ||
      hub.address ||
      `Express curbside airport delivery and doorstep handover across ${hub.city || hub.name}.`,
    hubPoints:
      Array.isArray(raw.hubPoints) && raw.hubPoints.length > 0
        ? raw.hubPoints
        : [hub.name, `${hub.city} Airport Desk`].filter(Boolean),
    exploreBtnText: raw.exploreBtnText || "Explore Cars",
    whatsappBtnText: raw.whatsappBtnText || "Concierge",
    whatsappNumber: raw.whatsappNumber || "",
  };
}

export default function LocationsManager({
  initialLocations,
  initialCmsConfig,
  stats: initialStats,
  canManage = true,
}: LocationsManagerProps) {
  const [locations, setLocations] = useState<LocationItem[]>(initialLocations);
  const [stats, setStats] = useState(initialStats);
  const [cmsConfig, setCmsConfig] = useState<LocationsPageCmsConfig>(
    initialCmsConfig || DEFAULT_LOCATIONS_PAGE_CMS_CONFIG
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCity, setFilterCity] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(false);

  // Page Copy Save State
  const [isSavingCms, setIsSavingCms] = useState(false);
  const [cmsSaved, setCmsSaved] = useState(false);
  const [cmsError, setCmsError] = useState<string | null>(null);

  // Unified Hub Modal State (DB fields + Live /locations card visual fields)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<LocationItem | null>(null);
  const [formData, setFormData] = useState({
    city: "Delhi NCR",
    name: "",
    slug: "",
    address: "",
    sort_order: 0,
    is_active: true,
    image: "/assets/img/locations/delhi.jpg",
    tagLabel: "Airport Terminal 3 Hub",
    tagIcon: "PlaneLanding",
    fleetBadgeText: "Verified Fleet",
    subtext: "",
    hubPointsText: "",
    exploreBtnText: "Explore Cars",
    whatsappBtnText: "Concierge",
    whatsappNumber: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Delete State
  const [deletingItem, setDeletingItem] = useState<LocationItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const uniqueCities = useMemo(() => {
    return Array.from(new Set(locations.map((l) => l.city))).filter(Boolean);
  }, [locations]);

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
      const [locRes, cmsRes] = await Promise.all([
        fetch("/api/v1/admin/locations"),
        fetch("/api/v1/admin/locations/page-config"),
      ]);
      const locJson = await locRes.json();
      if (locJson.success && locJson.data) {
        setLocations(locJson.data.locations || []);
        if (locJson.data.stats) setStats(locJson.data.stats);
      }
      const cmsJson = await cmsRes.json();
      if (cmsJson.success && cmsJson.data) {
        setCmsConfig(cmsJson.data);
      }
    } catch (err) {
      console.error("Failed to refresh locations:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const persistCmsConfig = async (nextConfig: LocationsPageCmsConfig) => {
    setIsSavingCms(true);
    setCmsSaved(false);
    setCmsError(null);
    try {
      const res = await fetch("/api/v1/admin/locations/page-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextConfig),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save /locations page configuration.");
      }
      setCmsConfig(json.data);
      setCmsSaved(true);
      setTimeout(() => setCmsSaved(false), 3000);
    } catch (err: any) {
      setCmsError(err.message || "Error saving /locations configuration.");
    } finally {
      setIsSavingCms(false);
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
      image: "/assets/img/locations/delhi.jpg",
      tagLabel: "Express Delivery",
      tagIcon: "MapPin",
      fleetBadgeText: "Verified Fleet",
      subtext: "",
      hubPointsText: "Airport Pickup Desk\nCity Center Valet\nDoorstep Delivery",
      exploreBtnText: "Explore Cars",
      whatsappBtnText: "Concierge",
      whatsappNumber: "",
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: LocationItem) => {
    if (!canManage) return;
    const visual = resolveVisualMeta(item, cmsConfig.hubMetaBySlug || {});
    setEditingItem(item);
    setFormData({
      city: item.city,
      name: item.name,
      slug: item.slug,
      address: item.address || "",
      sort_order: item.sort_order,
      is_active: item.is_active,
      image: visual.image,
      tagLabel: visual.tagLabel,
      tagIcon: visual.tagIcon,
      fleetBadgeText: visual.fleetBadgeText,
      subtext: visual.subtext,
      hubPointsText: visual.hubPoints.join("\n"),
      exploreBtnText: visual.exploreBtnText,
      whatsappBtnText: visual.whatsappBtnText,
      whatsappNumber: visual.whatsappNumber,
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
        body: JSON.stringify({
          city: formData.city,
          name: formData.name,
          slug: formData.slug,
          address: formData.address,
          sort_order: formData.sort_order,
          is_active: formData.is_active,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save rental hub.");
      }

      const savedSlug = (json.data?.slug || formData.slug || formData.name)
        .toLowerCase()
        .trim();

      const parsedPoints = formData.hubPointsText
        .split(/\r?\n|,/)
        .map((s) => s.trim())
        .filter(Boolean);

      const nextHubMeta: LocationCardVisualConfig = {
        image: formData.image.trim() || "/assets/img/locations/delhi.jpg",
        tagLabel: formData.tagLabel.trim() || "Express Delivery",
        tagIcon: formData.tagIcon.trim() || "MapPin",
        fleetBadgeText: formData.fleetBadgeText.trim() || "Verified Fleet",
        subtext: formData.subtext.trim(),
        hubPoints: parsedPoints,
        exploreBtnText: formData.exploreBtnText.trim() || "Explore Cars",
        whatsappBtnText: formData.whatsappBtnText.trim() || "Concierge",
        whatsappNumber: formData.whatsappNumber.trim(),
      };

      const nextCmsConfig: LocationsPageCmsConfig = {
        ...cmsConfig,
        hubMetaBySlug: {
          ...(cmsConfig.hubMetaBySlug || {}),
          [savedSlug]: nextHubMeta,
        },
      };

      await persistCmsConfig(nextCmsConfig);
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

  const assist = cmsConfig.assistanceSection || DEFAULT_LOCATIONS_PAGE_CMS_CONFIG.assistanceSection;
  const updateAssist = (updates: Partial<typeof assist>) =>
    setCmsConfig((prev) => ({
      ...prev,
      assistanceSection: { ...assist, ...updates },
    }));

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Locations CMS & Dispatch"
        title="/locations Page & Hubs Management"
        description="Visually mirrors the live /locations page: manage action strip, hub cards, landmark photos, airport points, and bottom assistance FAQs in one place."
        icon={<MapPin className="w-5 h-5 text-emerald-600" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/locations"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-decoration-none"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Live /locations</span>
            </Link>
            <Link
              href="/admin/cms/seo"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-decoration-none"
            >
              <Globe className="w-3.5 h-3.5 text-[#c59b27]" />
              <span>Page Title &amp; SEO</span>
            </Link>
            <AdminButton
              variant="white"
              onClick={refreshList}
              disabled={isLoading}
              icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-[#c59b27]" : ""}`} />}
            >
              Refresh
            </AdminButton>
            {canManage && (
              <>
                <AdminButton
                  variant="secondary"
                  onClick={() => persistCmsConfig(cmsConfig)}
                  disabled={isSavingCms}
                  icon={<Save className="w-3.5 h-3.5" />}
                >
                  {isSavingCms ? "Saving Page..." : "Save Page Copy"}
                </AdminButton>
                <AdminButton
                  variant="primary"
                  onClick={handleOpenCreate}
                  icon={<Plus className="w-4 h-4" />}
                >
                  Add New Hub
                </AdminButton>
              </>
            )}
          </div>
        }
      />

      {cmsError && (
        <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
          {cmsError}
        </div>
      )}
      {cmsSaved && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Saved! All changes on /locations are now live.</span>
        </div>
      )}

      {/* Compact 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <div className="card border pastel-card pastel-card-lavender rounded-3xl overflow-hidden shadow-2xs">
          <div className="card-body p-4 flex items-center justify-between">
            <div>
              <div className="text-slate-500 text-[11px] font-bold uppercase">Total Hubs</div>
              <div className="text-2xl font-black text-slate-900">{stats.totalHubs}</div>
            </div>
            <TrendArrowBadge value={`${stats.activeHubs} Live`} period="network" pastelTheme="lavender" />
          </div>
        </div>
        <div className="card border pastel-card pastel-card-mint rounded-3xl overflow-hidden shadow-2xs">
          <div className="card-body p-4 flex items-center justify-between">
            <div>
              <div className="text-slate-500 text-[11px] font-bold uppercase">Active Operations</div>
              <div className="text-2xl font-black text-slate-900">{stats.activeHubs}</div>
            </div>
            <CheckCircle2 className="w-6 h-6 text-emerald-600" />
          </div>
        </div>
        <div className="card border pastel-card pastel-card-sky rounded-3xl overflow-hidden shadow-2xs">
          <div className="card-body p-4 flex items-center justify-between">
            <div>
              <div className="text-slate-500 text-[11px] font-bold uppercase">Assigned Fleet</div>
              <div className="text-2xl font-black text-slate-900">{stats.totalVehiclesAssigned} Cars</div>
            </div>
            <Car className="w-6 h-6 text-sky-600" />
          </div>
        </div>
        <div className="card border pastel-card pastel-card-peach rounded-3xl overflow-hidden shadow-2xs">
          <div className="card-body p-4 flex items-center justify-between">
            <div>
              <div className="text-slate-500 text-[11px] font-bold uppercase">Reservations</div>
              <div className="text-2xl font-black text-slate-900">{stats.totalReservations}</div>
            </div>
            <CalendarCheck className="w-6 h-6 text-amber-600" />
          </div>
        </div>
      </div>

      {/* SECTION 1 MIRROR: Dark Sub-Strip Banner + CTA Buttons (/locations Top Strip) */}
      <div className="rounded-3xl overflow-hidden border border-slate-800 bg-[#0b1120] p-4 sm:p-5 mb-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-xs font-bold text-[#f7d58b]">
            <Clock className="w-4 h-4" />
            <span>Live Website Action Sub-Strip Editor (Section 1 on /locations)</span>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => persistCmsConfig(cmsConfig)}
              disabled={isSavingCms}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#c59b27] text-[#090e1a] text-xs font-bold hover:brightness-110 cursor-pointer border-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingCms ? "Saving..." : "Save Strip & Copy"}</span>
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5">
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Announcement Strip Copy</label>
            <input
              type="text"
              value={cmsConfig.stripText}
              onChange={(e) => setCmsConfig({ ...cmsConfig, stripText: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900/90 border border-white/15 text-white focus:border-[#c59b27] outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Primary CTA Text</label>
            <input
              type="text"
              value={cmsConfig.primaryButtonText}
              onChange={(e) => setCmsConfig({ ...cmsConfig, primaryButtonText: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900/90 border border-white/15 text-white outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Primary CTA Route</label>
            <input
              type="text"
              value={cmsConfig.primaryButtonHref}
              onChange={(e) => setCmsConfig({ ...cmsConfig, primaryButtonHref: e.target.value })}
              className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-slate-900/90 border border-white/15 text-amber-200 outline-none"
            />
          </div>
          <div className="md:col-span-3 grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">WhatsApp Label</label>
              <input
                type="text"
                value={cmsConfig.secondaryButtonText}
                onChange={(e) => setCmsConfig({ ...cmsConfig, secondaryButtonText: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-xl bg-slate-900/90 border border-white/15 text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">WhatsApp No.</label>
              <input
                type="text"
                value={cmsConfig.whatsappNumber || ""}
                onChange={(e) => setCmsConfig({ ...cmsConfig, whatsappNumber: e.target.value })}
                placeholder="Global fallback"
                className="w-full px-2.5 py-2 text-xs font-mono rounded-xl bg-slate-900/90 border border-white/15 text-emerald-300 outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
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
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search hub, address, slug..."
            className="w-full text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3.5 py-2 focus:bg-white focus:border-[#c59b27] focus:outline-none transition-all"
          />
        </div>
      </div>

      {/* SECTION 2 MIRROR: Live Website Horizontal City Hub Cards */}
      {filteredLocations.length === 0 ? (
        <AdminEmptyState
          icon={<MapPin className="w-8 h-8 text-slate-400" />}
          title="No rental hubs found"
          description="Create your first regional operations hub to appear on /locations and Hero search."
          action={
            canManage ? (
              <AdminButton variant="primary" onClick={handleOpenCreate} icon={<Plus className="w-4 h-4" />}>
                Add New Hub
              </AdminButton>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-8">
          {filteredLocations.map((hub) => {
            const visual = resolveVisualMeta(hub, cmsConfig.hubMetaBySlug || {});
            return (
              <div
                key={hub.id}
                className="bg-white rounded-3xl border border-slate-200/90 shadow-sm hover:border-[#c59b27]/60 hover:shadow-md transition-all overflow-hidden flex flex-col"
              >
                {/* Live Website Card Layout (Side-by-side Image + Body) */}
                <div className="flex flex-col sm:flex-row flex-1">
                  {/* Left Photo matching /locations */}
                  <div className="relative sm:w-56 md:w-64 h-52 sm:h-auto shrink-0 bg-slate-900 overflow-hidden">
                    <img
                      src={visual.image}
                      alt={hub.name}
                      className="w-full h-full object-cover"
                    />
                    <div
                      className="position-absolute top-2 start-2 d-inline-flex align-items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shadow-sm"
                      style={{ background: "rgba(9, 14, 26, 0.85)", color: "#f7d58b", border: "1px solid rgba(197,155,39,0.4)" }}
                    >
                      <SiteIcon icon={visual.tagIcon} fallback="MapPin" size={11} />
                      <span>{visual.tagLabel}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleActive(hub)}
                      className={`position-absolute bottom-2 start-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border shadow-sm cursor-pointer ${
                        hub.is_active
                          ? "bg-emerald-950/90 text-emerald-300 border-emerald-500/50"
                          : "bg-slate-900/90 text-slate-300 border-slate-600"
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${hub.is_active ? "bg-emerald-400" : "bg-slate-400"}`} />
                      <span>{hub.is_active ? "Live on Site" : "Hidden"}</span>
                    </button>
                  </div>

                  {/* Right Details matching /locations */}
                  <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between min-w-0">
                    <div>
                      <div className="flex flex-wrap items-start justify-between gap-2 mb-1.5">
                        <div>
                          <h3 className="text-lg font-extrabold text-[#090e1a] mb-0 leading-tight">
                            {hub.city || hub.name}
                          </h3>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {hub.name} • /{hub.slug}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#8a6814] bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
                          <Car className="w-3.5 h-3.5 text-[#c59b27]" />
                          <span>{visual.fleetBadgeText}</span>
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed mb-2.5 line-clamp-3">
                        {visual.subtext}
                      </p>

                      {visual.hubPoints.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-3">
                          {visual.hubPoints.slice(0, 4).map((pt, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 bg-slate-50 text-slate-700 border border-slate-200 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                            >
                              <MapPin className="w-3 h-3 text-amber-500" />
                              {pt}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Preview CTA Buttons matching live website */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      <span
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11px] font-bold text-[#090e1a]"
                        style={{ background: "linear-gradient(135deg, #c59b27, #e0bc56)" }}
                      >
                        {visual.exploreBtnText} &rarr;
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 text-slate-700 text-[11px] font-bold bg-white">
                        <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                        {visual.whatsappBtnText}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Admin Operations Strip */}
                <div className="px-4 sm:px-5 py-3 bg-slate-50/90 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3 text-xs text-slate-600 font-semibold">
                    <span>{hub._count.cars} Assigned Cars</span>
                    <span>•</span>
                    <span>{hub._count.bookings} Reservations</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/admin/cars?location=${hub.id}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-[#c59b27] text-xs font-bold text-decoration-none"
                    >
                      <Eye className="w-3.5 h-3.5 text-indigo-500" />
                      <span>Cars</span>
                    </Link>
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(hub)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#090e1a] text-[#f7d58b] hover:bg-slate-800 text-xs font-bold cursor-pointer border-0"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>Edit Card &amp; Hub</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeletingItem(hub);
                            setDeleteError(null);
                          }}
                          className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white cursor-pointer"
                          title="Delete Hub"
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

      {/* SECTION 3 MIRROR: Live Website "Airport & Intercity Assistance" Split Card Editor */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-100">
          <div>
            <h4 className="font-extrabold text-base text-[#090e1a] mb-0.5">
              Section 3 on /locations — Airport &amp; Intercity Assistance Showcase
            </h4>
            <p className="text-xs text-slate-500 mb-0">
              Directly mirrors and manages the bottom white split section (highlights, checkmarks &amp; 4 policy Q&amp;A cards).
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => persistCmsConfig(cmsConfig)}
              disabled={isSavingCms}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#c59b27] text-white text-xs font-bold hover:brightness-105 cursor-pointer border-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingCms ? "Saving..." : "Save Assistance Section"}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (Eyebrow Badge, Title, Description, Bullet Checkmarks CRUD) */}
          <div className="lg:col-span-5 space-y-3">
            <div>
              <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">Eyebrow Badge</label>
              <input
                type="text"
                value={assist.badge}
                onChange={(e) => updateAssist({ badge: e.target.value })}
                className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">Section Title</label>
              <input
                type="text"
                value={assist.title}
                onChange={(e) => updateAssist({ title: e.target.value })}
                className="w-full px-3 py-2 text-sm font-bold border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">Description</label>
              <textarea
                rows={3}
                value={assist.description}
                onChange={(e) => updateAssist({ description: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
              />
            </div>

            <div className="pt-2 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700 uppercase">Checkmark Highlights ({assist.bullets.length})</label>
                <button
                  type="button"
                  onClick={() => updateAssist({ bullets: [...assist.bullets, "New delivery assurance point"] })}
                  className="text-xs font-bold text-[#c59b27] inline-flex items-center gap-1 cursor-pointer bg-transparent border-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
              {assist.bullets.map((b, bIdx) => (
                <div key={bIdx} className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type="text"
                    value={b}
                    onChange={(e) => {
                      const next = [...assist.bullets];
                      next[bIdx] = e.target.value;
                      updateAssist({ bullets: next });
                    }}
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => updateAssist({ bullets: assist.bullets.filter((_, i) => i !== bIdx) })}
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer bg-transparent border-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: 2x2 Grid of Assistance Q&A Cards Matching /locations */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-slate-700 uppercase">
                Right-Side Q&amp;A Highlight Cards ({assist.faqCards.length})
              </label>
              <button
                type="button"
                onClick={() =>
                  updateAssist({
                    faqCards: [
                      ...assist.faqCards,
                      { question: "New Pickup Question?", answer: "Clear operational explanation for travelers." },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[#9a7514] text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Q&amp;A Card
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {assist.faqCards.map((card, cIdx) => (
                <div
                  key={cIdx}
                  className="p-3.5 rounded-2xl bg-[#f8fafc] border border-slate-200 space-y-2 relative"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase text-slate-400">Card #{cIdx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateAssist({ faqCards: assist.faqCards.filter((_, i) => i !== cIdx) })
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer bg-transparent border-0 p-0"
                      title="Delete Card"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={card.question}
                    onChange={(e) => {
                      const next = [...assist.faqCards];
                      next[cIdx] = { ...next[cIdx], question: e.target.value };
                      updateAssist({ faqCards: next });
                    }}
                    placeholder="Question title"
                    className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg"
                  />
                  <textarea
                    rows={3}
                    value={card.answer}
                    onChange={(e) => {
                      const next = [...assist.faqCards];
                      next[cIdx] = { ...next[cIdx], answer: e.target.value };
                      updateAssist({ faqCards: next });
                    }}
                    placeholder="Answer description"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Unified Create / Edit Hub + Live /locations Card Modal */}
      <AdminModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingItem ? `Edit Hub & /locations Card — ${editingItem.name}` : "Create Rental Hub & /locations Card"}
        subtitle="Manages both operational database hub fields and the live visual card on /locations."
        size="lg"
      >
        <form onSubmit={handleSaveSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-medium">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AdminInput
              label="City Name (Card Heading) *"
              required
              value={formData.city}
              onChange={(e) => setFormData({ ...formData, city: e.target.value })}
              placeholder="e.g. Delhi NCR, Lucknow"
            />
            <AdminInput
              label="Hub Operational Title *"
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
              placeholder="e.g. Delhi NCR Hub"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <AdminInput
              label="URL Slug *"
              required
              value={formData.slug}
              onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
              className="font-mono text-xs"
            />
            <AdminInput
              label="Sort Order"
              type="number"
              value={formData.sort_order}
              onChange={(e) => setFormData({ ...formData, sort_order: parseInt(e.target.value) || 0 })}
            />
            <AdminInput
              label="Fleet Badge Label"
              value={formData.fleetBadgeText}
              onChange={(e) => setFormData({ ...formData, fleetBadgeText: e.target.value })}
              placeholder="Verified Fleet"
            />
          </div>

          <AdminImageUpload
            label="Landmark Photo (Left Side of /locations Card)"
            value={formData.image}
            onChange={(url) => setFormData({ ...formData, image: url })}
            folder="cms"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AdminInput
              label="Top-Left Tag Label"
              value={formData.tagLabel}
              onChange={(e) => setFormData({ ...formData, tagLabel: e.target.value })}
              placeholder="Airport Terminal 3 Hub"
            />
            <AdminIconPicker
              label="Top-Left Tag Icon"
              value={formData.tagIcon}
              onChange={(val) => setFormData({ ...formData, tagIcon: val })}
            />
          </div>

          <AdminTextarea
            label="Card Description Copy (/locations Card)"
            rows={2}
            value={formData.subtext}
            onChange={(e) => setFormData({ ...formData, subtext: e.target.value })}
            placeholder="Doorstep delivery across IGI Airport terminals, Cyber City, and Noida..."
          />

          <AdminTextarea
            label="Pickup Hub Pill Chips (one per line or comma-separated)"
            rows={2}
            value={formData.hubPointsText}
            onChange={(e) => setFormData({ ...formData, hubPointsText: e.target.value })}
            placeholder={"IGI Airport (T1, T2, T3)\nGurgaon Cyber City\nNoida Sector 62 & 18"}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <AdminInput
              label="Primary Button Text"
              value={formData.exploreBtnText}
              onChange={(e) => setFormData({ ...formData, exploreBtnText: e.target.value })}
              placeholder="Explore Cars"
            />
            <AdminInput
              label="Concierge Button Text"
              value={formData.whatsappBtnText}
              onChange={(e) => setFormData({ ...formData, whatsappBtnText: e.target.value })}
              placeholder="Concierge"
            />
            <AdminInput
              label="Hub WhatsApp Number"
              value={formData.whatsappNumber}
              onChange={(e) => setFormData({ ...formData, whatsappNumber: e.target.value })}
              placeholder="+919045301702"
            />
          </div>

          <AdminTextarea
            label="Physical Dispatch Address (Booking Engine)"
            rows={2}
            value={formData.address}
            onChange={(e) => setFormData({ ...formData, address: e.target.value })}
            placeholder="Full landmark or terminal counter address..."
          />

          <div className="flex items-center gap-2.5 pt-1">
            <input
              type="checkbox"
              id="isActiveSwitch"
              checked={formData.is_active}
              onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
              className="w-4 h-4 rounded accent-[#c59b27] cursor-pointer"
            />
            <label htmlFor="isActiveSwitch" className="text-xs font-bold text-slate-700 cursor-pointer">
              Hub is Live &amp; Visible on /locations and Hero Search
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-[#c59b27] to-[#d4af37] text-slate-950 hover:brightness-105 shadow-sm cursor-pointer"
            >
              {isSaving ? "Saving..." : editingItem ? "Save Hub & Card Changes" : "Create Hub"}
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
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteSubmit}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white cursor-pointer"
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
