"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Users,
  Shield,
  ShieldCheck,
  UserPlus,
  Search,
  CheckCircle2,
  AlertCircle,
  Clock,
  Mail,
  AtSign,
  User,
  Key,
  Check,
  X,
  Copy,
  Sliders,
  Car,
  FileText,
  CreditCard,
  Lock,
  Sparkles,
  CalendarCheck,
  Layers,
  Eye,
  EyeOff,
  Edit2,
  Trash2,
  Power,
  MapPin,
  Globe,
} from "lucide-react";
import {
  AdminButton,
  AdminBadge,
  AdminModal,
  AdminPagination,
} from "@/components/admin/ui";
import { createStaffAction } from "@/server/actions/staff";
import { STAFF_ROLE_PRESETS } from "@/lib/adminRbac";

export interface StaffUser {
  id: number;
  name: string;
  username: string;
  email: string;
  role: string;
  permissions: string[];
  allowed_location_ids?: number[] | null;
  is_active: boolean;
  created_at: string;
}

export interface PermissionItem {
  key: string;
  label: string;
  description: string;
  group?: string;
}

export interface StaffLocationOption {
  id: number;
  name: string;
  city: string;
  slug: string;
  is_active: boolean;
}

interface StaffManagerProps {
  staffList: StaffUser[];
  allPermissions: PermissionItem[];
  locations: StaffLocationOption[];
  currentAdminEmail?: string;
  currentAdminRole?: string;
  currentAdminLocationIds?: number[] | null;
  paramsError?: string;
  paramsSuccess?: string;
}

export default function StaffManager({
  staffList,
  allPermissions,
  locations,
  currentAdminEmail,
  currentAdminRole = "staff",
  currentAdminLocationIds = null,
  paramsError,
  paramsSuccess,
}: StaffManagerProps) {
  const [staff, setStaff] = useState<StaffUser[]>(staffList);
  useEffect(() => {
    setStaff(staffList);
  }, [staffList]);

  useEffect(() => {
    if (paramsError || paramsSuccess) {
      setIsSubmitting(false);
    }
  }, [paramsError, paramsSuccess]);

  const [activeTab, setActiveTab] = useState<"directory" | "provision" | "matrix" | "security">("directory");
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "superadmin" | "staff">("all");
  const [hubFilter, setHubFilter] = useState<"all" | number>("all");
  const [staffPage, setStaffPage] = useState(1);
  const STAFF_PAGE_SIZE = 8;
  const [copiedText, setCopiedText] = useState<string | null>(null);

  // Modals
  const [inspectingUser, setInspectingUser] = useState<StaffUser | null>(null);
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState<"staff" | "superadmin">("staff");
  const [editIsActive, setEditIsActive] = useState(true);
  const [editPermissions, setEditPermissions] = useState<Record<string, boolean>>({});
  const [editLocationMode, setEditLocationMode] = useState<"all" | "scoped">("all");
  const [editLocationIds, setEditLocationIds] = useState<number[]>([]);
  const [editPassword, setEditPassword] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [actionToast, setActionToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Provision Form State
  const [selectedRole, setSelectedRole] = useState<"staff" | "superadmin">("staff");
  const [showPassword, setShowPassword] = useState(false);
  const [selectedPermissions, setSelectedPermissions] = useState<Record<string, boolean>>({
    "fleet.manage": true,
    "bookings.view": true,
    "bookings.manage": true,
    "documents.manage": true,
  });
  const [provisionLocationMode, setProvisionLocationMode] = useState<"all" | "scoped">(
    currentAdminLocationIds !== null ? "scoped" : "all"
  );
  const [provisionLocationIds, setProvisionLocationIds] = useState<number[]>(
    currentAdminLocationIds !== null
      ? currentAdminLocationIds
      : locations[0]
      ? [locations[0].id]
      : []
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const assignableLocations = useMemo(() => {
    if (currentAdminLocationIds === null || currentAdminRole === "superadmin") {
      return locations;
    }
    return locations.filter((l) => currentAdminLocationIds.includes(l.id));
  }, [locations, currentAdminLocationIds, currentAdminRole]);

  const locationMap = useMemo(() => {
    const map = new Map<number, StaffLocationOption>();
    locations.forEach((l) => map.set(l.id, l));
    return map;
  }, [locations]);

  const permissionGroups = useMemo(() => {
    const groups = new Map<string, PermissionItem[]>();
    for (const p of allPermissions) {
      const grp = p.group || "Operations & Governance";
      if (!groups.has(grp)) groups.set(grp, []);
      groups.get(grp)!.push(p);
    }
    return Array.from(groups.entries());
  }, [allPermissions]);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const applyPresetToProvision = (perms: string[]) => {
    const next: Record<string, boolean> = {};
    perms.forEach((k) => {
      next[k] = true;
    });
    setSelectedPermissions(next);
  };

  const applyPresetToEdit = (perms: string[]) => {
    const next: Record<string, boolean> = {};
    allPermissions.forEach((p) => {
      next[p.key] = perms.includes(p.key);
    });
    setEditPermissions(next);
  };

  const toggleProvisionLocation = (id: number) => {
    setProvisionLocationIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleEditLocation = (id: number) => {
    setEditLocationIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const openEditModal = (user: StaffUser) => {
    setEditingUser(user);
    setEditName(user.name);
    setEditRole(user.role === "superadmin" ? "superadmin" : "staff");
    setEditIsActive(user.is_active !== false);
    setEditPassword("");
    setEditError(null);
    const permMap: Record<string, boolean> = {};
    allPermissions.forEach((p) => {
      permMap[p.key] = Array.isArray(user.permissions) && user.permissions.includes(p.key);
    });
    setEditPermissions(permMap);

    if (user.role !== "superadmin" && Array.isArray(user.allowed_location_ids)) {
      setEditLocationMode("scoped");
      setEditLocationIds(user.allowed_location_ids);
    } else {
      setEditLocationMode(currentAdminLocationIds !== null ? "scoped" : "all");
      setEditLocationIds(
        currentAdminLocationIds !== null
          ? currentAdminLocationIds
          : locations[0]
          ? [locations[0].id]
          : []
      );
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (editRole !== "superadmin" && editLocationMode === "scoped" && editLocationIds.length === 0) {
      setEditError("Select at least one rental hub for location-restricted access.");
      return;
    }
    setIsSavingEdit(true);
    setEditError(null);

    try {
      const nextPerms = allPermissions.filter((p) => editPermissions[p.key]).map((p) => p.key);
      const payload: Record<string, any> = {
        name: editName.trim(),
        role: currentAdminRole === "superadmin" ? editRole : "staff",
        is_active: editIsActive,
        permissions: nextPerms,
        allowedLocationIds:
          editRole === "superadmin"
            ? null
            : editLocationMode === "all" && currentAdminLocationIds === null
            ? null
            : editLocationIds,
      };
      if (editPassword.trim().length > 0) {
        payload.password = editPassword.trim();
      }

      const res = await fetch(`/api/v1/admin/staff/${editingUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update staff account.");
      }

      const updated: StaffUser = json.data;
      setStaff((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setEditingUser(null);
      setActionToast({ type: "success", message: json.message || "Staff account updated." });
    } catch (err: any) {
      setEditError(err?.message || "Failed to update staff account.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleToggleStaffActive = async (user: StaffUser) => {
    try {
      const res = await fetch(`/api/v1/admin/staff/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !user.is_active }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to toggle staff status.");
      }
      setStaff((prev) => prev.map((u) => (u.id === user.id ? json.data : u)));
      setActionToast({ type: "success", message: json.message || "Staff status updated." });
    } catch (err: any) {
      setActionToast({ type: "error", message: err?.message || "Failed to toggle status." });
    }
  };

  const handleDeleteStaff = async (user: StaffUser) => {
    if (!confirm(`Remove administrator '${user.name}' (${user.username})? This revokes dashboard access permanently.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/v1/admin/staff/${user.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to remove staff account.");
      }
      setStaff((prev) => prev.filter((u) => u.id !== user.id));
      setActionToast({ type: "success", message: json.message || "Staff account removed." });
    } catch (err: any) {
      setActionToast({ type: "error", message: err?.message || "Failed to remove staff." });
    }
  };

  const filteredStaff = staff.filter((user) => {
    const matchesRole = roleFilter === "all" || user.role === roleFilter;
    const matchesHub =
      hubFilter === "all" ||
      user.role === "superadmin" ||
      user.allowed_location_ids === null ||
      user.allowed_location_ids === undefined ||
      (Array.isArray(user.allowed_location_ids) && user.allowed_location_ids.includes(hubFilter));

    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      user.name.toLowerCase().includes(q) ||
      user.username.toLowerCase().includes(q) ||
      user.email.toLowerCase().includes(q) ||
      (Array.isArray(user.permissions) &&
        user.permissions.some((p) => p.toLowerCase().includes(q)));

    return matchesRole && matchesHub && matchesSearch;
  });

  const superadminCount = staff.filter((u) => u.role === "superadmin").length;
  const staffCount = staff.filter((u) => u.role !== "superadmin").length;
  const hubScopedCount = staff.filter(
    (u) => u.role !== "superadmin" && Array.isArray(u.allowed_location_ids)
  ).length;

  const getDomainIcon = (key: string) => {
    if (key.startsWith("fleet")) return <Car className="w-3.5 h-3.5 text-[#c59b27]" />;
    if (key.startsWith("bookings")) return <CalendarCheck className="w-3.5 h-3.5 text-emerald-600" />;
    if (key.startsWith("documents") || key.startsWith("customers"))
      return <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />;
    if (key.startsWith("content") || key.startsWith("leads"))
      return <FileText className="w-3.5 h-3.5 text-indigo-600" />;
    if (key.startsWith("pricing") || key.startsWith("payments") || key.startsWith("coupons"))
      return <CreditCard className="w-3.5 h-3.5 text-amber-600" />;
    return <Shield className="w-3.5 h-3.5 text-[#c59b27]" />;
  };

  const renderHubBadges = (user: StaffUser) => {
    if (user.role === "superadmin" || !Array.isArray(user.allowed_location_ids)) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <Globe className="w-3 h-3" />
          <span>All Hubs</span>
        </span>
      );
    }
    if (user.allowed_location_ids.length === 0) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
          <MapPin className="w-3 h-3" />
          <span>No Hubs Assigned</span>
        </span>
      );
    }
    return (
      <div className="flex flex-wrap gap-1">
        {user.allowed_location_ids.map((locId) => {
          const loc = locationMap.get(locId);
          const shortName = loc
            ? loc.city.replace(/^Self Drive Car Rental in /i, "").trim() || loc.name
            : `Hub #${locId}`;
          return (
            <span
              key={locId}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-[#8d6910] border border-amber-200/80"
            >
              <MapPin className="w-2.5 h-2.5 text-[#c59b27]" />
              <span>{shortName}</span>
            </span>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Compact 4 KPI Summary Strip */}
      <div className="dash-kpi-grid">
        <div className="dash-kpi-card kpi-card-gold">
          <div className="dash-kpi-top">
            <div className="dash-kpi-icon kpi-icon-gold">
              <Users className="w-5 h-5" />
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Verified
            </span>
          </div>
          <div className="dash-kpi-label">Total Admin Accounts</div>
          <div className="dash-kpi-value">{staff.length} Staff</div>
          <div className="dash-kpi-sub">{staff.filter((u) => u.is_active).length} active accounts</div>
        </div>

        <div className="dash-kpi-card kpi-card-emerald">
          <div className="dash-kpi-top">
            <div className="dash-kpi-icon kpi-icon-emerald">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
              Wildcard (*)
            </span>
          </div>
          <div className="dash-kpi-label">Superadmins</div>
          <div className="dash-kpi-value">{superadminCount} Global</div>
          <div className="dash-kpi-sub">Unrestricted across all modules &amp; hubs</div>
        </div>

        <div className="dash-kpi-card kpi-card-sky">
          <div className="dash-kpi-top">
            <div className="dash-kpi-icon kpi-icon-sky">
              <MapPin className="w-5 h-5" />
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
              Hub Scoped
            </span>
          </div>
          <div className="dash-kpi-label">Location-Scoped Staff</div>
          <div className="dash-kpi-value">{hubScopedCount} Scoped</div>
          <div className="dash-kpi-sub">{staffCount} non-superadmin staff accounts</div>
        </div>

        <div className="dash-kpi-card kpi-card-amber">
          <div className="dash-kpi-top">
            <div className="dash-kpi-icon kpi-icon-amber">
              <Lock className="w-5 h-5" />
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-900 text-[#f7d58b]">
              Argon2id
            </span>
          </div>
          <div className="dash-kpi-label">Permission Modules</div>
          <div className="dash-kpi-value">{allPermissions.length} Rules</div>
          <div className="dash-kpi-sub">Enforced on pages, actions &amp; APIs</div>
        </div>
      </div>

      {/* Action Banners */}
      {paramsError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{paramsError}</span>
        </div>
      )}
      {paramsSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{paramsSuccess}</span>
        </div>
      )}
      {actionToast && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            actionToast.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          <span>{actionToast.message}</span>
          <button
            type="button"
            onClick={() => setActionToast(null)}
            className="text-slate-500 hover:text-slate-800 bg-transparent border-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Clean Unified Navigation Bar */}
      <div className="admin-filter-shell flex flex-wrap items-center justify-between gap-3">
        <div className="admin-pill-bar admin-pill-bar--sm" role="tablist">
          {[
            { id: "directory" as const, label: "Team Directory", icon: Users, count: staff.length },
            { id: "provision" as const, label: "Add New Staff", icon: UserPlus },
            { id: "matrix" as const, label: "Permission Modules", icon: Layers, count: allPermissions.length },
            { id: "security" as const, label: "Security Model", icon: Shield },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`admin-pill-btn ${active ? "active" : ""}`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? "text-[#f7d58b]" : "text-[#c59b27]"}`} />
                <span>{tab.label}</span>
                {tab.count !== undefined && <span className="admin-pill-count">{tab.count}</span>}
              </button>
            );
          })}
        </div>

        {activeTab !== "provision" && (
          <AdminButton
            variant="primary"
            size="sm"
            icon={<UserPlus className="w-3.5 h-3.5" />}
            onClick={() => setActiveTab("provision")}
          >
            + Add Staff Account
          </AdminButton>
        )}
      </div>

      {/* TAB 1: TEAM DIRECTORY */}
      {activeTab === "directory" && (
        <div className="space-y-4">
          <div className="admin-filter-shell flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="admin-pill-bar admin-pill-bar--sm" role="tablist" aria-label="Filter by role">
                {(["all", "superadmin", "staff"] as const).map((rf) => (
                  <button
                    key={rf}
                    type="button"
                    onClick={() => {
                      setRoleFilter(rf);
                      setStaffPage(1);
                    }}
                    className={`admin-pill-btn ${roleFilter === rf ? "active" : ""}`}
                  >
                    <span>{rf === "all" ? "All Roles" : rf === "superadmin" ? "Superadmins" : "Staff"}</span>
                    <span className="admin-pill-count">
                      {rf === "all" ? staff.length : rf === "superadmin" ? superadminCount : staffCount}
                    </span>
                  </button>
                ))}
              </div>

              {locations.length > 0 && (
                <select
                  aria-label="Filter staff by assigned hub"
                  value={hubFilter === "all" ? "all" : String(hubFilter)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setHubFilter(val === "all" ? "all" : Number(val));
                    setStaffPage(1);
                  }}
                  className="h-9 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl focus:border-[#c59b27] focus:outline-none"
                >
                  <option value="all">All Locations / Hubs</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.city.replace(/^Self Drive Car Rental in /i, "")} — {loc.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="relative w-full sm:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search name, username, email..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setStaffPage(1);
                }}
                className="w-full h-9 pl-8 pr-8 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[#c59b27] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setStaffPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 bg-transparent border-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {filteredStaff.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#e8edf2] p-12 text-center text-slate-500 text-xs space-y-2">
              <Users className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <p className="text-[#090e1a] font-bold text-sm mb-0">No staff accounts match</p>
              <p className="text-slate-500 mb-0">Clear filters or add a new scoped staff account.</p>
            </div>
          ) : (
            (() => {
              const totalPages = Math.max(1, Math.ceil(filteredStaff.length / STAFF_PAGE_SIZE));
              const safePage = Math.min(staffPage, totalPages);
              const pagedStaff = filteredStaff.slice(
                (safePage - 1) * STAFF_PAGE_SIZE,
                safePage * STAFF_PAGE_SIZE
              );

              return (
                <>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {pagedStaff.map((user) => {
                      const isSuper = user.role === "superadmin";
                      const isCurrent = currentAdminEmail === user.email;
                      const perms = isSuper
                        ? ["*"]
                        : Array.isArray(user.permissions)
                        ? user.permissions
                        : [];
                      const initials = user.name
                        .split(" ")
                        .filter(Boolean)
                        .map((n) => n[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase();

                      return (
                        <div key={user.id} className="admin-data-card p-5 flex flex-col justify-between gap-3.5">
                          {/* Top Row */}
                          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`w-10 h-10 rounded-full flex items-center justify-center font-heading font-black text-xs shrink-0 ${
                                  isSuper
                                    ? "bg-gradient-to-br from-[#c59b27] to-[#8d6910] text-white"
                                    : "bg-slate-900 text-[#f7d58b]"
                                }`}
                              >
                                {initials}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-extrabold text-[#090e1a] text-sm truncate">
                                    {user.name}
                                  </span>
                                  {isCurrent && (
                                    <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                      You
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono mt-0.5">
                                  <span>@{user.username}</span>
                                  <span>•</span>
                                  <span className="truncate">{user.email}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(user.email)}
                                    className="p-0.5 text-slate-400 hover:text-slate-700 bg-transparent border-0 cursor-pointer shrink-0"
                                    title="Copy email"
                                  >
                                    {copiedText === user.email ? (
                                      <Check className="w-3 h-3 text-emerald-600" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                              {isSuper ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                  <Sparkles className="w-3 h-3 text-[#c59b27]" />
                                  <span>Superadmin</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                                  <Shield className="w-3 h-3 text-sky-600" />
                                  <span>Staff</span>
                                </span>
                              )}
                              {user.is_active === false && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                                  Disabled
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Scope Summary Boxes */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                              <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                                Location / Hub Access
                              </span>
                              {renderHubBadges(user)}
                            </div>

                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                              <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                                Module Permissions
                              </span>
                              {isSuper ? (
                                <span className="text-[11px] font-bold text-[#8d6910]">
                                  Full Cluster Access (*)
                                </span>
                              ) : perms.length === 0 ? (
                                <span className="text-[11px] text-slate-400 italic">
                                  Dashboard only (0 modules)
                                </span>
                              ) : (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-white text-slate-800 border border-slate-200">
                                    {perms.length} Module{perms.length === 1 ? "" : "s"}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setInspectingUser(user)}
                                    className="text-[11px] text-[#9a7514] hover:underline font-bold cursor-pointer bg-transparent border-0 p-0"
                                  >
                                    Inspect →
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Footer Actions */}
                          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              <span>
                                Created{" "}
                                {new Date(user.created_at).toLocaleDateString("en-IN", {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                })}
                              </span>
                            </div>

                            <div className="inline-flex items-center gap-1.5">
                              <AdminButton
                                variant="secondary"
                                size="sm"
                                icon={<Eye className="w-3 h-3 text-[#c59b27]" />}
                                className="!h-8 !px-2.5 !text-[11px]"
                                onClick={() => setInspectingUser(user)}
                              >
                                Inspect
                              </AdminButton>
                              {(!isSuper || currentAdminRole === "superadmin") && (
                                <AdminButton
                                  variant="secondary"
                                  size="sm"
                                  icon={<Edit2 className="w-3 h-3 text-slate-700" />}
                                  className="!h-8 !px-2.5 !text-[11px]"
                                  onClick={() => openEditModal(user)}
                                >
                                  Edit Access
                                </AdminButton>
                              )}
                              {!isCurrent && (!isSuper || currentAdminRole === "superadmin") && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleStaffActive(user)}
                                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                      user.is_active !== false
                                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                        : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
                                    }`}
                                    title={user.is_active !== false ? "Disable Sign-In" : "Enable Sign-In"}
                                  >
                                    <Power className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteStaff(user)}
                                    className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-500 hover:text-white transition-colors cursor-pointer"
                                    title="Remove Staff Account"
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

                  <AdminPagination
                    currentPage={safePage}
                    totalItems={filteredStaff.length}
                    pageSize={STAFF_PAGE_SIZE}
                    onPageChange={setStaffPage}
                    itemLabel="staff accounts"
                  />
                </>
              );
            })()
          )}
        </div>
      )}

      {/* TAB 2: PROVISION ADMINISTRATOR */}
      {activeTab === "provision" && (
        <div className="admin-data-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="font-heading text-lg font-extrabold text-[#090e1a] mb-0.5">
                Provision Staff / Hub Administrator
              </h2>
              <p className="text-xs text-slate-500 mb-0">
                Create credentials, apply a role preset or custom module permissions, and lock access to specific hubs.
              </p>
            </div>
            <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Argon2id + Immutable Audit Log</span>
            </span>
          </div>

          <form
            action={createStaffAction}
            onSubmit={() => setIsSubmitting(true)}
            className="space-y-6"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* LEFT: Identity + Role Tier + Location Scope */}
              <div className="lg:col-span-5 space-y-5">
                <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-4">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#090e1a]">
                    1. Identity &amp; Login Credentials
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                    <div className="flex items-center h-10 px-3 bg-white border border-slate-200 rounded-xl focus-within:border-[#c59b27]">
                      <User className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                      <input
                        type="text"
                        name="name"
                        required
                        placeholder="e.g. Rahul Sharma"
                        className="w-full h-full bg-transparent border-0 outline-none text-xs font-medium text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Username *</label>
                    <div className="flex items-center h-10 px-3 bg-white border border-slate-200 rounded-xl focus-within:border-[#c59b27]">
                      <AtSign className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                      <input
                        type="text"
                        name="username"
                        required
                        placeholder="e.g. rahul_lucknow"
                        className="w-full h-full bg-transparent border-0 outline-none text-xs font-medium text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Work Email *</label>
                    <div className="flex items-center h-10 px-3 bg-white border border-slate-200 rounded-xl focus-within:border-[#c59b27]">
                      <Mail className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                      <input
                        type="email"
                        name="email"
                        required
                        placeholder="rahul@primerides.in"
                        className="w-full h-full bg-transparent border-0 outline-none text-xs font-medium text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Temporary Password (min 8 chars) *</label>
                    <div className="flex items-center h-10 px-3 bg-white border border-slate-200 rounded-xl focus-within:border-[#c59b27]">
                      <Key className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                      <input
                        type={showPassword ? "text" : "password"}
                        name="password"
                        required
                        minLength={8}
                        placeholder="••••••••"
                        className="w-full h-full bg-transparent border-0 outline-none text-xs font-mono text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="p-1 text-slate-400 hover:text-slate-700 bg-transparent border-0 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Role & Hub Scope Card */}
                <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-4">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#090e1a]">
                    2. Role Tier &amp; Location Control
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedRole("staff")}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                        selectedRole === "staff"
                          ? "bg-[#fffbf0] border-[#c59b27] ring-1 ring-[#c59b27]/40"
                          : "bg-white border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="text-xs font-extrabold text-[#090e1a]">Operational Staff</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">Module + Hub scoped</div>
                    </button>

                    <button
                      type="button"
                      disabled={currentAdminRole !== "superadmin"}
                      onClick={() => currentAdminRole === "superadmin" && setSelectedRole("superadmin")}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        currentAdminRole !== "superadmin"
                          ? "opacity-50 cursor-not-allowed bg-slate-100 border-slate-200"
                          : selectedRole === "superadmin"
                          ? "bg-[#090e1a] border-[#090e1a] text-white cursor-pointer"
                          : "bg-white border-slate-200 hover:border-slate-300 cursor-pointer"
                      }`}
                    >
                      <div className={`text-xs font-extrabold ${selectedRole === "superadmin" ? "text-[#f7d58b]" : "text-[#090e1a]"}`}>
                        Superadmin (*)
                      </div>
                      <div className={`text-[11px] mt-0.5 ${selectedRole === "superadmin" ? "text-slate-300" : "text-slate-500"}`}>
                        Global unrestricted
                      </div>
                    </button>
                  </div>
                  <input type="hidden" name="role" value={selectedRole} />

                  {selectedRole === "staff" && (
                    <div className="space-y-3 pt-2 border-t border-slate-200/80">
                      <label className="block text-xs font-bold text-slate-800 mb-0">
                        Rental Hub Scope
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={currentAdminLocationIds !== null}
                          onClick={() => setProvisionLocationMode("all")}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
                            currentAdminLocationIds !== null
                              ? "opacity-45 cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400"
                              : provisionLocationMode === "all"
                              ? "bg-[#090e1a] text-[#f7d58b] border-[#090e1a] cursor-pointer"
                              : "bg-white text-slate-700 border-slate-200 cursor-pointer"
                          }`}
                        >
                          All Hubs (Global)
                        </button>
                        <button
                          type="button"
                          onClick={() => setProvisionLocationMode("scoped")}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            provisionLocationMode === "scoped"
                              ? "bg-[#fffbf0] text-[#8d6910] border-[#c59b27]"
                              : "bg-white text-slate-700 border-slate-200"
                          }`}
                        >
                          Specific Hub(s) Only
                        </button>
                      </div>
                      <input type="hidden" name="locationScopeMode" value={provisionLocationMode} />

                      {provisionLocationMode === "scoped" && (
                        <div className="space-y-2 pt-1">
                          <div className="text-[11px] text-slate-500">
                            Staff member will only see fleet, bookings, KYC, payments, and leads for selected hub(s):
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {assignableLocations.map((loc) => {
                              const checked = provisionLocationIds.includes(loc.id);
                              const shortCity = loc.city.replace(/^Self Drive Car Rental in /i, "").trim();
                              return (
                                <button
                                  key={loc.id}
                                  type="button"
                                  onClick={() => toggleProvisionLocation(loc.id)}
                                  className={`px-3 py-1.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                                    checked
                                      ? "bg-[#090e1a] text-[#f7d58b] border-[#090e1a]"
                                      : "bg-white text-slate-700 border-slate-200 hover:border-[#c59b27]"
                                  }`}
                                >
                                  <MapPin className="w-3 h-3" />
                                  <span>{shortCity} ({loc.name})</span>
                                </button>
                              );
                            })}
                          </div>
                          {provisionLocationIds.map((id) => (
                            <input key={id} type="hidden" name="locationIds" value={String(id)} />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* RIGHT: Presets + Grouped Module Permissions */}
              <div className="lg:col-span-7 space-y-4">
                <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70">
                    <div>
                      <div className="text-xs font-extrabold uppercase tracking-wider text-[#090e1a]">
                        3. Module Access Permissions
                      </div>
                      <p className="text-[11px] text-slate-500 mb-0">
                        Use a quick role preset or toggle individual permissions below.
                      </p>
                    </div>
                    {selectedRole === "staff" && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => applyPresetToProvision(allPermissions.map((p) => p.key))}
                          className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-200 cursor-pointer"
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedPermissions({})}
                          className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-white text-slate-600 border border-slate-200 cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {selectedRole === "superadmin" ? (
                    <div className="p-6 rounded-2xl bg-[#090e1a] text-white border border-[#c59b27]/40 space-y-2">
                      <div className="font-bold text-sm text-[#f7d58b] flex items-center gap-2">
                        <Sparkles className="w-4 h-4" />
                        <span>Superadmin Inherits All {allPermissions.length} Permissions &amp; Global Hubs</span>
                      </div>
                      <p className="text-xs text-slate-300 mb-0 leading-relaxed">
                        Superadministrators automatically have unrestricted access across all modules and all rental hubs.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Quick Role Presets */}
                      <div className="flex flex-wrap gap-2">
                        {STAFF_ROLE_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => applyPresetToProvision(preset.permissions)}
                            title={preset.description}
                            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#c59b27] text-left cursor-pointer transition-all"
                          >
                            <div className="text-[11.5px] font-extrabold text-[#090e1a]">{preset.label}</div>
                            <div className="text-[10px] text-slate-500">{preset.permissions.length} perms</div>
                          </button>
                        ))}
                      </div>

                      {/* Grouped Permission Checklists */}
                      <div className="space-y-4">
                        {permissionGroups.map(([groupName, items]) => (
                          <div key={groupName} className="space-y-2">
                            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                              {groupName}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {items.map((perm) => {
                                const isChecked = !!selectedPermissions[perm.key];
                                return (
                                  <div
                                    key={perm.key}
                                    onClick={() =>
                                      setSelectedPermissions((prev) => ({
                                        ...prev,
                                        [perm.key]: !prev[perm.key],
                                      }))
                                    }
                                    className={`p-3 rounded-xl border cursor-pointer flex items-start justify-between gap-2.5 transition-all ${
                                      isChecked
                                        ? "bg-[#fffbf0] border-[#c59b27] ring-1 ring-[#c59b27]/25"
                                        : "bg-white border-slate-200 hover:border-slate-300"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      name={`perm_${perm.key}`}
                                      checked={isChecked}
                                      onChange={() => {}}
                                      className="sr-only"
                                    />
                                    <div className="flex items-start gap-2.5 min-w-0">
                                      <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                                        {getDomainIcon(perm.key)}
                                      </div>
                                      <div className="min-w-0">
                                        <div className="text-xs font-bold text-[#090e1a] leading-snug">
                                          {perm.label}
                                        </div>
                                        <div className="text-[10.5px] text-slate-500 leading-snug mt-0.5">
                                          {perm.description}
                                        </div>
                                      </div>
                                    </div>
                                    <div
                                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                                        isChecked
                                          ? "bg-[#c59b27] border-[#c59b27] text-white"
                                          : "border-slate-300 bg-slate-50"
                                      }`}
                                    >
                                      {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3">
              <AdminButton type="button" variant="secondary" onClick={() => setActiveTab("directory")}>
                Cancel
              </AdminButton>
              <AdminButton
                type="submit"
                variant="primary"
                isLoading={isSubmitting}
                icon={<UserPlus className="w-4 h-4" />}
              >
                Create Staff Account
              </AdminButton>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: GROUPED PERMISSIONS MATRIX */}
      {activeTab === "matrix" && (
        <div className="admin-data-card p-6 space-y-5">
          <div className="pb-3 border-b border-slate-100">
            <h2 className="font-heading text-base font-extrabold text-[#090e1a] mb-0.5">
              Module Permissions &amp; Location Enforcement Matrix
            </h2>
            <p className="text-xs text-slate-500 mb-0">
              All {allPermissions.length} RBAC keys and location boundaries are validated on Server Pages, AdminShell, and API endpoints.
            </p>
          </div>

          <div className="space-y-5">
            {permissionGroups.map(([groupName, items]) => (
              <div key={groupName} className="space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-0">
                  {groupName}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {items.map((perm) => (
                    <div
                      key={perm.key}
                      className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 flex items-start gap-3"
                    >
                      <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                        {getDomainIcon(perm.key)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-bold text-[#090e1a] mb-0">{perm.label}</h4>
                          <span className="font-mono text-[10px] text-[#78550d] bg-[#fdf5dd] px-2 py-0.5 rounded-full border border-[#e6cf8b]">
                            {perm.key}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 mb-0 leading-snug">{perm.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: SECURITY MODEL */}
      {activeTab === "security" && (
        <div className="admin-data-card p-6 space-y-5">
          <div className="pb-3 border-b border-slate-100">
            <h2 className="font-heading text-base font-extrabold text-[#090e1a] mb-0.5">
              Security &amp; Location Isolation Controls
            </h2>
            <p className="text-xs text-slate-500 mb-0">
              Every permission, password, session, and hub assignment change immediately revokes old tokens and records an audit trail.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-[#090e1a] text-white space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#f7d58b]">
                Location-Wise Isolation
              </span>
              <h3 className="text-sm font-bold text-white mb-0">Hub-Scoped Queries &amp; APIs</h3>
              <p className="text-[11.5px] text-slate-300 leading-relaxed mb-0">
                Hub-scoped staff only see cars, bookings, invoices, payments, KYC documents, customers, and leads belonging to their assigned locations; cross-hub requests return HTTP 403.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Session Invalidation
              </span>
              <h3 className="text-sm font-bold text-[#090e1a] mb-0">Instant Token Revocation</h3>
              <p className="text-[11.5px] text-slate-600 leading-relaxed mb-0">
                Changing permissions, hub assignments, password, or active status revokes all active sessions in tbl_sessions automatically.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Password Hashing
              </span>
              <h3 className="text-sm font-bold text-[#090e1a] mb-0">Argon2id + Full Audit Log</h3>
              <p className="text-[11.5px] text-slate-600 leading-relaxed mb-0">
                Salted Argon2id password storage plus immutable before/after audit diffs in tbl_audit_logs on every staff update.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* INSPECT STAFF MODAL */}
      <AdminModal
        isOpen={Boolean(inspectingUser)}
        onClose={() => setInspectingUser(null)}
        title={inspectingUser ? inspectingUser.name : "Staff Access"}
        subtitle={inspectingUser ? `@${inspectingUser.username} · ${inspectingUser.email}` : undefined}
        size="lg"
      >
        {inspectingUser && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10.5px] font-bold uppercase text-slate-400 mb-1">Role Tier</div>
                <AdminBadge variant={inspectingUser.role === "superadmin" ? "brand" : "info"}>
                  {inspectingUser.role === "superadmin" ? "Superadmin (*)" : "Operational Staff"}
                </AdminBadge>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10.5px] font-bold uppercase text-slate-400 mb-1">Hub Access Scope</div>
                {renderHubBadges(inspectingUser)}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase text-slate-500">
                Authorized Module Permissions
              </div>
              {inspectingUser.role === "superadmin" ? (
                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900">
                  Superadmin has unrestricted wildcard access across all {allPermissions.length} modules and all rental hubs.
                </div>
              ) : inspectingUser.permissions.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 italic">
                  No operational permissions assigned.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto">
                  {inspectingUser.permissions.map((permKey) => {
                    const meta = allPermissions.find((p) => p.key === permKey);
                    return (
                      <div key={permKey} className="p-3 rounded-xl bg-white border border-slate-200 flex items-center gap-2.5">
                        {getDomainIcon(permKey)}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#090e1a] truncate">
                            {meta?.label || permKey}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500">{permKey}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </AdminModal>

      {/* EDIT STAFF MODAL */}
      <AdminModal
        isOpen={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title={editingUser ? `Edit Access: ${editingUser.name}` : "Edit Staff"}
        subtitle={editingUser ? `@${editingUser.username} · ${editingUser.email}` : undefined}
        size="lg"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <AdminButton type="button" variant="secondary" onClick={() => setEditingUser(null)}>
              Cancel
            </AdminButton>
            <AdminButton type="submit" form="staff-edit-form" variant="primary" isLoading={isSavingEdit}>
              Save Changes
            </AdminButton>
          </div>
        }
      >
        {editingUser && (
          <form id="staff-edit-form" onSubmit={handleSaveEdit} className="space-y-4">
            {editError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#c59b27]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Role Tier
                </label>
                <select
                  value={editRole}
                  disabled={
                    currentAdminRole !== "superadmin" ||
                    currentAdminEmail === editingUser.email
                  }
                  onChange={(e) =>
                    setEditRole(e.target.value === "superadmin" ? "superadmin" : "staff")
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white disabled:bg-slate-50"
                >
                  <option value="staff">Operational Staff</option>
                  {currentAdminRole === "superadmin" && (
                    <option value="superadmin">Superadmin (*)</option>
                  )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Reset Password (Optional)
                </label>
                <input
                  type="password"
                  minLength={8}
                  placeholder="Leave blank to keep existing"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#c59b27]"
                />
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer mt-4 sm:mt-0">
                <input
                  type="checkbox"
                  disabled={currentAdminEmail === editingUser.email}
                  checked={editIsActive}
                  onChange={(e) => setEditIsActive(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <div>
                  <div className="text-xs font-bold text-slate-800">Account Active</div>
                  <div className="text-[11px] text-slate-500">Uncheck to suspend sign-in</div>
                </div>
              </label>
            </div>

            {editRole !== "superadmin" && (
              <>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">Hub / Location Access</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={currentAdminLocationIds !== null}
                        onClick={() => setEditLocationMode("all")}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                          currentAdminLocationIds !== null
                            ? "opacity-45 cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400"
                            : editLocationMode === "all"
                            ? "bg-[#090e1a] text-[#f7d58b] border-[#090e1a] cursor-pointer"
                            : "bg-white text-slate-700 border-slate-200 cursor-pointer"
                        }`}
                      >
                        All Hubs
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditLocationMode("scoped")}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                          editLocationMode === "scoped"
                            ? "bg-[#fffbf0] text-[#8d6910] border-[#c59b27]"
                            : "bg-white text-slate-700 border-slate-200"
                        }`}
                      >
                        Specific Hub(s)
                      </button>
                    </div>
                  </div>
                  {editLocationMode === "scoped" && (
                    <div className="flex flex-wrap gap-2">
                      {assignableLocations.map((loc) => {
                        const checked = editLocationIds.includes(loc.id);
                        const shortCity = loc.city.replace(/^Self Drive Car Rental in /i, "").trim();
                        return (
                          <button
                            key={loc.id}
                            type="button"
                            onClick={() => toggleEditLocation(loc.id)}
                            className={`px-3 py-1.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                              checked
                                ? "bg-[#090e1a] text-[#f7d58b] border-[#090e1a]"
                                : "bg-white text-slate-700 border-slate-200"
                            }`}
                          >
                            <MapPin className="w-3 h-3" />
                            <span>{shortCity} ({loc.name})</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-0">
                      Module Permissions
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {STAFF_ROLE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyPresetToEdit(preset.permissions)}
                          className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-amber-50 text-[10.5px] font-bold text-slate-700 border border-slate-200 cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto p-1">
                    {allPermissions.map((p) => {
                      const checked = Boolean(editPermissions[p.key]);
                      return (
                        <label
                          key={p.key}
                          className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                            checked
                              ? "bg-amber-50/60 border-[#c59b27]/50"
                              : "bg-white border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setEditPermissions((prev) => ({ ...prev, [p.key]: e.target.checked }))
                            }
                            className="mt-0.5 rounded border-slate-300"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-800">{p.label}</div>
                            <div className="text-[10.5px] font-mono text-slate-500">{p.key}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </form>
        )}
      </AdminModal>
    </div>
  );
}
