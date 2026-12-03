"use client";

import React, { useState, useEffect } from "react";
import PageHeader from "@/components/PageHeader";
import { SITE_CONFIG } from "@/data/siteConfig";

export default function ContactPage() {
  const [settings, setSettings] = useState({
    phone: SITE_CONFIG.phone,
    phoneRaw: SITE_CONFIG.phoneRaw,
    whatsapp: SITE_CONFIG.whatsapp,
    whatsappRaw: SITE_CONFIG.whatsappRaw,
    email: SITE_CONFIG.email,
  });

  useEffect(() => {
    fetch("/api/v1/cms/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.success && json.data?.site) {
          setSettings((prev) => ({
            ...prev,
            ...json.data.site,
          }));
        }
      })
      .catch((err) => console.error("Error loading contact settings:", err));
  }, []);

  const [handoverMode, setHandoverMode] = useState<"hub" | "delivery">("hub");
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    carType: "Toyota Innova Crysta / Fortuner 4x4",
    pickupCity: "Delhi - IGI Airport T3",
    deliveryAddress: "",
    message: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitSuccess(null);
    setSubmitError(null);

    try {
      const receiveDetails =
        handoverMode === "delivery"
          ? `Doorstep Delivery to: ${formData.deliveryAddress || "Address provided via WhatsApp"}`
          : `Hub Self-Pickup at: ${formData.pickupCity}`;

      const payload = {
        name: formData.name,
        phone: formData.phone,
        carType: formData.carType,
        pickupCity: handoverMode === "delivery" ? "Doorstep Delivery" : formData.pickupCity,
        message: `[Handover: ${receiveDetails}] ${formData.message}`.trim(),
      };

      // 1. Submit lead to database
      const res = await fetch("/api/v1/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to submit inquiry.");
      }

      setSubmitSuccess("Your inquiry has been successfully sent to our Priority Concierge! Opening WhatsApp...");

      // 2. Open WhatsApp for instant chat support
      const text = `*New Car Rental Inquiry*\n• *Customer:* ${formData.name}\n• *Phone:* ${formData.phone}\n• *Vehicle:* ${formData.carType}\n• *Receive Mode:* ${handoverMode === "delivery" ? "🚚 Doorstep Delivery" : "🏢 Hub Self-Pickup"}\n• *Location / Hub:* ${handoverMode === "delivery" ? formData.deliveryAddress : formData.pickupCity}\n• *Trip Notes:* ${formData.message || "Ready for instant booking quote"}`;
      const url = `https://api.whatsapp.com/send?phone=${settings.whatsappRaw || "919045301702"}&text=${encodeURIComponent(text)}`;
      window.open(url, "_blank");

      // Reset fields
      setFormData({
        name: "",
        phone: "",
        carType: "Toyota Innova Crysta / Fortuner 4x4",
        pickupCity: "Delhi - IGI Airport T3",
        deliveryAddress: "",
        message: "",
      });
    } catch (err: any) {
      setSubmitError(err.message || "An unexpected error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Contact PrimeRides"
        breadcrumb="Contact Concierge"
      />

      <section className="section-padding" style={{ background: "#fbfbfc" }}>
        <div className="container">
          <div className="row g-5 align-items-start">
            {/* Contact Information & NCR Hubs */}
            <div className="col-lg-5">
              <div className="section-header-block text-start mb-4">
                <span className="section-subtitle-tag" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <i className="fa-solid fa-headset"></i> 24/7 VIP Concierge
                </span>
                <h2 className="section-title-large" style={{ fontSize: "2rem", lineHeight: "1.25" }}>
                  We are Here To <span>Deliver Luxury 24/7</span>
                </h2>
                <p className="text-secondary" style={{ fontSize: "0.95rem" }}>
                  Reach our fleet dispatch for instant self-drive bookings, doorstep delivery across Delhi NCR &amp; Lucknow, or bespoke long-term rentals.
                </p>
              </div>

              {/* Contact Method Cards */}
              <div className="d-flex flex-column gap-3 mb-4">
                <div
                  className="p-3.5 rounded-4 d-flex gap-3 align-items-center transition-all"
                  style={{
                    background: "#ffffff",
                    border: "1px solid #eef2f6",
                    boxShadow: "0 4px 20px rgba(0,0,0,0.03)",
                  }}
                >
                  <div
                    style={{
                      width: "48px",
                      height: "48px",
                      borderRadius: "14px",
                      background: "rgba(197, 155, 39, 0.12)",
                      color: "#b88d22",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "20px",
                      flexShrink: 0,
                    }}
                  >
                    <i className="fa-solid fa-phone"></i>
                  </div>
                  <div>
                    <span className="text-uppercase fw-bold text-muted" style={{ fontSize: "0.72rem", letterSpacing: "0.08em" }}>
                      Direct Hotline
                    </span>
                    <h6 className="fw-bold mb-0">
                      <a
                        href={`tel:${settings.phoneRaw || "+919045301702"}`}
                        className="text-decoration-none"
                        style={{ color: "#0b0f19", fontSize: "1.05rem" }}
                      >
                        {settings.phone || "+91 90453 01702"}
                      </a>
                    </h6>
                    <span className="text-emerald-600 font-semibold" style={{ fontSize: "0.78rem" }}>
                      <span className="d-inline-block rounded-circle bg-success me-1" style={{ width: "6px", height: "6px" }}></span>
                      Live agents ready
                    </span>
                  </div>
                </div>

                <div
                  className="p-3.5 rounded-4 d-flex gap-3 align-items-center transition-all"
                  style={{
                    background: "#ffffff",
                    border: "1px solid #eef2f6",
                    boxShadow: "0 4px 20px rgba(0,0,0,0.03)",
                  }}
                >
                  <div
                    style={{
                      width: "48px",
                      height: "48px",
                      borderRadius: "14px",
                      background: "rgba(37, 211, 102, 0.12)",
                      color: "#16a34a",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "22px",
                      flexShrink: 0,
                    }}
                  >
                    <i className="fa-brands fa-whatsapp"></i>
                  </div>
                  <div>
                    <span className="text-uppercase fw-bold text-muted" style={{ fontSize: "0.72rem", letterSpacing: "0.08em" }}>
                      WhatsApp Priority Desk
                    </span>
                    <h6 className="fw-bold mb-0">
                      <a
                        href={`https://api.whatsapp.com/send?phone=${settings.whatsappRaw || "919045301702"}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-decoration-none text-dark"
                        style={{ fontSize: "1.05rem" }}
                      >
                        {settings.whatsapp || "+91 90453 01702"}
                      </a>
                    </h6>
                    <span className="text-muted" style={{ fontSize: "0.78rem" }}>Instant vehicle handover quotes in &lt; 3 mins</span>
                  </div>
                </div>

                <div
                  className="p-3.5 rounded-4 d-flex gap-3 align-items-center transition-all"
                  style={{
                    background: "#ffffff",
                    border: "1px solid #eef2f6",
                    boxShadow: "0 4px 20px rgba(0,0,0,0.03)",
                  }}
                >
                  <div
                    style={{
                      width: "48px",
                      height: "48px",
                      borderRadius: "14px",
                      background: "rgba(59, 130, 246, 0.12)",
                      color: "#2563eb",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "19px",
                      flexShrink: 0,
                    }}
                  >
                    <i className="fa-solid fa-envelope"></i>
                  </div>
                  <div>
                    <span className="text-uppercase fw-bold text-muted" style={{ fontSize: "0.72rem", letterSpacing: "0.08em" }}>
                      Email Inquiries
                    </span>
                    <h6 className="fw-bold mb-0">
                      <a
                        href={`mailto:${settings.email || "info@primerides.in"}`}
                        className="text-decoration-none text-dark"
                        style={{ fontSize: "1.05rem" }}
                      >
                        {settings.email || "info@primerides.in"}
                      </a>
                    </h6>
                    <span className="text-muted" style={{ fontSize: "0.78rem" }}>Corporate bookings, tax GST invoicing</span>
                  </div>
                </div>
              </div>

              {/* Operating Hubs Banner */}
              <div
                className="p-4 rounded-4"
                style={{
                  background: "linear-gradient(145deg, #0f172a 0%, #1e293b 100%)",
                  color: "#ffffff",
                  boxShadow: "0 10px 30px rgba(15, 23, 42, 0.12)",
                }}
              >
                <div className="d-flex align-items-center gap-2 mb-3">
                  <span
                    style={{
                      width: "28px",
                      height: "28px",
                      borderRadius: "8px",
                      background: "rgba(197, 155, 39, 0.25)",
                      color: "#eab308",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "13px",
                    }}
                  >
                    <i className="fa-solid fa-location-crosshairs"></i>
                  </span>
                  <h6 className="fw-bold mb-0 text-white" style={{ fontSize: "0.95rem" }}>
                    Physical Hubs &amp; Valet Stations
                  </h6>
                </div>
                <div className="d-flex flex-column gap-2.5" style={{ fontSize: "0.85rem" }}>
                  <div className="d-flex align-items-start gap-2">
                    <i className="fa-solid fa-plane-departure text-warning mt-1" style={{ fontSize: "0.75rem" }}></i>
                    <div>
                      <strong className="text-white">Delhi IGI Airport:</strong> Express Valet at Terminal 3 &amp; Aerocity Hub
                    </div>
                  </div>
                  <div className="d-flex align-items-start gap-2">
                    <i className="fa-solid fa-building text-warning mt-1" style={{ fontSize: "0.75rem" }}></i>
                    <div>
                      <strong className="text-white">Gurugram Hub:</strong> DLF Cyber City &amp; Golf Course Road
                    </div>
                  </div>
                  <div className="d-flex align-items-start gap-2">
                    <i className="fa-solid fa-city text-warning mt-1" style={{ fontSize: "0.75rem" }}></i>
                    <div>
                      <strong className="text-white">Lucknow Hub:</strong> Gomti Nagar &amp; Amausi Airport Valet
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Redesigned Quick Enquiry Luxury Form */}
            <div className="col-lg-7">
              <div
                className="p-4 p-md-5 rounded-4 position-relative"
                style={{
                  background: "#ffffff",
                  borderRadius: "28px",
                  border: "1px solid #e6eaf0",
                  borderTop: "4px solid #c59b27",
                  boxShadow: "0 20px 60px -15px rgba(15, 23, 42, 0.08)",
                }}
              >
                {/* Header with Priority Badge */}
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                  <div className="d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill" style={{ background: "rgba(197, 155, 39, 0.1)", color: "#b88d22", fontSize: "0.75rem", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" }}>
                    <span className="d-inline-block rounded-circle bg-amber-500 animate-pulse" style={{ width: "7px", height: "7px", background: "#c59b27" }}></span>
                    Concierge Express Desk
                  </div>
                  <div className="text-muted d-none d-sm-flex align-items-center gap-1.5" style={{ fontSize: "0.78rem" }}>
                    <i className="fa-regular fa-clock text-warning"></i>
                    <span>Response within ~3 minutes</span>
                  </div>
                </div>

                <h3 className="fw-bold mb-2 text-dark" style={{ fontSize: "1.65rem", letterSpacing: "-0.02em" }}>
                  Send Instant Rental Inquiry
                </h3>
                <p className="text-muted mb-4" style={{ fontSize: "0.88rem", lineHeight: "1.5" }}>
                  Fill out your itinerary to receive locked vehicle pricing, delivery confirmation, and direct reservation assistance on WhatsApp.
                </p>

                {submitSuccess && (
                  <div className="alert alert-success d-flex align-items-center gap-3 mb-4 rounded-3 p-3.5 shadow-sm border-0" style={{ background: "#dcfce7", color: "#166534" }}>
                    <i className="fa-solid fa-circle-check fs-4 text-success"></i>
                    <div>
                      <strong className="d-block">Inquiry Dispatched!</strong>
                      <span style={{ fontSize: "0.85rem" }}>{submitSuccess}</span>
                    </div>
                  </div>
                )}

                {submitError && (
                  <div className="alert alert-danger d-flex align-items-center gap-3 mb-4 rounded-3 p-3.5 shadow-sm border-0" style={{ background: "#fee2e2", color: "#991b1b" }}>
                    <i className="fa-solid fa-circle-exclamation fs-4 text-danger"></i>
                    <div>
                      <strong className="d-block">Submission Error</strong>
                      <span style={{ fontSize: "0.85rem" }}>{submitError}</span>
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmit}>
                  {/* Handover Preference Switcher: Hub Pickup vs Doorstep Delivery */}
                  <div className="mb-4">
                    <label className="fw-bold text-dark d-block mb-2" style={{ fontSize: "0.82rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                      Vehicle Handover Preference
                    </label>
                    <div className="row g-2">
                      <div className="col-6">
                        <button
                          type="button"
                          onClick={() => setHandoverMode("hub")}
                          className="w-100 p-3 rounded-3 text-start border transition-all"
                          style={{
                            background: handoverMode === "hub" ? "#fef9ee" : "#f8fafc",
                            borderColor: handoverMode === "hub" ? "#c59b27" : "#e2e8f0",
                            boxShadow: handoverMode === "hub" ? "0 4px 12px rgba(197, 155, 39, 0.15)" : "none",
                            cursor: "pointer",
                          }}
                        >
                          <div className="d-flex align-items-center justify-content-between mb-1">
                            <span className="fw-bold" style={{ fontSize: "0.88rem", color: handoverMode === "hub" ? "#92400e" : "#334155" }}>
                              🏢 Hub Self-Pickup
                            </span>
                            <span className="badge bg-success-subtle text-success border border-success-subtle" style={{ fontSize: "0.68rem" }}>
                              FREE
                            </span>
                          </div>
                          <span className="d-block text-muted" style={{ fontSize: "0.74rem" }}>
                            Airport T3 &amp; City Hub Desks
                          </span>
                        </button>
                      </div>

                      <div className="col-6">
                        <button
                          type="button"
                          onClick={() => setHandoverMode("delivery")}
                          className="w-100 p-3 rounded-3 text-start border transition-all"
                          style={{
                            background: handoverMode === "delivery" ? "#fef9ee" : "#f8fafc",
                            borderColor: handoverMode === "delivery" ? "#c59b27" : "#e2e8f0",
                            boxShadow: handoverMode === "delivery" ? "0 4px 12px rgba(197, 155, 39, 0.15)" : "none",
                            cursor: "pointer",
                          }}
                        >
                          <div className="d-flex align-items-center justify-content-between mb-1">
                            <span className="fw-bold" style={{ fontSize: "0.88rem", color: handoverMode === "delivery" ? "#92400e" : "#334155" }}>
                              🚚 Doorstep Delivery
                            </span>
                            <span className="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle" style={{ fontSize: "0.68rem" }}>
                              VIP VALET
                            </span>
                          </div>
                          <span className="d-block text-muted" style={{ fontSize: "0.74rem" }}>
                            Home, Hotel or Office Delivery
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="row g-3">
                    <div className="col-md-6">
                      <div className="booking-input-group">
                        <label className="booking-input-label" style={{ fontSize: "0.8rem", fontWeight: 700, color: "#1e293b" }}>
                          <i className="fa-solid fa-user text-warning me-1"></i> Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          className="form-control"
                          placeholder="e.g. Rahul Sharma"
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          style={{
                            padding: "12px 14px",
                            borderRadius: "12px",
                            borderColor: "#cbd5e1",
                            fontSize: "0.9rem",
                          }}
                        />
                      </div>
                    </div>

                    <div className="col-md-6">
                      <div className="booking-input-group">
                        <label className="booking-input-label" style={{ fontSize: "0.8rem", fontWeight: 700, color: "#1e293b" }}>
                          <i className="fa-brands fa-whatsapp text-success me-1"></i> WhatsApp Number *
                        </label>
                        <input
                          type="tel"
                          required
                          className="form-control"
                          placeholder="e.g. +91 98765 43210"
                          value={formData.phone}
                          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                          style={{
                            padding: "12px 14px",
                            borderRadius: "12px",
                            borderColor: "#cbd5e1",
                            fontSize: "0.9rem",
                          }}
                        />
                      </div>
                    </div>

                    <div className="col-md-6">
                      <div className="booking-input-group">
                        <label className="booking-input-label" style={{ fontSize: "0.8rem", fontWeight: 700, color: "#1e293b" }}>
                          <i className="fa-solid fa-car text-warning me-1"></i> Preferred Luxury Vehicle
                        </label>
                        <select
                          className="form-select"
                          value={formData.carType}
                          onChange={(e) => setFormData({ ...formData, carType: e.target.value })}
                          style={{
                            padding: "12px 14px",
                            borderRadius: "12px",
                            borderColor: "#cbd5e1",
                            fontSize: "0.9rem",
                          }}
                        >
                          <option value="Toyota Innova Crysta / Fortuner 4x4">Toyota Innova Crysta / Fortuner 4x4</option>
                          <option value="Toyota Fortuner 4x4 Luxury Edition">Toyota Fortuner 4x4 Luxury Edition</option>
                          <option value="Mahindra Thar 4x4 Convertible">Mahindra Thar 4x4 Convertible</option>
                          <option value="Hyundai Creta / Kia Seltos">Hyundai Creta / Kia Seltos</option>
                          <option value="Maruti Suzuki Baleno / Glanza">Maruti Suzuki Baleno / Glanza</option>
                          <option value="Honda City / Hyundai Verna Sedan">Honda City / Hyundai Verna Sedan</option>
                        </select>
                      </div>
                    </div>

                    <div className="col-md-6">
                      <div className="booking-input-group">
                        <label className="booking-input-label" style={{ fontSize: "0.8rem", fontWeight: 700, color: "#1e293b" }}>
                          <i className="fa-solid fa-map-location-dot text-warning me-1"></i>{" "}
                          {handoverMode === "delivery" ? "Doorstep Address / Landmark" : "Self-Pickup Hub Station"}
                        </label>
                        {handoverMode === "delivery" ? (
                          <input
                            type="text"
                            required
                            className="form-control"
                            placeholder="e.g. Aerocity Hotel / Golf Course Rd Gurugram"
                            value={formData.deliveryAddress}
                            onChange={(e) => setFormData({ ...formData, deliveryAddress: e.target.value })}
                            style={{
                              padding: "12px 14px",
                              borderRadius: "12px",
                              borderColor: "#cbd5e1",
                              fontSize: "0.9rem",
                            }}
                          />
                        ) : (
                          <select
                            className="form-select"
                            value={formData.pickupCity}
                            onChange={(e) => setFormData({ ...formData, pickupCity: e.target.value })}
                            style={{
                              padding: "12px 14px",
                              borderRadius: "12px",
                              borderColor: "#cbd5e1",
                              fontSize: "0.9rem",
                            }}
                          >
                            <option value="Delhi - IGI Airport T3 Valet">Delhi - IGI Airport T3 Valet</option>
                            <option value="Delhi - Aerocity Hub Station">Delhi - Aerocity Hub Station</option>
                            <option value="Delhi - Connaught Place (Central Hub)">Delhi - Connaught Place (Central Hub)</option>
                            <option value="Gurugram - DLF Cyber City Hub">Gurugram - DLF Cyber City Hub</option>
                            <option value="Noida - Sector 18 Commercial Hub">Noida - Sector 18 Commercial Hub</option>
                            <option value="Lucknow - Gomti Nagar Hub Station">Lucknow - Gomti Nagar Hub Station</option>
                            <option value="Lucknow - Amausi Airport Valet">Lucknow - Amausi Airport Valet</option>
                          </select>
                        )}
                      </div>
                    </div>

                    <div className="col-12">
                      <div className="booking-input-group">
                        <label className="booking-input-label" style={{ fontSize: "0.8rem", fontWeight: 700, color: "#1e293b" }}>
                          <i className="fa-solid fa-calendar-days text-warning me-1"></i> Trip Itinerary &amp; Special Requests
                        </label>
                        <textarea
                          rows={3}
                          className="form-control"
                          style={{
                            minHeight: "95px",
                            resize: "none",
                            padding: "12px 14px",
                            borderRadius: "12px",
                            borderColor: "#cbd5e1",
                            fontSize: "0.9rem",
                          }}
                          placeholder="e.g. 4 days roundtrip to Mussoorie / Agra from 20th Nov to 24th Nov. Need sanitized child seat."
                          value={formData.message}
                          onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                        />
                      </div>
                    </div>

                    {/* Trust Highlights Strip */}
                    <div className="col-12">
                      <div
                        className="p-3 rounded-3 d-flex flex-wrap justify-content-between align-items-center gap-2"
                        style={{ background: "#f8fafc", border: "1px dashed #cbd5e1", fontSize: "0.76rem", color: "#475569" }}
                      >
                        <span className="d-flex align-items-center gap-1.5">
                          <i className="fa-solid fa-shield-halved text-success"></i>
                          100% Commercial Insurance
                        </span>
                        <span className="d-flex align-items-center gap-1.5">
                          <i className="fa-solid fa-bolt text-warning"></i>
                          Zero Booking Advance
                        </span>
                        <span className="d-flex align-items-center gap-1.5">
                          <i className="fa-solid fa-car-side text-primary"></i>
                          Doorstep Handover Option
                        </span>
                      </div>
                    </div>

                    <div className="col-12 mt-3">
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-100 d-flex align-items-center justify-content-center gap-2 py-3 px-4 rounded-3 text-white fw-bold transition-all"
                        style={{
                          background: "linear-gradient(135deg, #c59b27 0%, #b88d22 100%)",
                          border: "none",
                          fontSize: "1rem",
                          letterSpacing: "0.02em",
                          cursor: isSubmitting ? "not-allowed" : "pointer",
                          boxShadow: "0 8px 24px rgba(197, 155, 39, 0.35)",
                          opacity: isSubmitting ? 0.8 : 1,
                        }}
                      >
                        {isSubmitting ? (
                          <>
                            <i className="fa-solid fa-spinner fa-spin"></i>
                            <span>Connecting Priority Concierge...</span>
                          </>
                        ) : (
                          <>
                            <span>Send Instant Inquiry on WhatsApp</span>
                            <i className="fa-brands fa-whatsapp fs-5"></i>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
