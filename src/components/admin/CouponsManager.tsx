"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  Tag,
  Ticket,
  Percent,
  Plus,
  Search,
  Check,
  Copy,
  Calendar,
  AlertCircle,
  Clock,
  TrendingDown,
  Sparkles,
  Users,
  Eye,
  Trash2,
  Edit2,
  ExternalLink,
  DollarSign,
  ShieldCheck,
  Power,
  Layers,
} from "lucide-react";
import {
  PageContainer,
  PageHeader,
  AdminCard,
  AdminButton,
  AdminBadge,
  AdminModal,
  AdminEmptyState,
  AdminPagination,
} from "@/components/admin/ui";

export interface SerializedCoupon {
  id: number;
  code: string;
  description: string | null;
  discount_type: string;
  discount_value: number;
  min_booking_amount: number;
  max_discount_amount: number | null;
  valid_from: string | null;
  valid_until: string | null;
  usage_limit: number | null;
  used_count: number;
  per_user_limit?: number | null;
  new_users_only?: boolean;
  applicable_platforms?: string;
  show_in_slider?: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  redemption_count: number;
  total_discount_given: number;
  recent_redemptions: {
    id: number;
    booking_code: string;
    full_name: string;
    phone: string;
    car_name: string | null;
    discount_amount: number;
    base_amount: number;
    total_amount: number;
    status: string;
    created_at: string;
  }[];
}

interface CouponsManagerProps {
  initialCoupons: SerializedCoupon[];
  canManage: boolean;
}

export default function CouponsManager({ initialCoupons, canManage }: CouponsManagerProps) {
  const [coupons, setCoupons] = useState<SerializedCoupon[]>(initialCoupons);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "percentage" | "fixed">("all");
  const [couponPage, setCouponPage] = useState(1);
  const COUPONS_PAGE_SIZE = 9;
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Modal States
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<SerializedCoupon | null>(null);
  const [selectedCouponForDossier, setSelectedCouponForDossier] = useState<SerializedCoupon | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const emptyFormData = {
    code: "",
    description: "",
    discount_type: "percentage",
    discount_value: 10,
    min_booking_amount: 3000,
    max_discount_amount: 1500,
    usage_limit: 100,
    per_user_limit: 1,
    new_users_only: false,
    applicable_platforms: ["web", "android", "ios"],
    show_in_slider: false,
    valid_until: "",
  };

  // Form State for Create/Edit Coupon
  const [formData, setFormData] = useState(emptyFormData);

  const openCreateModal = () => {
    setEditingCoupon(null);
    setActionError(null);
    setFormData(emptyFormData);
    setIsCreateModalOpen(true);
  };

  const openEditModal = (coupon: SerializedCoupon) => {
    setEditingCoupon(coupon);
    setActionError(null);
    setFormData({
      code: coupon.code,
      description: coupon.description || "",
      discount_type: coupon.discount_type || "percentage",
      discount_value: Number(coupon.discount_value || 0),
      min_booking_amount: Number(coupon.min_booking_amount || 0),
      max_discount_amount: coupon.max_discount_amount ? Number(coupon.max_discount_amount) : 0,
      usage_limit: coupon.usage_limit ? Number(coupon.usage_limit) : 0,
      per_user_limit: coupon.per_user_limit ? Number(coupon.per_user_limit) : 0,
      new_users_only: Boolean(coupon.new_users_only),
      applicable_platforms: coupon.applicable_platforms
        ? coupon.applicable_platforms.split(",").map((p) => p.trim()).filter(Boolean)
        : ["web", "android", "ios"],
      show_in_slider: Boolean(coupon.show_in_slider),
      valid_until: coupon.valid_until ? coupon.valid_until.slice(0, 10) : "",
    });
    setIsCreateModalOpen(true);
  };

  // Calculate Metrics
  const metrics = useMemo(() => {
    const activeCoupons = coupons.filter((c) => c.is_active);
    const totalRedemptions = coupons.reduce((sum, c) => sum + c.used_count, 0);
    const totalSavingsGiven = coupons.reduce((sum, c) => sum + c.total_discount_given, 0);

    // Most popular coupon
    const sortedByUse = [...coupons].sort((a, b) => b.used_count - a.used_count);
    const mostPopular = sortedByUse.length > 0 && sortedByUse[0].used_count > 0 ? sortedByUse[0] : null;

    return {
      activeCount: activeCoupons.length,
      totalRedemptions,
      totalSavingsGiven,
      mostPopularCode: mostPopular ? mostPopular.code : "None yet",
      mostPopularCount: mostPopular ? mostPopular.used_count : 0,
    };
  }, [coupons]);

  // Filtered List
  const filteredCoupons = useMemo(() => {
    return coupons.filter((c) => {
      if (statusFilter === "active" && !c.is_active) return false;
      if (statusFilter === "inactive" && c.is_active) return false;
      if (typeFilter !== "all" && c.discount_type !== typeFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const codeMatch = c.code.toLowerCase().includes(q);
        const descMatch = (c.description || "").toLowerCase().includes(q);
        if (!codeMatch && !descMatch) return false;
      }
      return true;
    });
  }, [coupons, statusFilter, typeFilter, searchQuery]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(text);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  // Toggle Active / Inactive
  const handleToggleStatus = async (coupon: SerializedCoupon) => {
    if (!canManage) return;
    try {
      const res = await fetch("/api/v1/admin/coupons", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: coupon.id,
          is_active: !coupon.is_active,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setCoupons((prev) =>
          prev.map((c) => (c.id === coupon.id ? { ...c, is_active: !coupon.is_active } : c))
        );
      } else {
        setActionError(data.error || "Failed to update coupon status");
      }
    } catch (err: any) {
      setActionError(err.message || "Network error");
    }
  };

  // Soft Delete Coupon
  const handleDeleteCoupon = async (coupon: SerializedCoupon) => {
    if (!canManage) return;
    if (!confirm(`Are you sure you want to retire coupon '${coupon.code}'? Customers will no longer be able to use it.`)) {
      return;
    }

    try {
      const res = await fetch(`/api/v1/admin/coupons?id=${coupon.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        setCoupons((prev) => prev.filter((c) => c.id !== coupon.id));
      } else {
        setActionError(data.error || "Failed to delete coupon");
      }
    } catch (err: any) {
      setActionError(err.message || "Network error");
    }
  };

  // Create or Update Coupon Submit
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setActionError(null);
    setIsSubmitting(true);

    try {
      const isEdit = Boolean(editingCoupon);
      const payload = isEdit
        ? {
            id: editingCoupon!.id,
            description: formData.description,
            discount_type: formData.discount_type,
            discount_value: formData.discount_value,
            min_booking_amount: formData.min_booking_amount,
            max_discount_amount: formData.max_discount_amount || null,
            usage_limit: formData.usage_limit || null,
            per_user_limit: formData.per_user_limit || null,
            new_users_only: formData.new_users_only,
            applicable_platforms: formData.applicable_platforms,
            show_in_slider: formData.show_in_slider,
            valid_until: formData.valid_until || null,
          }
        : formData;

      const res = await fetch("/api/v1/admin/coupons", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        const saved = data.data;
        if (isEdit && editingCoupon) {
          setCoupons((prev) =>
            prev.map((c) =>
              c.id === editingCoupon.id
                ? {
                    ...c,
                    description: saved.description,
                    discount_type: saved.discount_type,
                    discount_value: Number(saved.discount_value),
                    min_booking_amount: saved.min_booking_amount ? Number(saved.min_booking_amount) : 0,
                    max_discount_amount: saved.max_discount_amount ? Number(saved.max_discount_amount) : null,
                    valid_until: saved.valid_until,
                    usage_limit: saved.usage_limit,
                    per_user_limit: saved.per_user_limit,
                    new_users_only: saved.new_users_only,
                    applicable_platforms: saved.applicable_platforms,
                    show_in_slider: saved.show_in_slider,
                    updated_at: saved.updated_at,
                  }
                : c
            )
          );
        } else {
          setCoupons((prev) => [
            {
              id: saved.id,
              code: saved.code,
              description: saved.description,
              discount_type: saved.discount_type,
              discount_value: Number(saved.discount_value),
              min_booking_amount: saved.min_booking_amount ? Number(saved.min_booking_amount) : 0,
              max_discount_amount: saved.max_discount_amount ? Number(saved.max_discount_amount) : null,
              valid_from: saved.valid_from,
              valid_until: saved.valid_until,
              usage_limit: saved.usage_limit,
              used_count: 0,
              per_user_limit: saved.per_user_limit,
              new_users_only: saved.new_users_only,
              applicable_platforms: saved.applicable_platforms,
              show_in_slider: saved.show_in_slider,
              is_active: saved.is_active,
              created_at: saved.created_at,
              updated_at: saved.updated_at,
              redemption_count: 0,
              total_discount_given: 0,
              recent_redemptions: [],
            },
            ...prev,
          ]);
        }
        setIsCreateModalOpen(false);
        setEditingCoupon(null);
        setFormData(emptyFormData);
      } else {
        setActionError(data.error || `Failed to ${isEdit ? "update" : "create"} promo code`);
      }
    } catch (err: any) {
      setActionError(err.message || "Network error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageContainer>
      {/* Top Header */}
      <PageHeader
        eyebrow="Marketing & Discounts"
        title="Promotional Coupons & Discounts"
        description="Manage promotional discount codes, enforce minimum booking thresholds, and view customer redemptions."
        icon={<Tag className="w-5 h-5" />}
        actions={
          canManage ? (
            <AdminButton
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={openCreateModal}
            >
              Create Promo Coupon
            </AdminButton>
          ) : undefined
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <AdminCard className="p-4 bg-white border border-gray-100 shadow-sm rounded-xl">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Active Promo Codes
              </p>
              <h3 className="text-2xl font-bold text-gray-900 mt-1">{metrics.activeCount}</h3>
              <p className="text-xs text-emerald-600 font-medium mt-0.5">Live on customer booking</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Tag className="w-5 h-5" />
            </div>
          </div>
        </AdminCard>

        <AdminCard className="p-4 bg-white border border-gray-100 shadow-sm rounded-xl">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Total Redemptions
              </p>
              <h3 className="text-2xl font-bold text-gray-900 mt-1">
                {metrics.totalRedemptions.toLocaleString("en-IN")}
              </h3>
              <p className="text-xs text-sky-700 font-medium mt-0.5">Times applied by clients</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
              <Ticket className="w-5 h-5" />
            </div>
          </div>
        </AdminCard>

        <AdminCard className="p-4 bg-white border border-gray-100 shadow-sm rounded-xl">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Total Discount Granted
              </p>
              <h3 className="text-2xl font-bold text-gray-900 mt-1">
                ₹{metrics.totalSavingsGiven.toLocaleString("en-IN")}
              </h3>
              <p className="text-xs text-amber-600 font-medium mt-0.5">Deducted from gross bills</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <TrendingDown className="w-5 h-5" />
            </div>
          </div>
        </AdminCard>

        <AdminCard className="p-4 bg-white border border-gray-100 shadow-sm rounded-xl">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Top Performing Coupon
              </p>
              <h3 className="text-xl font-bold text-gray-900 mt-1 truncate">
                {metrics.mostPopularCode}
              </h3>
              <p className="text-xs text-gray-500 font-medium mt-0.5">
                {metrics.mostPopularCount} successful bookings
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#fdf5dd] text-[#8d6910] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
          </div>
        </AdminCard>
      </div>

      {/* Filter Toolbar */}
      <div className="admin-filter-shell mb-5 flex flex-col lg:flex-row gap-3 justify-between items-stretch lg:items-center">
        {/* Status Tabs & Type Selector */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="admin-pill-bar admin-pill-bar--sm" role="tablist" aria-label="Filter coupons by status">
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === "all"}
              onClick={() => {
                setStatusFilter("all");
                setCouponPage(1);
              }}
              className={`admin-pill-btn ${statusFilter === "all" ? "active" : ""}`}
            >
              All Status
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === "active"}
              onClick={() => {
                setStatusFilter("active");
                setCouponPage(1);
              }}
              className={`admin-pill-btn ${statusFilter === "active" ? "active" : ""}`}
            >
              Active Only
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === "inactive"}
              onClick={() => {
                setStatusFilter("inactive");
                setCouponPage(1);
              }}
              className={`admin-pill-btn ${statusFilter === "inactive" ? "active" : ""}`}
            >
              Inactive / Expired
            </button>
          </div>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as any);
              setCouponPage(1);
            }}
            className="h-9 px-3 text-xs font-semibold border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-[#c59b27]"
          >
            <option value="all">All Discount Types</option>
            <option value="percentage">Percentage (%)</option>
            <option value="fixed">Flat Cash Off (₹)</option>
          </select>
        </div>

        {/* Search */}
        <div className="relative w-full lg:w-72 shrink-0">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            id="admin-search-coupons"
            name="admin-search-coupons"
            type="text"
            placeholder="Search coupon code or description..."
            aria-label="Search coupon code or description"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCouponPage(1);
            }}
            className="w-full h-9 pl-8 pr-4 text-xs font-medium border border-slate-200 bg-slate-50 rounded-xl focus:bg-white focus:outline-none focus:border-[#c59b27]"
          />
        </div>
      </div>

      {/* Coupons Card Grid + Pagination */}
      {filteredCoupons.length === 0 ? (
        <AdminEmptyState
          title="No Coupons Found"
          description="No promotional coupons match your current filters or search query."
          action={
            canManage ? (
              <AdminButton
                variant="primary"
                icon={<Plus className="w-4 h-4" />}
                onClick={openCreateModal}
              >
                Create First Promo Code
              </AdminButton>
            ) : undefined
          }
        />
      ) : (
        (() => {
          const totalPages = Math.max(1, Math.ceil(filteredCoupons.length / COUPONS_PAGE_SIZE));
          const safePage = Math.min(couponPage, totalPages);
          const pagedCoupons = filteredCoupons.slice(
            (safePage - 1) * COUPONS_PAGE_SIZE,
            safePage * COUPONS_PAGE_SIZE
          );

          return (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {pagedCoupons.map((coupon, idx) => {
                  const serialNo = (safePage - 1) * COUPONS_PAGE_SIZE + idx + 1;
                  const isLimitReached = Boolean(coupon.usage_limit && coupon.used_count >= coupon.usage_limit);
                  const isExpired = Boolean(coupon.valid_until && new Date() > new Date(coupon.valid_until));
                  const pctUsed = coupon.usage_limit
                    ? Math.min(100, Math.round((coupon.used_count / coupon.usage_limit) * 100))
                    : 0;

                  return (
                    <div
                      key={coupon.id}
                      className="admin-data-card overflow-hidden flex flex-col justify-between"
                    >
                      {/* Luxury Voucher Top Ticket Header */}
                      <div
                        className="p-4 text-white relative overflow-hidden"
                        style={{
                          background: "linear-gradient(135deg, #090e1a 0%, #172138 100%)",
                          borderBottom: "2px dashed rgba(197, 155, 39, 0.35)",
                        }}
                      >
                        <div className="flex items-start justify-between gap-2 mb-2.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex items-center justify-center h-6 px-2 rounded-md bg-white/10 text-[#f7d58b] font-mono text-[10.5px] font-bold border border-white/15">
                              #{String(serialNo).padStart(2, "0")}
                            </span>
                            <span className="font-mono font-black text-sm tracking-wider px-3 py-1 bg-[#c59b27] text-[#090e1a] rounded-lg shadow-sm">
                              {coupon.code}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(coupon.code)}
                              className="p-1.5 rounded-lg text-slate-300 hover:text-[#f7d58b] hover:bg-white/10 cursor-pointer bg-transparent border-0 transition-colors"
                              title="Copy code"
                            >
                              {copiedCode === coupon.code ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>

                          <div className="shrink-0">
                            {isExpired ? (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-200 border border-rose-400/40">
                                Expired
                              </span>
                            ) : isLimitReached ? (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-200 border border-amber-400/40">
                                Limit Reached
                              </span>
                            ) : coupon.is_active ? (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 inline-flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                Active
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-white/10 text-slate-300 border border-white/15">
                                Inactive
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-end justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xl font-black text-[#f7d58b] tracking-tight leading-none">
                              {coupon.discount_type === "percentage"
                                ? `${coupon.discount_value}% OFF`
                                : `₹${coupon.discount_value.toLocaleString("en-IN")} FLAT OFF`}
                            </div>
                            {coupon.discount_type === "percentage" && coupon.max_discount_amount ? (
                              <div className="text-[11px] text-slate-300 mt-1">
                                Up to ₹{coupon.max_discount_amount.toLocaleString("en-IN")} max savings
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-300 mt-1">
                                Instant discount on eligible bookings
                              </div>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">Min Bill</span>
                            <span className="text-xs font-bold text-white">
                              ₹{coupon.min_booking_amount.toLocaleString("en-IN")}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Voucher Body */}
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-2.5">
                          {coupon.description && (
                            <p className="text-xs text-slate-600 line-clamp-2 mb-0 leading-relaxed">
                              {coupon.description}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5">
                            {coupon.new_users_only && (
                              <span className="text-[10px] font-bold px-2 py-0.5 bg-[#fdf5dd] text-[#78550d] border border-[#e6cf8b] rounded-full">
                                New Users Only
                              </span>
                            )}
                            {coupon.show_in_slider && (
                              <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-full">
                                Homepage Slider
                              </span>
                            )}
                            {coupon.per_user_limit ? (
                              <span className="text-[10px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                                {coupon.per_user_limit}x / user
                              </span>
                            ) : null}
                            {coupon.applicable_platforms && coupon.applicable_platforms !== "web,android,ios" && (
                              <span className="text-[10px] text-sky-800 bg-sky-50 px-2 py-0.5 rounded-full border border-sky-200 font-semibold">
                                {coupon.applicable_platforms
                                  .split(",")
                                  .map((p) => (p === "web" ? "Web" : p === "android" ? "Android" : "iOS"))
                                  .join(" • ")}
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                              <span className="text-[9.5px] font-bold uppercase text-slate-400 block">Validity</span>
                              <span className="font-bold text-[#090e1a] text-[11px] flex items-center gap-1 mt-0.5">
                                <Calendar className="w-3 h-3 text-[#c59b27] shrink-0" />
                                <span className="truncate">
                                  {coupon.valid_until
                                    ? new Date(coupon.valid_until).toLocaleDateString("en-IN", {
                                        day: "numeric",
                                        month: "short",
                                      })
                                    : "No expiry"}
                                </span>
                              </span>
                            </div>

                            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                              <span className="text-[9.5px] font-bold uppercase text-slate-400 block">Used Quota</span>
                              <div className="font-extrabold text-[#090e1a] text-[11px] mt-0.5">
                                {coupon.used_count} / {coupon.usage_limit || "∞"}
                              </div>
                              {coupon.usage_limit ? (
                                <div className="w-full bg-slate-200 rounded-full h-1 mt-1 overflow-hidden">
                                  <div
                                    className={`h-1 rounded-full ${isLimitReached ? "bg-rose-500" : "bg-emerald-500"}`}
                                    style={{ width: `${pctUsed}%` }}
                                  />
                                </div>
                              ) : null}
                            </div>

                            <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                              <span className="text-[9.5px] font-bold uppercase text-emerald-700 block">Saved</span>
                              <div className="font-black text-emerald-800 text-[11.5px] mt-0.5">
                                ₹{coupon.total_discount_given.toLocaleString("en-IN")}
                              </div>
                              <span className="text-[9.5px] text-emerald-700/80 block">
                                {coupon.redemption_count} trips
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Actions Footer */}
                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedCouponForDossier(coupon)}
                            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white hover:bg-[#fffdf7] text-[#090e1a] text-[11.5px] font-bold border border-slate-200 hover:border-[#c59b27] transition-all cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#c59b27]" />
                            <span>Redemptions ({coupon.redemption_count})</span>
                          </button>

                          {canManage && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditModal(coupon)}
                                className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#090e1a] text-[#f7d58b] hover:bg-slate-800 text-[11.5px] font-bold border-0 cursor-pointer transition-colors"
                                title="Edit promo code"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(coupon)}
                                className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer ${
                                  coupon.is_active
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                    : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
                                }`}
                                title={coupon.is_active ? "Deactivate promo" : "Activate promo"}
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCoupon(coupon)}
                                className="h-8 w-8 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
                                title="Retire promo code"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <AdminPagination
                currentPage={safePage}
                totalItems={filteredCoupons.length}
                pageSize={COUPONS_PAGE_SIZE}
                onPageChange={setCouponPage}
                itemLabel="coupons"
              />
            </>
          );
        })()
      )}

      {/* CREATE / EDIT COUPON MODAL */}
      <AdminModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setEditingCoupon(null);
        }}
        title={editingCoupon ? `Edit Coupon: ${editingCoupon.code}` : "Create Promotional Coupon"}
        size="md"
        footer={
          <div className="flex items-center justify-end gap-3 w-full">
            <AdminButton
              type="button"
              variant="secondary"
              onClick={() => {
                setIsCreateModalOpen(false);
                setEditingCoupon(null);
              }}
            >
              Cancel
            </AdminButton>
            <AdminButton type="submit" form="coupon-create-form" variant="primary" isLoading={isSubmitting}>
              {editingCoupon ? "Save Changes" : "Launch Coupon"}
            </AdminButton>
          </div>
        }
      >
        <form id="coupon-create-form" onSubmit={handleCreateSubmit} className="space-y-4">
          {actionError && (
            <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Coupon Code & Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Coupon Code *
              </label>
              <input
                type="text"
                required
                readOnly={Boolean(editingCoupon)}
                placeholder="e.g. PRIME2026"
                value={formData.code}
                onChange={(e) =>
                  setFormData({ ...formData, code: e.target.value.toUpperCase().replace(/\s+/g, "") })
                }
                className={`w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono font-bold tracking-wider uppercase focus:ring-2 focus:ring-[#C5A880]/50 focus:outline-none ${
                  editingCoupon ? "bg-gray-50 text-gray-500 cursor-not-allowed" : ""
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Discount Type *
              </label>
              <select
                value={formData.discount_type}
                onChange={(e) => setFormData({ ...formData, discount_type: e.target.value })}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-[#C5A880]/50 focus:outline-none"
              >
                <option value="percentage">Percentage Discount (%)</option>
                <option value="fixed">Flat Amount Off (₹)</option>
              </select>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
              Description / Public Offer Label
            </label>
            <input
              type="text"
              placeholder="e.g. Special 10% Monsoon Discount on Luxury Sedans"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#C5A880]/50 focus:outline-none"
            />
          </div>

          {/* Value & Cap */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                {formData.discount_type === "percentage" ? "Percentage Value (%) *" : "Flat Discount (₹) *"}
              </label>
              <input
                type="number"
                required
                min={1}
                max={formData.discount_type === "percentage" ? 100 : 100000}
                value={formData.discount_value}
                onChange={(e) => setFormData({ ...formData, discount_value: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#C5A880]/50 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Max Discount Cap (₹)
              </label>
              <input
                type="number"
                placeholder={formData.discount_type === "percentage" ? "e.g. 2500" : "N/A for flat"}
                disabled={formData.discount_type === "fixed"}
                value={formData.max_discount_amount || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    max_discount_amount: e.target.value ? Number(e.target.value) : 0,
                  })
                }
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm disabled:bg-gray-50 focus:ring-2 focus:ring-[#C5A880]/50 focus:outline-none"
              />
            </div>
          </div>

          {/* Minimum Spend & Total Usage Limit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Min Booking Amount (₹)
              </label>
              <input
                type="number"
                min={0}
                value={formData.min_booking_amount}
                onChange={(e) => setFormData({ ...formData, min_booking_amount: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#C5A880]/50 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Total Redemptions Cap
              </label>
              <input
                type="number"
                placeholder="Leave blank for unlimited"
                value={formData.usage_limit || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    usage_limit: e.target.value ? Number(e.target.value) : 0,
                  })
                }
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#C5A880]/50 focus:outline-none"
              />
            </div>
          </div>

          {/* Per-User Limit & Expiry Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Max Uses Per Customer
              </label>
              <input
                type="number"
                min={0}
                placeholder="0 = Unlimited"
                value={formData.per_user_limit || ""}
                onChange={(e) => setFormData({ ...formData, per_user_limit: e.target.value ? Number(e.target.value) : 0 })}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#C5A880]/50 focus:outline-none"
              />
              <p className="text-[11px] text-gray-400 mt-0.5">Set 0 or leave blank for unlimited per-user redemptions</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Validity Expiration Date (Optional)
              </label>
              <input
                type="date"
                value={formData.valid_until}
                onChange={(e) => setFormData({ ...formData, valid_until: e.target.value })}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#C5A880]/50 focus:outline-none"
              />
            </div>
          </div>

          {/* Platform Targeting Checkboxes */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
              Eligible Platforms
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { id: "web", label: "Website", icon: "🌐" },
                { id: "android", label: "Android App", icon: "🤖" },
                { id: "ios", label: "iOS App", icon: "🍏" },
              ].map((p) => {
                const isSelected = formData.applicable_platforms.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      const current = formData.applicable_platforms;
                      const next = isSelected
                        ? current.filter((x) => x !== p.id)
                        : [...current, p.id];
                      // Ensure at least one platform selected
                      if (next.length > 0) {
                        setFormData({ ...formData, applicable_platforms: next });
                      }
                    }}
                    className={`py-2 px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${
                      isSelected
                        ? "bg-[#C5A880]/15 border-[#C5A880] text-[#8C6D3F] font-semibold"
                        : "border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <span>{p.icon}</span>
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Promotion Options: New Users Only & Show in Slider */}
          <div className="space-y-2 pt-1 border-t border-gray-100">
            <label className="flex items-center gap-2.5 cursor-pointer text-xs font-medium text-gray-700 py-1">
              <input
                type="checkbox"
                checked={formData.new_users_only}
                onChange={(e) => setFormData({ ...formData, new_users_only: e.target.checked })}
                className="w-4 h-4 shrink-0 accent-[#c59b27] rounded border-gray-300"
              />
              <span>Restrict to First-Time Customers Only (0 prior completed bookings)</span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer text-xs font-medium text-gray-700 py-1">
              <input
                type="checkbox"
                checked={formData.show_in_slider}
                onChange={(e) => setFormData({ ...formData, show_in_slider: e.target.checked })}
                className="w-4 h-4 shrink-0 accent-[#c59b27] rounded border-gray-300"
              />
              <span>🌟 Show this coupon in Homepage Slider &amp; Promotional Offers Banner</span>
            </label>
          </div>

          {/* Live Preview Pill */}
          <div className="p-3 bg-amber-50/60 border border-amber-200/50 rounded-xl">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-900 mb-1">
              Customer Live Offer Preview
            </p>
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono font-bold bg-white px-2 py-0.5 rounded border border-amber-200 text-gray-900">
                {formData.code || "ENTER_CODE"}
              </span>
              <span className="font-semibold text-amber-900">
                {formData.discount_type === "percentage"
                  ? `${formData.discount_value}% OFF ${
                      formData.max_discount_amount ? `(up to ₹${formData.max_discount_amount})` : ""
                    }`
                  : `₹${formData.discount_value} FLAT OFF`}
              </span>
            </div>
          </div>
        </form>
      </AdminModal>

      {/* REDEMPTION DOSSIER MODAL */}
      {selectedCouponForDossier && (
        <AdminModal
          isOpen={!!selectedCouponForDossier}
          onClose={() => setSelectedCouponForDossier(null)}
          title={`Coupon Dossier: ${selectedCouponForDossier.code}`}
          size="lg"
        >
          <div className="space-y-4">
            {/* Header summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-gray-50 rounded-xl text-xs">
              <div>
                <span className="text-gray-400 block">Offer Structure</span>
                <span className="font-bold text-gray-800">
                  {selectedCouponForDossier.discount_type === "percentage"
                    ? `${selectedCouponForDossier.discount_value}% OFF`
                    : `₹${selectedCouponForDossier.discount_value} Flat`}
                </span>
              </div>
              <div>
                <span className="text-gray-400 block">Total Redemptions</span>
                <span className="font-bold text-gray-800">
                  {selectedCouponForDossier.used_count} bookings
                </span>
              </div>
              <div>
                <span className="text-gray-400 block">Total Client Savings</span>
                <span className="font-bold text-emerald-600">
                  ₹{selectedCouponForDossier.total_discount_given.toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            {/* Redemptions Table */}
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Customer Bookings Applying this Code ({selectedCouponForDossier.recent_redemptions.length})
            </h4>

            {selectedCouponForDossier.recent_redemptions.length === 0 ? (
              <div className="py-8 text-center text-xs text-gray-400">
                No customer bookings have applied this coupon yet.
              </div>
            ) : (
              <div className="max-h-80 overflow-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5 pr-1">
                {selectedCouponForDossier.recent_redemptions.map((redemption) => (
                  <div
                    key={redemption.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/admin/bookings?search=${redemption.booking_code}`}
                        className="font-mono font-bold text-[#8d6910] hover:underline flex items-center gap-1"
                      >
                        {redemption.booking_code}
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                      <span className="text-[11px] text-slate-400">
                        {new Date(redemption.created_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}
                      </span>
                    </div>
                    <div className="font-semibold text-[#090e1a]">
                      {redemption.full_name}{" "}
                      <span className="font-mono text-[11px] text-slate-500 font-normal">
                        ({redemption.phone})
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">{redemption.car_name || "Luxury Fleet"}</div>
                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/80">
                      <span className="font-bold text-emerald-700">
                        Saved -₹{redemption.discount_amount.toLocaleString("en-IN")}
                      </span>
                      <span className="font-bold text-[#090e1a]">
                        Bill ₹{redemption.total_amount.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </AdminModal>
      )}
    </PageContainer>
  );
}
