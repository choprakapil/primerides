"use client";

import React, { useState, useEffect } from "react";
import PageHeader from "@/components/PageHeader";
import HandoverModeSelector from "@/components/fleet/HandoverModeSelector";
import SiteIcon from "@/components/SiteIcon";
import { SITE_CONFIG } from "@/data/siteConfig";
import { DEFAULT_CONTACT_CONFIG, ContactConfig } from "@/types/siteSettings";

interface HubLocationOption {
  name: string;
  city: string;
  address?: string | null;
}

interface ContactPageClientProps {
  initialContact: ContactConfig;
  initialSite?: {
    phone?: string;
    phoneRaw?: string;
    whatsapp?: string;
    whatsappRaw?: string;
    email?: string;
  };
  initialVehicles?: string[];
  initialHubLocations?: HubLocationOption[];
  pageTitle?: string;
  breadcrumb?: string;
}

export default function ContactPageClient({
  initialContact,
  initialSite,
  initialVehicles = [],
  initialHubLocations = [],
  pageTitle = "Contact PrimeRides",
  breadcrumb = "Contact Concierge",
}: ContactPageClientProps) {
  const [settings, setSettings] = useState({
    phone: initialSite?.phone || initialContact.phone || SITE_CONFIG.phone,
    phoneRaw: initialSite?.phoneRaw || initialContact.phone || SITE_CONFIG.phoneRaw,
    whatsapp: initialSite?.whatsapp || initialContact.whatsapp || SITE_CONFIG.whatsapp,
    whatsappRaw: initialSite?.whatsappRaw || initialContact.whatsapp || SITE_CONFIG.whatsappRaw,
    email: initialSite?.email || initialContact.email || SITE_CONFIG.email,
  });
  const [contactCfg, setContactCfg] = useState<ContactConfig>({
    ...DEFAULT_CONTACT_CONFIG,
    ...initialContact,
  });

  const [vehicleOptions, setVehicleOptions] = useState<string[]>(initialVehicles);
  const [hubLocations, setHubLocations] = useState<HubLocationOption[]>(initialHubLocations);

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
        if (json?.success && json.data?.contact) {
          setContactCfg((prev) => ({
            ...prev,
            ...json.data.contact,
          }));
        }
      })
      .catch(() => {});

    if (initialVehicles.length === 0) {
      fetch("/api/v1/cars?limit=100")
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          const list = json?.data?.cars || json?.data || [];
          const names = Array.from(
            new Set(
              (Array.isArray(list) ? list : [])
                .map((c: any) => String(c?.name || "").replace(/\s+/g, " ").trim())
                .filter(Boolean)
            )
          );
          if (names.length > 0) setVehicleOptions(names);
        })
        .catch(() => {});
    }

    if (initialHubLocations.length === 0) {
      fetch("/api/v1/locations")
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          const list = json?.data?.locations || json?.data || [];
          if (Array.isArray(list) && list.length > 0) {
            setHubLocations(
              list.map((l: any) => ({ name: String(l?.name || ""), city: String(l?.city || ""), address: l?.address }))
            );
          }
        })
        .catch(() => {});
    }
  }, [initialVehicles.length, initialHubLocations.length]);

  const offices = Array.isArray(contactCfg.offices) ? contactCfg.offices : [];

  const pickupStationOptions = React.useMemo(() => {
    const items: string[] = [];
    for (const loc of hubLocations) {
      const label = loc.address
        ? `${loc.name} — ${loc.address}`
        : loc.name;
      if (label.trim()) items.push(label.trim());
    }
    for (const off of offices) {
      if (off.title?.trim()) items.push(off.title.trim());
    }
    if (items.length === 0) {
      items.push(
        "Delhi - IGI Airport Terminal 3",
        "Gurugram - Cyber City Hub",
        "Lucknow - CCS Airport"
      );
    }
    return Array.from(new Set(items));
  }, [hubLocations, offices]);

  const resolvedVehicleOptions = React.useMemo(() => {
    const base = vehicleOptions.length > 0 ? vehicleOptions : [
      "Toyota Innova Hycross",
      "Mahindra Scorpio-N",
      "Hyundai Creta",
      "Grand Vitara",
      "Maruti Suzuki Fronx",
      "Maruti Suzuki Baleno",
    ];
    return Array.from(new Set([...base, "Any Available Car / Need Recommendation"]));
  }, [vehicleOptions]);

  const [handoverMode, setHandoverMode] = useState<"hub" | "delivery">("hub");
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    email: "",
    carType: initialVehicles[0] || "Any Available Car / Need Recommendation",
    pickupCity: pickupStationOptions[0] || "Delhi - IGI Airport Terminal 3",
    deliveryAddress: "",
    message: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitWhatsAppUrl, setSubmitWhatsAppUrl] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitSuccess(null);
    setSubmitWhatsAppUrl(null);
    setSubmitError(null);

    try {
      const receiveDetails =
        handoverMode === "delivery"
          ? `Doorstep Delivery to: ${formData.deliveryAddress || "Address provided via WhatsApp"}`
          : `Hub Self-Pickup at: ${formData.pickupCity}`;

      const payload = {
        name: formData.name,
        phone: formData.phone,
        email: formData.email.trim() || undefined,
        carType: formData.carType,
        pickupCity: handoverMode === "delivery" ? "Doorstep Delivery" : formData.pickupCity,
        message: `[Handover: ${receiveDetails}] ${formData.message}`.trim(),
      };

      const res = await fetch("/api/v1/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to submit inquiry.");
      }

      const text = `*New Car Rental Inquiry*\n• *Customer:* ${formData.name}\n• *Phone:* ${formData.phone}${formData.email.trim() ? `\n• *Email:* ${formData.email.trim()}` : ""}\n• *Vehicle:* ${formData.carType}\n• *Receive Mode:* ${handoverMode === "delivery" ? "Doorstep Delivery" : "Hub Self-Pickup"}\n• *Location / Hub:* ${handoverMode === "delivery" ? formData.deliveryAddress : formData.pickupCity}\n• *Trip Notes:* ${formData.message || "Ready for instant booking quote"}`;
      const waDigits = (settings.whatsappRaw || contactCfg.whatsapp || SITE_CONFIG.whatsappRaw).replace(/[^0-9]/g, "");
      const url = `https://api.whatsapp.com/send?phone=${waDigits}&text=${encodeURIComponent(text)}`;
      setSubmitWhatsAppUrl(url);
      setSubmitSuccess(
        "Your inquiry has been saved for our Priority Concierge."
      );
      window.open(url, "_blank", "noopener,noreferrer");

      setFormData({
        name: "",
        phone: "",
        email: "",
        carType: resolvedVehicleOptions[0] || "Any Available Car / Need Recommendation",
        pickupCity: pickupStationOptions[0] || "Delhi - IGI Airport Terminal 3",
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
        title={pageTitle}
        breadcrumb={breadcrumb}
        containerClassName="pt-20 md:pt-28 pb-2"
      />

      <section className="py-4 py-md-5" style={{ background: "#fbfbfc" }}>
        <div className="container">
          <div className="row g-4 align-items-start">
            {/* Contact Information & Office Addresses */}
            <div className="col-lg-5">
              <div className="mb-3 mb-md-4">
                <span className="section-subtitle-tag d-inline-flex align-items-center gap-2 mb-2">
                  <SiteIcon icon={contactCfg.eyebrowIcon} fallback="Headphones" size={14} className="text-gold" />
                  <span>{contactCfg.eyebrow || "24/7 Concierge Desk"}</span>
                </span>
                <h2
                  className="fw-bold mb-2"
                  style={{ fontSize: "clamp(1.35rem, 2.4vw, 1.85rem)", lineHeight: 1.25, color: "#090e1a" }}
                >
                  {contactCfg.title || "We Are Here To Deliver Seamless Mobility"}
                </h2>
                <p className="mb-0" style={{ fontSize: "0.9rem", color: "#475569", lineHeight: 1.55 }}>
                  {contactCfg.subtitle ||
                    "Reach our dispatch team for self-drive bookings, doorstep delivery across Delhi NCR & Lucknow, or corporate rentals."}
                </p>
              </div>

              {/* Contact Method Cards */}
              <div className="d-flex flex-column gap-2.5 mb-3 mb-md-4">
                <div
                  className="p-3 rounded-4 d-flex gap-3 align-items-center overflow-hidden"
                  style={{
                    background: "#ffffff",
                    border: "1px solid #e6e8ee",
                    boxShadow: "0 2px 12px rgba(9, 14, 26, 0.03)",
                  }}
                >
                  <div
                    style={{
                      width: "42px",
                      height: "42px",
                      borderRadius: "12px",
                      background: "rgba(197, 155, 39, 0.12)",
                      color: "#855f13",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <SiteIcon icon={contactCfg.phoneIcon} fallback="PhoneCall" size={18} />
                  </div>
                  <div className="min-w-0">
                    <span
                      className="text-uppercase fw-bold d-block"
                      style={{ fontSize: "0.68rem", letterSpacing: "0.08em", color: "#64748b" }}
                    >
                      24/7 Hotline
                    </span>
                    <a
                      href={`tel:${(contactCfg.phone || settings.phoneRaw || SITE_CONFIG.phoneRaw).replace(/[^0-9+]/g, "")}`}
                      className="text-decoration-none fw-bold d-block"
                      style={{ color: "#090e1a", fontSize: "0.98rem" }}
                    >
                      {contactCfg.phone || settings.phone || SITE_CONFIG.phone}
                    </a>
                    <span style={{ fontSize: "0.75rem", color: "#047857", fontWeight: 600 }}>
                      Support desk active
                    </span>
                  </div>
                </div>

                <div
                  className="p-3 rounded-4 d-flex gap-3 align-items-center overflow-hidden"
                  style={{
                    background: "#ffffff",
                    border: "1px solid #e6e8ee",
                    boxShadow: "0 2px 12px rgba(9, 14, 26, 0.03)",
                  }}
                >
                  <div
                    style={{
                      width: "42px",
                      height: "42px",
                      borderRadius: "12px",
                      background: "rgba(37, 211, 102, 0.12)",
                      color: "#15803d",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <SiteIcon icon={contactCfg.whatsappIcon} fallback="fa-brands fa-whatsapp" size={19} />
                  </div>
                  <div className="min-w-0">
                    <span
                      className="text-uppercase fw-bold d-block"
                      style={{ fontSize: "0.68rem", letterSpacing: "0.08em", color: "#64748b" }}
                    >
                      WhatsApp Concierge
                    </span>
                    <a
                      href={`https://api.whatsapp.com/send?phone=${(contactCfg.whatsapp || settings.whatsappRaw || SITE_CONFIG.whatsappRaw).replace(/[^0-9]/g, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-decoration-none fw-bold d-block"
                      style={{ color: "#090e1a", fontSize: "0.98rem" }}
                    >
                      {contactCfg.whatsapp || settings.whatsapp || SITE_CONFIG.whatsapp}
                    </a>
                    <span style={{ fontSize: "0.75rem", color: "#64748b" }}>
                      Quick availability &amp; booking quotes
                    </span>
                  </div>
                </div>

                <div
                  className="p-3 rounded-4 d-flex gap-3 align-items-center overflow-hidden"
                  style={{
                    background: "#ffffff",
                    border: "1px solid #e6e8ee",
                    boxShadow: "0 2px 12px rgba(9, 14, 26, 0.03)",
                  }}
                >
                  <div
                    style={{
                      width: "42px",
                      height: "42px",
                      borderRadius: "12px",
                      background: "rgba(59, 130, 246, 0.1)",
                      color: "#1d4ed8",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <SiteIcon icon={contactCfg.emailIcon} fallback="Mail" size={18} />
                  </div>
                  <div className="min-w-0">
                    <span
                      className="text-uppercase fw-bold d-block"
                      style={{ fontSize: "0.68rem", letterSpacing: "0.08em", color: "#64748b" }}
                    >
                      Email Desk
                    </span>
                    <a
                      href={`mailto:${contactCfg.email || settings.email || SITE_CONFIG.email}`}
                      className="text-decoration-none fw-bold d-block"
                      style={{ color: "#090e1a", fontSize: "0.98rem", overflowWrap: "anywhere" }}
                    >
                      {contactCfg.email || settings.email || SITE_CONFIG.email}
                    </a>
                    <span style={{ fontSize: "0.75rem", color: "#64748b" }}>
                      {contactCfg.supportEmail ? `Support: ${contactCfg.supportEmail}` : "Corporate & GST billing inquiries"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Clean Quick Enquiry Form */}
            <div className="col-lg-7">
              <div
                className="p-3.5 p-sm-4 p-md-5 rounded-4 position-relative overflow-hidden"
                style={{
                  background: "#ffffff",
                  border: "1px solid #e6e8ee",
                  borderTop: "3px solid #c59b27",
                  boxShadow: "0 16px 40px -15px rgba(9, 14, 26, 0.08)",
                }}
              >
                <div className="mb-3.5">
                  <h3
                    className="fw-bold mb-1.5"
                    style={{
                      fontSize: "clamp(1.2rem, 2.2vw, 1.5rem)",
                      color: "#090e1a",
                      letterSpacing: "-0.02em",
                    }}
                  >
                    {contactCfg.formTitle || "Quick Rental Inquiry"}
                  </h3>
                  <p className="mb-0" style={{ fontSize: "0.86rem", color: "#64748b", lineHeight: 1.5 }}>
                    {contactCfg.formSubtitle ||
                      "Share your preferred vehicle, pickup hub, or doorstep address to connect directly on WhatsApp."}
                  </p>
                </div>

                {submitSuccess && (
                  <div
                    className="alert alert-success d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 rounded-3 p-3 border-0"
                    style={{ background: "#dcfce7", color: "#166534" }}
                  >
                    <div className="d-flex align-items-center gap-3">
                      <i className="fa-solid fa-circle-check fs-5 text-success"></i>
                      <div>
                        <strong className="d-block">Inquiry Sent!</strong>
                        <span style={{ fontSize: "0.83rem" }}>{submitSuccess}</span>
                      </div>
                    </div>
                    {submitWhatsAppUrl && (
                      <a
                        href={submitWhatsAppUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-sm fw-bold rounded-pill px-3"
                        style={{ background: "#15803d", color: "#ffffff", fontSize: "0.78rem" }}
                      >
                        Open WhatsApp Chat
                      </a>
                    )}
                  </div>
                )}

                {submitError && (
                  <div
                    className="alert alert-danger d-flex align-items-center gap-3 mb-3 rounded-3 p-3 border-0"
                    style={{ background: "#fee2e2", color: "#991b1b" }}
                  >
                    <i className="fa-solid fa-circle-exclamation fs-5 text-danger"></i>
                    <div>
                      <strong className="d-block">Submission Error</strong>
                      <span style={{ fontSize: "0.83rem" }}>{submitError}</span>
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmit}>
                  <div className="mb-3.5">
                    <HandoverModeSelector
                      value={handoverMode}
                      onChange={setHandoverMode}
                      name="contact-handover-mode"
                      label="Vehicle Handover Preference"
                      hubSubtitle="Airport T3 & City Hubs"
                      deliverySubtitle="Doorstep delivery"
                      deliveryBadge="VIP"
                      compact
                    />
                  </div>

                  <div className="row g-3">
                    <div className="col-md-6">
                      <label htmlFor="contact-full-name" className="form-label mb-1" style={{ fontSize: "0.78rem", fontWeight: 700, color: "#1e293b" }}>
                        Full Name *
                      </label>
                      <input
                        id="contact-full-name"
                        type="text"
                        required
                        className="form-control"
                        placeholder="Enter your full name"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        style={{ padding: "10px 12px", borderRadius: "10px", borderColor: "#cbd5e1", fontSize: "0.875rem" }}
                      />
                    </div>

                    <div className="col-md-6">
                      <label htmlFor="contact-phone" className="form-label mb-1" style={{ fontSize: "0.78rem", fontWeight: 700, color: "#1e293b" }}>
                        WhatsApp Number *
                      </label>
                      <input
                        id="contact-phone"
                        type="tel"
                        required
                        className="form-control"
                        placeholder="+91 98765 43210"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        style={{ padding: "10px 12px", borderRadius: "10px", borderColor: "#cbd5e1", fontSize: "0.875rem" }}
                      />
                    </div>

                    <div className="col-12">
                      <label htmlFor="contact-email" className="form-label mb-1" style={{ fontSize: "0.78rem", fontWeight: 700, color: "#1e293b" }}>
                        Email Address <span className="fw-normal text-muted">(optional, for quote confirmation)</span>
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        className="form-control"
                        placeholder="you@example.com"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        style={{ padding: "10px 12px", borderRadius: "10px", borderColor: "#cbd5e1", fontSize: "0.875rem" }}
                      />
                    </div>

                    <div className="col-md-6">
                      <label htmlFor="contact-car-type" className="form-label mb-1" style={{ fontSize: "0.78rem", fontWeight: 700, color: "#1e293b" }}>
                        Preferred Vehicle
                      </label>
                      <select
                        id="contact-car-type"
                        className="form-select"
                        value={formData.carType}
                        onChange={(e) => setFormData({ ...formData, carType: e.target.value })}
                        style={{ padding: "10px 12px", borderRadius: "10px", borderColor: "#cbd5e1", fontSize: "0.875rem" }}
                      >
                        {resolvedVehicleOptions.map((carName) => (
                          <option key={carName} value={carName}>
                            {carName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-md-6">
                      <label htmlFor="contact-pickup-location" className="form-label mb-1" style={{ fontSize: "0.78rem", fontWeight: 700, color: "#1e293b" }}>
                        {handoverMode === "delivery" ? "Doorstep Delivery Address" : "Self-Pickup Hub Station"}
                      </label>
                      {handoverMode === "delivery" ? (
                        <input
                          id="contact-pickup-location"
                          type="text"
                          required
                          className="form-control"
                          placeholder="Hotel, residence, or office address"
                          value={formData.deliveryAddress}
                          onChange={(e) => setFormData({ ...formData, deliveryAddress: e.target.value })}
                          style={{ padding: "10px 12px", borderRadius: "10px", borderColor: "#cbd5e1", fontSize: "0.875rem" }}
                        />
                      ) : (
                        <select
                          id="contact-pickup-location"
                          className="form-select"
                          value={formData.pickupCity}
                          onChange={(e) => setFormData({ ...formData, pickupCity: e.target.value })}
                          style={{ padding: "10px 12px", borderRadius: "10px", borderColor: "#cbd5e1", fontSize: "0.875rem" }}
                        >
                          {pickupStationOptions.map((station) => (
                            <option key={station} value={station}>
                              {station}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="col-12">
                      <label htmlFor="contact-message" className="form-label mb-1" style={{ fontSize: "0.78rem", fontWeight: 700, color: "#1e293b" }}>
                        Trip Dates &amp; Notes
                      </label>
                      <textarea
                        id="contact-message"
                        rows={3}
                        className="form-control"
                        style={{ minHeight: "86px", resize: "none", padding: "10px 12px", borderRadius: "10px", borderColor: "#cbd5e1", fontSize: "0.875rem" }}
                        placeholder="Share pickup dates, route, or special requirements..."
                        value={formData.message}
                        onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      />
                    </div>

                    <div className="col-12 pt-1">
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="modern-card-btn w-100 d-flex align-items-center justify-content-center gap-2"
                        style={{ minHeight: "44px", opacity: isSubmitting ? 0.8 : 1 }}
                      >
                        {isSubmitting ? (
                          <>
                            <i className="fa-solid fa-spinner fa-spin"></i>
                            <span>Sending Inquiry...</span>
                          </>
                        ) : (
                          <>
                            <span>{contactCfg.submitButtonText || "Send Inquiry on WhatsApp"}</span>
                            <SiteIcon icon={contactCfg.submitIcon} fallback="fa-brands fa-whatsapp" size={16} />
                          </>
                        )}
                      </button>
                      <p className="text-center mb-0 mt-2.5" style={{ fontSize: "0.75rem", color: "#64748b" }}>
                        {contactCfg.formFooterNote || "Verified commercial fleet • Instant WhatsApp assistance • Delhi NCR & Lucknow"}
                      </p>
                    </div>
                  </div>
                </form>
              </div>
            </div>

            {/* Full-Width Office Addresses & Valet Hubs Section */}
            {offices.length > 0 && (
              <div className="col-12 mt-2 mt-md-3">
                <div
                  className="p-4 p-md-5 rounded-4 overflow-hidden"
                  style={{
                    background: "linear-gradient(135deg, #090e1a 0%, #151e32 100%)",
                    border: "1px solid rgba(197, 155, 39, 0.35)",
                    color: "#ffffff",
                    boxShadow: "0 14px 36px rgba(9, 14, 26, 0.14)",
                  }}
                >
                  <div className="d-flex align-items-center gap-2.5 mb-4 pb-3" style={{ borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
                    <span
                      style={{
                        width: "36px",
                        height: "36px",
                        borderRadius: "10px",
                        background: "rgba(197, 155, 39, 0.22)",
                        color: "#f7d58b",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <SiteIcon icon={contactCfg.hubsCardIcon} fallback="Building2" size={18} />
                    </span>
                    <h4 className="fw-bold mb-0" style={{ color: "#ffffff", fontSize: "1.15rem" }}>
                      {contactCfg.hubsHeading || "Our Office Addresses & Valet Hubs"}
                    </h4>
                  </div>

                  <div className="row g-3 g-md-4">
                    {offices.map((office, idx) => {
                      const explicitPhones = Array.isArray(office.phones)
                        ? office.phones.map((p) => String(p).trim()).filter(Boolean)
                        : [];
                      const extractedPhones =
                        explicitPhones.length > 0
                          ? explicitPhones
                          : (office.address?.match(/(?:\+91[\s-]*)?[6-9]\d{9}/g) || []).map((m) =>
                              m.trim()
                            );
                      const phones = Array.from(new Set(extractedPhones));
                      const colClass = offices.length >= 3 ? "col-12 col-md-6 col-lg-4" : offices.length === 1 ? "col-12" : "col-12 col-md-6";
                      return (
                        <div key={office.id || idx} className={colClass}>
                          <div
                            className="p-3.5 p-md-4 rounded-3 h-100 d-flex flex-column justify-content-between"
                            style={{
                              background: "rgba(255, 255, 255, 0.04)",
                              border: "1px solid rgba(255, 255, 255, 0.1)",
                            }}
                          >
                            <div>
                              <div className="d-flex align-items-center gap-2 mb-2">
                                <span style={{ color: "#f7d58b" }}>
                                  <SiteIcon icon={office.icon} fallback="MapPin" size={16} />
                                </span>
                                <h5 className="fw-bold mb-0" style={{ color: "#ffffff", fontSize: "0.95rem" }}>
                                  {office.title}
                                </h5>
                              </div>
                              <p className="mb-0" style={{ fontSize: "0.86rem", color: "#cbd5e1", lineHeight: 1.6 }}>
                                {office.address}
                              </p>
                            </div>

                            {phones.length > 0 && (
                              <div className="d-flex flex-wrap gap-2 mt-3 pt-2.5" style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                                {phones.map((ph, pIdx) => {
                                  const cleanTel = ph.replace(/[^0-9+]/g, "");
                                  return (
                                    <a
                                      key={pIdx}
                                      href={`tel:${cleanTel}`}
                                      className="d-inline-flex align-items-center gap-1.5 px-3 py-1.5 rounded-pill text-decoration-none fw-bold"
                                      style={{
                                        background: "rgba(197, 155, 39, 0.18)",
                                        border: "1px solid rgba(247, 213, 139, 0.38)",
                                        color: "#f7d58b",
                                        fontSize: "0.8rem",
                                      }}
                                    >
                                      <i className="fa-solid fa-phone" style={{ fontSize: "11px" }} />
                                      <span>{ph}</span>
                                    </a>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
