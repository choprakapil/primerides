"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { formatIstDate } from "@/lib/dates";
import { computeBookingPaymentSummary } from "@/server/payments/accounting";

interface BookingItem {
  id: number;
  booking_number?: string;
  booking_code?: string;
  status: string;
  start_date: string | Date;
  end_date: string | Date;
  pickup_location?: string | null;
  drop_location?: string | null;
  total_amount?: any;
  coupon_code?: string | null;
  discount_amount?: any;
  car_name?: string | null;
  with_chauffeur?: boolean;
  payments?: Array<{
    id: number;
    amount: any;
    status: string;
    payment_method?: string | null;
  }>;
  car?: {
    id: number;
    name?: string;
    brand?: string | null;
    model?: string | null;
    category?: string | null;
    primary_image?: string | null;
    gallery_images?: any;
    image_url?: string | null;
    images?: any;
    fuel_type?: string | null;
    transmission?: string | null;
  } | null;
  location?: {
    name?: string;
  } | null;
  rental_plan?: {
    id: number;
    name: string;
    free_km?: number | null;
    extra_km_rate?: any;
  } | null;
  price_snapshot?: {
    base_rate?: any;
    security_deposit?: any;
    extra_km_rate?: any;
    tax_amount?: any;
    final_total?: any;
  } | null;
}

function resolveCarImage(car?: BookingItem["car"]): string {
  if (car?.primary_image && String(car.primary_image).trim()) return String(car.primary_image).trim();
  if (car?.image_url && String(car.image_url).trim()) return String(car.image_url).trim();
  if (Array.isArray(car?.gallery_images) && car.gallery_images.length > 0 && typeof car.gallery_images[0] === "string") {
    return car.gallery_images[0];
  }
  if (Array.isArray(car?.images) && car.images.length > 0 && typeof car.images[0] === "string") {
    return car.images[0];
  }
  return "/assets/img/cars/1.jpg";
}

interface BookingsListClientProps {
  bookings: BookingItem[];
  hasVerifiedDL: boolean;
}

export default function BookingsListClient({
  bookings,
  hasVerifiedDL,
}: BookingsListClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const legacyBookingCode = searchParams?.get("newBooking");
  const isJustConfirmed =
    searchParams?.get("confirmed") === "true" || Boolean(legacyBookingCode);
  const confirmedCode = searchParams?.get("bookingCode") || legacyBookingCode;
  const targetBookingIdParam = searchParams?.get("bookingId") || searchParams?.get("selected");
  const targetBookingId = targetBookingIdParam ? Number(targetBookingIdParam) : null;

  const [activeFilter, setActiveFilter] = useState<"all" | "active" | "completed" | "cancelled">(
    "all"
  );
  const [expandedId, setExpandedId] = useState<number | null>(targetBookingId);

  // Cancellation state
  const [bookingsState, setBookingsState] = useState<BookingItem[]>(bookings);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [cancelLoadingId, setCancelLoadingId] = useState<number | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  // Extend trip state
  const [extendingBookingId, setExtendingBookingId] = useState<number | null>(null);
  const [extendEndDateInput, setExtendEndDateInput] = useState("");
  const [extendReason, setExtendReason] = useState("");
  const [extendLoading, setExtendLoading] = useState(false);
  const [extendError, setExtendError] = useState<string | null>(null);
  const [extendSuccessMap, setExtendSuccessMap] = useState<Record<number, string>>({});

  // Coupon state
  const [couponInputs, setCouponInputs] = useState<Record<number, string>>({});
  const [couponLoadingId, setCouponLoadingId] = useState<number | null>(null);
  const [couponErrors, setCouponErrors] = useState<Record<number, string>>({});
  const [couponSuccesses, setCouponSuccesses] = useState<Record<number, string>>({});

  useEffect(() => {
    setBookingsState(bookings);
  }, [bookings]);

  useEffect(() => {
    if (targetBookingId) {
      setExpandedId(targetBookingId);
    }
  }, [targetBookingId]);

  async function handleApplyCoupon(bookingId: number) {
    const code = (couponInputs[bookingId] || "").trim();
    if (!code) return;
    setCouponLoadingId(bookingId);
    setCouponErrors((prev) => ({ ...prev, [bookingId]: "" }));
    setCouponSuccesses((prev) => ({ ...prev, [bookingId]: "" }));

    try {
      const res = await fetch(`/api/v1/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ couponCode: code }),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setCouponErrors((prev) => ({ ...prev, [bookingId]: data.error || "Failed to apply coupon." }));
      } else {
        setCouponSuccesses((prev) => ({ ...prev, [bookingId]: data.message || "Coupon applied successfully!" }));
        setBookingsState((prev) =>
          prev.map((b) =>
            b.id === bookingId
              ? {
                  ...b,
                  total_amount: data.data.total_amount,
                  coupon_code: data.data.coupon_code,
                  discount_amount: data.data.discount_amount,
                }
              : b
          )
        );
        router.refresh();
      }
    } catch {
      setCouponErrors((prev) => ({ ...prev, [bookingId]: "Network error. Please try again." }));
    } finally {
      setCouponLoadingId(null);
    }
  }

  async function handleExtendBooking(booking: BookingItem) {
    if (!extendEndDateInput) {
      setExtendError("Please select a new return date & time.");
      return;
    }
    setExtendLoading(true);
    setExtendError(null);
    try {
      const targetIso = new Date(extendEndDateInput).toISOString();
      const res = await fetch(`/api/v1/bookings/${booking.id}/extend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newEndDate: targetIso,
          reason: extendReason.trim() || undefined,
        }),
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setExtendError(json.error || "Unable to extend trip.");
        return;
      }
      setBookingsState((prev) =>
        prev.map((item) =>
          item.id === booking.id
            ? {
                ...item,
                end_date: json.data?.newEndDate || targetIso,
                total_amount: json.data?.booking?.total_amount ?? item.total_amount,
              }
            : item
        )
      );
      setExtendSuccessMap((prev) => ({
        ...prev,
        [booking.id]: json.message || "Trip extended successfully.",
      }));
      setExtendingBookingId(null);
      setExtendReason("");
      router.refresh();
    } catch {
      setExtendError("Network error while extending trip.");
    } finally {
      setExtendLoading(false);
    }
  }

  async function handleCancelBooking(bookingId: number) {
    setCancelLoadingId(bookingId);
    setCancelError(null);
    try {
      const res = await fetch(`/api/v1/bookings/${bookingId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason.trim() || undefined }),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) {
        setCancelError(data.error || "Failed to cancel reservation.");
        return;
      }
      setBookingsState((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: "cancelled" } : b))
      );
      setCancellingId(null);
      setCancelReason("");
      router.refresh();
    } catch {
      setCancelError("Network error. Please try again.");
    } finally {
      setCancelLoadingId(null);
    }
  }

  const filteredBookings = bookingsState.filter((b) => {
    if (activeFilter === "all") return true;
    if (activeFilter === "active") return ["pending", "confirmed", "active"].includes(b.status);
    if (activeFilter === "completed") return b.status === "completed";
    if (activeFilter === "cancelled") return b.status === "cancelled" || b.status === "expired";
    return true;
  });

  const getStatusBadge = (status: string) => {
    switch (status.toLowerCase()) {
      case "confirmed":
        return (
          <span className="badge px-2.5 py-1 rounded-pill" style={{ background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", fontWeight: 700 }}>
            Confirmed
          </span>
        );
      case "active":
        return (
          <span className="badge px-2.5 py-1 rounded-pill" style={{ background: "#eff6ff", color: "#1e40af", border: "1px solid #bfdbfe", fontWeight: 700 }}>
            Active On-Road
          </span>
        );
      case "completed":
        return (
          <span className="badge px-2.5 py-1 rounded-pill" style={{ background: "#f1f5f9", color: "#334155", border: "1px solid #cbd5e1", fontWeight: 700 }}>
            Completed
          </span>
        );
      case "cancelled":
        return (
          <span className="badge px-2.5 py-1 rounded-pill" style={{ background: "#fef2f2", color: "#991b1b", border: "1px solid #fecaca", fontWeight: 700 }}>
            Cancelled
          </span>
        );
      case "expired":
        return (
          <span className="badge px-2.5 py-1 rounded-pill" style={{ background: "#f1f5f9", color: "#475569", border: "1px solid #cbd5e1", fontWeight: 700 }}>
            Reservation Expired
          </span>
        );
      default:
        return (
          <span className="badge px-2.5 py-1 rounded-pill" style={{ background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a", fontWeight: 700 }}>
            Pending Payment
          </span>
        );
    }
  };

  return (
    <div className="py-2">
      {/* Celebration Banner after successful booking reservation */}
      {isJustConfirmed && (
        <div className="alert alert-success d-flex align-items-center gap-3 p-3.5 rounded-3 border-success mb-4 shadow-sm animate-in fade-in duration-300">
          <div className="avatar avatar-md rounded-circle bg-success text-white d-flex align-items-center justify-content-center shrink-0" style={{ width: "40px", height: "40px" }}>
            <i className="fi fi-rr-check text-lg"></i>
          </div>
          <div className="flex-grow-1">
            <div className="d-flex align-items-center gap-2">
              <strong className="text-dark fs-6">
                Booking #{confirmedCode || ""} Reserved Successfully!
              </strong>
              <span className="badge bg-success text-white">Confirmed</span>
            </div>
            <p className="text-muted text-xs mb-0 mt-0.5">
              Your ride is secured in our fleet hub. Please review your trip schedule below, apply any promotional discount coupons, upload your Driving License for instant verification, and complete payment.
            </p>
          </div>
        </div>
      )}

      {/* Filter Pills (Obsidian & Prime Gold theme; Book New Car CTA lives in the top header) */}
      <div className="d-flex flex-wrap align-items-center gap-2 mb-4">
        {[
          { id: "all" as const, label: `All (${bookingsState.length})` },
          {
            id: "active" as const,
            label: `Active & Upcoming (${
              bookingsState.filter((b) => ["pending", "confirmed", "active"].includes(b.status)).length
            })`,
          },
          {
            id: "completed" as const,
            label: `Completed (${bookingsState.filter((b) => b.status === "completed").length})`,
          },
          {
            id: "cancelled" as const,
            label: `Cancelled / Expired (${
              bookingsState.filter((b) => ["cancelled", "expired"].includes(b.status)).length
            })`,
          },
        ].map((tab) => {
          const isActive = activeFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={isActive ? "pr-portal-btn-obsidian" : "pr-portal-btn-outline"}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Bookings List */}
      {filteredBookings.length === 0 ? (
        <div className="bg-white rounded-4 border text-center py-5 px-4 mb-4 shadow-2xs">
          <div className="avatar avatar-xl rounded-circle bg-light text-muted mx-auto mb-3 d-flex align-items-center justify-content-center">
            <i className="fi fi-rr-calendar-check" style={{ fontSize: "30px" }}></i>
          </div>
          <h5 className="fw-bold text-dark mb-1">No Reservations Found</h5>
          <p className="text-muted text-sm mx-auto mb-4" style={{ maxWidth: "420px" }}>
            {activeFilter === "all"
              ? "You haven't reserved any vehicles yet. Explore our verified luxury fleet across Delhi NCR & Lucknow."
              : "No reservations match this filter."}
          </p>
          <Link href="/cars" className="pr-portal-btn-gold px-4 py-2">
            Browse Fleet
          </Link>
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {filteredBookings.map((b) => {
            const isExpanded = expandedId === b.id;
            const code = b.booking_number || b.booking_code || ("PR-" + b.id);
            const isDelivery =
              b.pickup_location?.toLowerCase().includes("doorstep") ||
              b.pickup_location?.toLowerCase().includes("delivery");
            const carImageUrl = resolveCarImage(b.car);
            const totalAmt = Number(b.total_amount || 0);
            const bookingSummary = computeBookingPaymentSummary(b.payments || [], totalAmt);
            const paidAmt = bookingSummary.netPaid;
            const balanceDue = bookingSummary.outstandingBalance;
            const canPayMore =
              !["cancelled", "expired"].includes(b.status) &&
              balanceDue > 0;

            return (
              <div key={b.id} className="bg-white border rounded-4 shadow-2xs overflow-hidden">
                {/* Clean Top Summary Header */}
                <div
                  className="px-3.5 px-sm-4 py-3 d-flex flex-wrap align-items-center justify-content-between gap-2 border-bottom"
                  style={{ background: "#fcfbf9", borderColor: "rgba(230, 215, 173, 0.7)" }}
                >
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <span
                      className="font-monospace fw-bold px-2.5 py-0.5 rounded-pill text-xs"
                      style={{
                        background: "#ffffff",
                        color: "#78550d",
                        border: "1px solid #e6d7ad",
                      }}
                    >
                      #{code}
                    </span>
                    {getStatusBadge(b.status)}
                    {b.with_chauffeur && (
                      <span className="badge rounded-pill bg-amber-50 text-amber-900 border border-amber-300 text-xs fw-semibold">
                        Chauffeur Driven
                      </span>
                    )}
                  </div>

                  <div className="d-flex align-items-center gap-3">
                    {paidAmt > 0 && balanceDue > 0 && (
                      <span
                        className="badge rounded-pill px-2.5 py-1 text-xs fw-semibold"
                        style={{ background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a" }}
                      >
                        Paid ₹{paidAmt.toLocaleString("en-IN")} &bull; Due ₹{balanceDue.toLocaleString("en-IN")}
                      </span>
                    )}
                    <span className="fw-bold text-[#090e1a] fs-5 tabular-nums">
                      ₹{totalAmt.toLocaleString("en-IN")}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : b.id)}
                      className="pr-portal-btn-outline"
                    >
                      {isExpanded ? "Hide Details" : "View Details"}
                    </button>
                  </div>
                </div>

                {/* Clean 3-Zone Card Body */}
                <div className="p-3.5 p-sm-4">
                  <div className="row g-3 align-items-center">
                    {/* Zone 1: Vehicle Image Thumbnail & Handover Mode */}
                    <div className="col-12 col-lg-5">
                      <div className="d-flex align-items-center gap-3">
                        <div
                          className="rounded-3 overflow-hidden border bg-light shrink-0"
                          style={{ width: "112px", height: "78px" }}
                        >
                          <img
                            src={carImageUrl}
                            alt={b.car?.model || b.car_name || "PrimeRides Vehicle"}
                            className="w-100 h-100 object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="d-flex flex-wrap align-items-center gap-1.5 mb-1">
                            <h5 className="fw-bold text-[#090e1a] mb-0 fs-6 text-truncate">
                              {b.car?.model || b.car?.name || b.car_name || "Self-Drive Vehicle"}
                            </h5>
                            <span
                              className={`badge rounded-pill text-[10.5px] fw-semibold ${
                                isDelivery
                                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                  : "bg-amber-50 text-amber-900 border border-amber-200"
                              }`}
                            >
                              {isDelivery ? "Doorstep Delivery" : "Hub Self-Pickup"}
                            </span>
                          </div>
                          <p className="text-muted mb-1 text-xs text-truncate">
                            {b.car?.fuel_type || "Petrol/Diesel"} • {b.car?.transmission || "Automatic"} • {b.rental_plan?.name || "Standard KM Package"}
                          </p>
                          <p className="text-dark mb-0 text-xs fw-medium text-truncate">
                            <i className="fa-solid fa-location-dot text-amber-600 me-1.5"></i>
                            <span>{b.pickup_location || b.location?.name || "Hub Pickup Station"}</span>
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Zone 2: Clean Trip Schedule Strip */}
                    <div className="col-12 col-lg-4">
                      <div className="p-2.5 px-3 rounded-3 bg-[#f8fafc] border d-flex flex-wrap align-items-center gap-2 gap-sm-3">
                        <div className="min-w-0">
                          <span className="text-muted d-block text-uppercase fw-semibold" style={{ fontSize: "10px", letterSpacing: "0.05em" }}>
                            Pickup
                          </span>
                          <span className="fw-bold text-[#090e1a] text-xs">
                            {formatIstDate(b.start_date)}
                          </span>
                        </div>
                        <i className="fi fi-rr-arrow-right text-muted"></i>
                        <div className="min-w-0">
                          <span className="text-muted d-block text-uppercase fw-semibold" style={{ fontSize: "10px", letterSpacing: "0.05em" }}>
                            Return
                          </span>
                          <span className="fw-bold text-[#090e1a] text-xs">
                            {formatIstDate(b.end_date)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Zone 3: Focused Actions (No duplicate Book Car / redundant CTAs) */}
                    <div className="col-12 col-lg-3 d-flex flex-wrap align-items-center justify-content-lg-end gap-2">
                      {canPayMore && (
                        <Link
                          href={`/account/payments?bookingId=${b.id}&checkout=1`}
                          className="pr-portal-btn-gold"
                        >
                          <i className="fi fi-rr-credit-card"></i>
                          <span>{paidAmt > 0 ? "Pay Balance" : "Pay Now"}</span>
                        </Link>
                      )}

                      {b.status === "expired" && (
                        <Link href="/cars" className="pr-portal-btn-gold">
                          <i className="fi fi-rr-refresh"></i>
                          <span>Rebook</span>
                        </Link>
                      )}

                      <Link
                        href={`/account/bookings/${b.id}/invoice`}
                        className="pr-portal-btn-outline"
                        title="View Official GST Tax Invoice"
                      >
                        <i className="fi fi-rr-file-invoice"></i>
                        <span>Tax Invoice</span>
                      </Link>

                      {["pending", "confirmed"].includes(b.status) && (
                        <button
                          type="button"
                          onClick={() => setCancellingId(b.id)}
                          className="pr-portal-btn-danger"
                        >
                          Cancel
                        </button>
                      )}
                      {["confirmed", "active"].includes(b.status) && (
                        <button
                          type="button"
                          onClick={() => {
                            const curEnd = new Date(b.end_date);
                            const nextEnd = new Date(curEnd.getTime() + 24 * 60 * 60 * 1000);
                            const localIso = new Date(nextEnd.getTime() - nextEnd.getTimezoneOffset() * 60000)
                              .toISOString()
                              .slice(0, 16);
                            setExtendEndDateInput(localIso);
                            setExtendReason("");
                            setExtendError(null);
                            setExtendingBookingId(b.id);
                          }}
                          className="pr-portal-btn-outline"
                        >
                          Extend Trip
                        </button>
                      )}
                    </div>
                  </div>
                  {extendSuccessMap[b.id] && (
                    <div className="alert alert-success py-2 px-3 mt-3 mb-0 text-xs">
                      {extendSuccessMap[b.id]}
                    </div>
                  )}

                  {/* Expanded Breakdown (Only shows additional details — no repeated CTAs) */}
                  {isExpanded && (
                    <div className="mt-3 pt-3 border-top">
                      <div className="row g-3">
                        <div className="col-12 col-md-6">
                          <div className="p-3 rounded-3 bg-[#f8fafc] border h-100 d-flex flex-column gap-2 text-xs">
                            <div className="fw-bold text-[#090e1a] text-uppercase" style={{ fontSize: "11px", letterSpacing: "0.05em" }}>
                              Handover &amp; Location Details
                            </div>
                            <div>
                              <span className="text-muted d-block">Mode</span>
                              <span className="text-dark fw-semibold">
                                {isDelivery
                                  ? "Doorstep Delivery (Delivered to your address)"
                                  : "Hub Self-Pickup (Collect directly at station desk)"}
                              </span>
                            </div>
                            <div>
                              <span className="text-muted d-block">Pickup Address</span>
                              <span className="text-dark fw-medium">{b.pickup_location || b.location?.name || "Delhi NCR Hub"}</span>
                            </div>
                            <div>
                              <span className="text-muted d-block">Return Location</span>
                              <span className="text-dark fw-medium">{b.drop_location || "Same as Pickup Location"}</span>
                            </div>
                          </div>
                        </div>

                        <div className="col-12 col-md-6">
                          <div className="p-3 rounded-3 bg-[#fcfbf9] border h-100 d-flex flex-column gap-2 text-xs" style={{ borderColor: "rgba(230, 215, 173, 0.8)" }}>
                            <div className="fw-bold text-[#78550d] text-uppercase" style={{ fontSize: "11px", letterSpacing: "0.05em" }}>
                              Plan Summary &amp; Documents
                            </div>
                            <div className="d-flex justify-content-between">
                              <span className="text-muted">Rental Package</span>
                              <span className="text-dark fw-semibold">{b.rental_plan?.name || "Standard KM Package"}</span>
                            </div>
                            <div className="d-flex justify-content-between">
                              <span className="text-muted">Free Kilometers Included</span>
                              <span className="text-dark fw-semibold">{b.rental_plan?.free_km || 300} KM</span>
                            </div>
                            <div className="d-flex justify-content-between pt-2 border-top">
                              <span className="fw-bold text-[#090e1a]">Total Booking Amount</span>
                              <span className="fw-bold text-[#936e16] fs-6 tabular-nums">
                                ₹{Number(b.total_amount || 0).toLocaleString("en-IN")}
                              </span>
                            </div>

                            {b.status === "pending" && (
                              <div className="pt-2 border-top">
                                <label className="text-muted d-block fw-bold mb-1" style={{ fontSize: "11px" }}>
                                  PROMO / COUPON CODE
                                </label>
                                {b.coupon_code ? (
                                  <div className="d-flex align-items-center justify-content-between p-2 rounded-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs">
                                    <span>
                                      Applied: <strong>{b.coupon_code}</strong>
                                    </span>
                                    <span className="badge rounded-pill bg-emerald-700 text-white">Active</span>
                                  </div>
                                ) : (
                                  <div>
                                    <div className="d-flex flex-wrap gap-2">
                                      <input
                                        type="text"
                                        placeholder="Enter code (e.g. PRIME10)"
                                        value={couponInputs[b.id] || ""}
                                        onChange={(e) =>
                                          setCouponInputs((prev) => ({
                                            ...prev,
                                            [b.id]: e.target.value.toUpperCase().replace(/\s+/g, ""),
                                          }))
                                        }
                                        className="form-control form-control-sm text-uppercase font-monospace fw-bold flex-1"
                                        style={{ minWidth: "150px" }}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => handleApplyCoupon(b.id)}
                                        disabled={couponLoadingId === b.id || !couponInputs[b.id]?.trim()}
                                        className="pr-portal-btn-obsidian"
                                      >
                                        {couponLoadingId === b.id ? "Applying..." : "Apply"}
                                      </button>
                                    </div>
                                    {couponErrors[b.id] && (
                                      <small className="text-danger d-block mt-1">{couponErrors[b.id]}</small>
                                    )}
                                    {couponSuccesses[b.id] && (
                                      <small className="text-success d-block mt-1">{couponSuccesses[b.id]}</small>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}

                            <div className="d-flex flex-wrap gap-2 pt-2 border-top mt-auto">
                              <a
                                href={`/api/v1/bookings/${b.id}/invoice`}
                                download={`Invoice-${(b.booking_code || b.booking_number || "PR").replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`}
                                className="pr-portal-btn-outline"
                              >
                                <i className="fi fi-rr-download"></i>
                                <span>Download PDF Invoice</span>
                              </a>
                              {!hasVerifiedDL && (
                                <Link href="/account/documents" className="pr-portal-btn-gold">
                                  <i className="fi fi-rr-id-badge"></i>
                                  <span>Verify Driving License</span>
                                </Link>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Extend Trip Dialog Inline */}
                  {extendingBookingId === b.id && (
                    <div className="mt-3 p-3 rounded-3 bg-[#fffdf7] border border-[#e6d7ad]">
                      <h6 className="fw-bold text-[#090e1a] mb-1">Extend Return Date &amp; Time</h6>
                      <p className="text-muted text-xs mb-2">
                        Availability is re-checked live across the fleet hub; additional days &amp; GST are added to your reservation balance.
                      </p>
                      {extendError && <div className="alert alert-danger py-1.5 px-3 text-xs mb-2">{extendError}</div>}
                      <div className="row g-2 mb-2">
                        <div className="col-12 col-sm-6">
                          <label className="text-muted text-xs fw-semibold d-block mb-1">New Return Date &amp; Time</label>
                          <input
                            type="datetime-local"
                            value={extendEndDateInput}
                            onChange={(e) => setExtendEndDateInput(e.target.value)}
                            className="form-control form-control-sm"
                          />
                        </div>
                        <div className="col-12 col-sm-6">
                          <label className="text-muted text-xs fw-semibold d-block mb-1">Note (optional)</label>
                          <input
                            type="text"
                            placeholder="e.g. Returning after evening flight"
                            value={extendReason}
                            onChange={(e) => setExtendReason(e.target.value)}
                            className="form-control form-control-sm"
                          />
                        </div>
                      </div>
                      <div className="d-flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleExtendBooking(b)}
                          disabled={extendLoading}
                          className="pr-portal-btn-gold"
                        >
                          {extendLoading ? "Checking availability..." : "Confirm Extension"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setExtendingBookingId(null)}
                          className="pr-portal-btn-outline"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Cancel Dialog Inline */}
                  {cancellingId === b.id && (
                    <div className="mt-3 p-3 rounded-3 bg-rose-50 border border-rose-200">
                      <h6 className="fw-bold text-rose-900 mb-1">Confirm Cancellation</h6>
                      <p className="text-muted text-xs mb-2">
                        Are you sure you want to cancel this booking? Any refundable balance is processed per policy.
                      </p>
                      {cancelError && <div className="alert alert-danger py-1.5 px-3 text-xs mb-2">{cancelError}</div>}
                      <input
                        type="text"
                        placeholder="Optional cancellation reason..."
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        className="form-control form-control-sm mb-2"
                      />
                      <div className="d-flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleCancelBooking(b.id)}
                          disabled={cancelLoadingId === b.id}
                          className="pr-portal-btn-danger"
                        >
                          {cancelLoadingId === b.id ? "Cancelling..." : "Confirm Cancel"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCancellingId(null)}
                          className="pr-portal-btn-outline"
                        >
                          Keep Reservation
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
