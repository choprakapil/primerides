"use client";

import React, { useState, useEffect } from "react";
import {
  Bell,
  Save,
  CheckCircle2,
  AlertCircle,
  Megaphone,
  MessageSquare,
  ShieldCheck,
  Send,
  Smartphone,
  BellRing,
  Sliders,
} from "lucide-react";
import {
  AdminCard,
  AdminButton,
  AdminBadge,
  PageContainer,
  PageHeader,
} from "@/components/admin/ui";
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  NotificationSettings,
  type AdminNotificationEventKey,
  type CustomerNotificationChannel,
  type CustomerNotificationUseCaseKey,
} from "@/types/siteSettings";

interface VeblikaStatus {
  apiKeyConfigured: boolean;
  phoneNumberIdConfigured: boolean;
  envTemplates: {
    language: string | null;
    bookingConfirmedName: string | null;
    kycApprovedName: string | null;
    kycRejectedName: string | null;
    bookingCancelledName: string | null;
    passwordResetName: string | null;
    adminAlertName: string | null;
    otpName?: string | null;
    paymentReminderName?: string | null;
  };
}

const DEFAULT_VEBLIKA_TEMPLATES = {
  language: "en",
  bookingConfirmedName: "",
  kycApprovedName: "",
  kycRejectedName: "",
  bookingCancelledName: "",
  passwordResetName: "",
  adminAlertName: "",
  otpName: "",
  paymentReminderName: "",
};

const TEMPLATE_INPUT_FIELDS: {
  key: keyof typeof DEFAULT_VEBLIKA_TEMPLATES;
  label: string;
  placeholderKey?: keyof VeblikaStatus["envTemplates"];
  fallbackPlaceholder: string;
  varsHint: string;
}[] = [
  {
    key: "bookingConfirmedName",
    label: "1. Booking Confirmed",
    placeholderKey: "bookingConfirmedName",
    fallbackPlaceholder: "e.g. primerides_booking_confirmed",
    varsHint: "{{1}} Name · {{2}} Code · {{3}} Car · {{4}} Pickup · {{5}} Return · {{6}} Paid",
  },
  {
    key: "kycApprovedName",
    label: "2. KYC Approved",
    placeholderKey: "kycApprovedName",
    fallbackPlaceholder: "e.g. primerides_kyc_approved",
    varsHint: "{{1}} Customer Name",
  },
  {
    key: "kycRejectedName",
    label: "3. KYC Rejected",
    placeholderKey: "kycRejectedName",
    fallbackPlaceholder: "e.g. primerides_kyc_rejected",
    varsHint: "{{1}} Customer Name · {{2}} Rejection Reason",
  },
  {
    key: "bookingCancelledName",
    label: "4. Booking Cancelled",
    placeholderKey: "bookingCancelledName",
    fallbackPlaceholder: "e.g. primerides_booking_cancelled",
    varsHint: "{{1}} Name · {{2}} Code · {{3}} Refund Summary",
  },
  {
    key: "passwordResetName",
    label: "5. Password Reset (Optional)",
    placeholderKey: "passwordResetName",
    fallbackPlaceholder: "e.g. primerides_password_reset",
    varsHint: "{{1}} Reset Link / Token",
  },
  {
    key: "adminAlertName",
    label: "6. Operations Alert (Optional)",
    placeholderKey: "adminAlertName",
    fallbackPlaceholder: "e.g. primerides_admin_alert",
    varsHint: "{{1}} Code · {{2}} Name · {{3}} Event/Car · {{4}} Time · {{5}} Amount",
  },
  {
    key: "otpName",
    label: "7. Customer OTP (Optional)",
    placeholderKey: "otpName",
    fallbackPlaceholder: "e.g. primerides_otp_verify",
    varsHint: "{{1}} 6-digit OTP Code (Auth template)",
  },
  {
    key: "paymentReminderName",
    label: "8. Payment Reminder (Optional)",
    placeholderKey: "paymentReminderName",
    fallbackPlaceholder: "e.g. primerides_payment_reminder",
    varsHint: "{{1}} Name · {{2}} Code · {{3}} Car · {{4}} Amount Due",
  },
];

const ADMIN_EVENT_ROWS: { key: AdminNotificationEventKey; label: string; hint: string }[] = [
  { key: "newBookingPending", label: "New Booking (Payment Pending)", hint: "Customer starts booking before payment" },
  { key: "paymentPending", label: "Payment Pending (UTR / Handover COD)", hint: "Customer submits UTR or schedules Pay-at-Handover" },
  { key: "paymentDone", label: "Payment Done & Booking Confirmed", hint: "Razorpay capture, Cash/POS entry, or UTR verified" },
  { key: "paymentFailed", label: "Payment Failed / UTR Rejected", hint: "Gateway payment failure or finance UTR rejection" },
  { key: "bookingStatusChange", label: "Booking Status / Cancel", hint: "Handover active, trip completed, or cancelled" },
  { key: "refundUpdate", label: "Refund Initiated / Completed", hint: "Admin refund or Razorpay refund webhook" },
  { key: "kycSubmitted", label: "Customer KYC Document Uploaded", hint: "New DL / Aadhaar / Passport queued for review" },
  { key: "kycDecision", label: "KYC Approved / Rejected", hint: "Admin verifies or rejects customer document" },
  { key: "newLead", label: "Website Contact / Concierge Lead", hint: "New inquiry submitted on Contact page" },
];

const CUSTOMER_USECASE_ROWS: { key: CustomerNotificationUseCaseKey; label: string; hint: string }[] = [
  { key: "otp", label: "Login / Register / Reset OTP", hint: "Customer selects WhatsApp or SMS" },
  { key: "bookingPending", label: "New Booking (Awaiting Payment)", hint: "Reservation created notification" },
  { key: "paymentPending", label: "Payment Pending Verification", hint: "UTR submitted or Handover COD scheduled" },
  { key: "paymentDone", label: "Payment Done & Confirmed", hint: "Booking confirmation & invoice alert" },
  { key: "paymentFailed", label: "Payment Failed / Rejected", hint: "Retry payment link alert" },
  { key: "bookingStatusChange", label: "Handover, Completion & Cancel", hint: "Trip lifecycle updates" },
  { key: "refundUpdate", label: "Refund Status Updates", hint: "Initiated, pending, or settled refund" },
  { key: "kycDecision", label: "KYC Approved / Rejected", hint: "Document compliance result" },
  { key: "passwordReset", label: "Password Reset Link", hint: "Account recovery instructions" },
];

export default function AdminNotificationsPage() {
  const [data, setData] = useState<NotificationSettings>(DEFAULT_NOTIFICATION_SETTINGS);
  const [veblikaStatus, setVeblikaStatus] = useState<VeblikaStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"templates" | "routing" | "push" | "banner">("templates");

  // Live Test Dispatch state
  const [testPhone, setTestPhone] = useState("");
  const [deviceStats, setDeviceStats] = useState<{
    totalActive: number;
    ios: number;
    android: number;
    expoReady: number;
  }>({ totalActive: 0, ios: 0, android: 0, expoReady: 0 });
  const [pushTitle, setPushTitle] = useState("");
  const [pushBody, setPushBody] = useState("");
  const [pushRoute, setPushRoute] = useState("/(tabs)");
  const [pushTestTarget, setPushTestTarget] = useState("");
  const [isSendingPush, setIsSendingPush] = useState(false);
  const [pushResultMsg, setPushResultMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testMode, setTestMode] = useState<"template" | "text">("text");
  const [testTemplateName, setTestTemplateName] = useState("");
  const [testParamsCsv, setTestParamsCsv] = useState(
    "Kapil, PR/2627/000015, Toyota Fortuner 4x4, 17 Dec 10:00 AM, 18 Dec 10:00 AM, Rs.5999"
  );
  const [testTextMessage, setTestTextMessage] = useState(
    "Hello from PrimeRides Admin! Veblika WhatsApp connection test."
  );
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    sent: boolean;
    mode: string;
    errorType?: string;
    error?: string;
    providerMessageId?: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/v1/admin/notifications")
      .then((res) => res.json())
      .then((json) => {
        if (json.data) {
          const { veblikaStatus: statusObj, deviceStats: devStatsObj, ...settingsObj } = json.data;
          if (devStatsObj) setDeviceStats(devStatsObj);
          setData({
            ...DEFAULT_NOTIFICATION_SETTINGS,
            ...settingsObj,
            adminAlerts: {
              ...DEFAULT_NOTIFICATION_SETTINGS.adminAlerts,
              ...(settingsObj.adminAlerts || {}),
              events: {
                ...(DEFAULT_NOTIFICATION_SETTINGS.adminAlerts.events || ({} as any)),
                ...(settingsObj.adminAlerts?.events || {}),
              },
            },
            customerRouting: {
              ...DEFAULT_NOTIFICATION_SETTINGS.customerRouting!,
              ...(settingsObj.customerRouting || {}),
              events: {
                ...DEFAULT_NOTIFICATION_SETTINGS.customerRouting!.events,
                ...(settingsObj.customerRouting?.events || {}),
              },
            },
            veblikaTemplates: {
              ...DEFAULT_VEBLIKA_TEMPLATES,
              ...(settingsObj.veblikaTemplates || {}),
            },
            mobilePush: {
              ...DEFAULT_NOTIFICATION_SETTINGS.mobilePush!,
              ...(settingsObj.mobilePush || {}),
            },
            mobileApp: {
              ...DEFAULT_NOTIFICATION_SETTINGS.mobileApp!,
              ...(settingsObj.mobileApp || {}),
            },
          });
          if (settingsObj.adminAlerts?.alertWhatsappPhone || settingsObj.adminAlerts?.alertPhone) {
            setTestPhone(
              (settingsObj.adminAlerts.alertWhatsappPhone || settingsObj.adminAlerts.alertPhone).replace(/^\+?91/, "")
            );
          }
          if (statusObj) {
            setVeblikaStatus(statusObj);
            const firstTpl =
              statusObj.envTemplates?.bookingConfirmedName ||
              settingsObj.veblikaTemplates?.bookingConfirmedName ||
              "";
            if (firstTpl) {
              setTestTemplateName(firstTpl);
              setTestMode("template");
            }
          }
        }
      })
      .catch((err) => console.error("Error loading notification settings:", err))
      .finally(() => setIsLoading(false));
  }, []);

  const tpl = data.veblikaTemplates || DEFAULT_VEBLIKA_TEMPLATES;

  const updateVeblikaTemplate = (
    field: keyof typeof DEFAULT_VEBLIKA_TEMPLATES,
    value: string
  ) => {
    setData({
      ...data,
      veblikaTemplates: {
        ...tpl,
        [field]: value,
      },
    });
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/v1/admin/notifications", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to update notification settings");
      }

      if (json.data?.veblikaStatus) {
        setVeblikaStatus(json.data.veblikaStatus);
      }

      setSuccessMsg("Notification templates, routing rules, push config & banner saved.");
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || "An unexpected error occurred while saving.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendPushBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSendingPush(true);
    setPushResultMsg(null);
    try {
      const res = await fetch("/api/v1/admin/notifications/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: pushTitle.trim(),
          body: pushBody.trim(),
          route: pushRoute,
          testPhoneOrCustomerId: pushTestTarget.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || json.message || "Failed to send push notification.");
      }
      setPushResultMsg({
        ok: true,
        text: json.message || "Push dispatched cleanly.",
      });
      if (!pushTestTarget.trim()) {
        setPushTitle("");
        setPushBody("");
      }
    } catch (err: any) {
      setPushResultMsg({
        ok: false,
        text: err.message || "Error sending push notification.",
      });
    } finally {
      setIsSendingPush(false);
    }
  };

  const handleTestVeblika = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/v1/admin/notifications/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: testPhone,
          mode: testMode,
          templateName: testTemplateName.trim(),
          language: tpl.language || "en",
          bodyParams: testParamsCsv
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          message: testTextMessage,
        }),
      });
      const json = await res.json();
      if (json.data) {
        setTestResult(json.data);
      } else {
        setTestResult({
          sent: false,
          mode: "error",
          error: json.error || "Test dispatch failed.",
        });
      }
    } catch (err: any) {
      setTestResult({
        sent: false,
        mode: "error",
        error: err.message || "Network error during Veblika test.",
      });
    } finally {
      setIsTesting(false);
    }
  };

  const configuredTemplateCount = Object.entries(tpl).filter(
    ([k, v]) => k !== "language" && Boolean(String(v || "").trim())
  ).length;

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Communications & Channels"
        title="Notifications & WhatsApp Console"
        description="Configure Meta WhatsApp templates, alert routing, mobile push broadcasts, and the top announcement bar."
        icon={<Bell className="w-5 h-5 text-[#c59b27]" />}
        actions={
          <AdminButton
            onClick={() => handleSave()}
            disabled={isSaving || isLoading}
            variant="primary"
            icon={<Save className="w-4 h-4" />}
          >
            {isSaving ? "Saving..." : "Save All Notification Rules"}
          </AdminButton>
        }
      />

      {successMsg && (
        <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2.5 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="mb-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-2.5 text-xs font-semibold">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Clean 4-Card Status Strip */}
      <div className="dash-kpi-grid mb-5">
        <div className="dash-kpi-card kpi-card-emerald">
          <div className="dash-kpi-top">
            <div className="dash-kpi-icon kpi-icon-emerald">
              <MessageSquare className="w-5 h-5" />
            </div>
            <AdminBadge variant={veblikaStatus?.apiKeyConfigured ? "success" : "danger"}>
              {veblikaStatus?.apiKeyConfigured ? "Connected" : "Missing Key"}
            </AdminBadge>
          </div>
          <div className="dash-kpi-label">Veblika WhatsApp API</div>
          <div className="dash-kpi-value">{configuredTemplateCount} / 8 Mapped</div>
          <div className="dash-kpi-sub">
            Phone ID: {veblikaStatus?.phoneNumberIdConfigured ? "Configured" : "Not Set"}
          </div>
        </div>

        <div className="dash-kpi-card kpi-card-sky">
          <div className="dash-kpi-top">
            <div className="dash-kpi-icon kpi-icon-sky">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <AdminBadge variant="info">{data.customerRouting?.defaultChannel || "both"}</AdminBadge>
          </div>
          <div className="dash-kpi-label">Customer OTP &amp; Alerts</div>
          <div className="dash-kpi-value">
            {data.customerRouting?.allowCustomerChannelChoice !== false ? "Flexible" : "Locked"}
          </div>
          <div className="dash-kpi-sub">WhatsApp, SMS &amp; Email per-event rules</div>
        </div>

        <div className="dash-kpi-card kpi-card-amber">
          <div className="dash-kpi-top">
            <div className="dash-kpi-icon kpi-icon-amber">
              <Smartphone className="w-5 h-5" />
            </div>
            <AdminBadge variant={deviceStats.expoReady > 0 ? "success" : "warning"}>
              {deviceStats.expoReady} Tokens
            </AdminBadge>
          </div>
          <div className="dash-kpi-label">Mobile Push Devices</div>
          <div className="dash-kpi-value">{deviceStats.totalActive} Registered</div>
          <div className="dash-kpi-sub">
            Android: {deviceStats.android} · iOS: {deviceStats.ios}
          </div>
        </div>

        <div className="dash-kpi-card kpi-card-gold">
          <div className="dash-kpi-top">
            <div className="dash-kpi-icon kpi-icon-gold">
              <Megaphone className="w-5 h-5" />
            </div>
            <AdminBadge variant={data.announcementBar.enabled ? "success" : "neutral"}>
              {data.announcementBar.enabled ? "Live on Site" : "Hidden"}
            </AdminBadge>
          </div>
          <div className="dash-kpi-label">Website Promo Ticker</div>
          <div className="dash-kpi-value">{data.announcementBar.badgeText || "Offer"}</div>
          <div className="dash-kpi-sub truncate">{data.announcementBar.linkUrl || "/cars"}</div>
        </div>
      </div>

      {/* Capsule Sub-Navigation */}
      <div className="admin-filter-shell mb-5">
        <div className="admin-pill-bar admin-pill-bar--sm w-full" role="tablist">
          {[
            { id: "templates" as const, label: "1. WhatsApp & Templates", icon: MessageSquare },
            { id: "routing" as const, label: "2. Alert Routing & Copy", icon: Sliders },
            { id: "push" as const, label: "3. Mobile Push & App", icon: Smartphone },
            { id: "banner" as const, label: "4. Website Announcement Bar", icon: Megaphone },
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
              </button>
            );
          })}
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* TAB 1: VEBLIKA WHATSAPP TEMPLATES */}
        {activeTab === "templates" && (
          <AdminCard className="admin-data-card admin-section-pad space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-base font-extrabold text-[#090e1a] mb-0.5">
                  Veblika Approved Meta Templates
                </h2>
                <p className="text-xs text-slate-500 mb-0">
                  Enter exact Meta template names from Veblika (`Marketing → Templates`). Environment variables override if defined.
                </p>
              </div>
              <div className="w-36">
                <label className="block text-[10.5px] font-bold uppercase text-slate-500 mb-1">
                  Language Code
                </label>
                <input
                  type="text"
                  value={tpl.language}
                  onChange={(e) => updateVeblikaTemplate("language", e.target.value)}
                  placeholder="en"
                  className="w-full h-9 px-3 text-xs border border-slate-200 rounded-xl font-mono bg-slate-50 focus:bg-white focus:border-[#c59b27] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {TEMPLATE_INPUT_FIELDS.map((item) => {
                const envFallback = item.placeholderKey
                  ? veblikaStatus?.envTemplates?.[item.placeholderKey]
                  : null;
                return (
                  <div
                    key={item.key}
                    className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 space-y-2"
                  >
                    <label className="block text-xs font-bold text-[#090e1a] mb-0">
                      {item.label}
                    </label>
                    <input
                      type="text"
                      value={tpl[item.key] || ""}
                      onChange={(e) => updateVeblikaTemplate(item.key, e.target.value)}
                      placeholder={envFallback || item.fallbackPlaceholder}
                      className="w-full h-9 px-3 text-xs border border-slate-200 rounded-xl font-mono bg-white focus:border-[#c59b27] focus:outline-none"
                    />
                    <div className="text-[11px] text-slate-500">{item.varsHint}</div>
                  </div>
                );
              })}
            </div>
          </AdminCard>
        )}

        {/* TAB 2: ALERT ROUTING & FALLBACK COPY */}
        {activeTab === "routing" && (
          <div className="space-y-5">
            {/* Operations Staff Contacts */}
            <AdminCard className="admin-data-card admin-section-pad space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-extrabold text-[#090e1a] mb-0.5">
                    Operations Contacts &amp; Channel Matrix
                  </h2>
                  <p className="text-xs text-slate-500 mb-0">
                    Set admin WhatsApp, SMS, and Email recipients and toggle which events trigger each channel.
                  </p>
                </div>
                <label
                  className={`admin-channel-pill ${
                    data.adminAlerts.newBookingSms ? "is-checked" : ""
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={data.adminAlerts.newBookingSms}
                    onChange={(e) =>
                      setData({
                        ...data,
                        adminAlerts: { ...data.adminAlerts, newBookingSms: e.target.checked },
                      })
                    }
                  />
                  <span>Enable Operations Booking Alerts</span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Admin WhatsApp Number
                  </label>
                  <input
                    type="text"
                    value={data.adminAlerts.alertWhatsappPhone ?? data.adminAlerts.alertPhone ?? ""}
                    onChange={(e) =>
                      setData({
                        ...data,
                        adminAlerts: { ...data.adminAlerts, alertWhatsappPhone: e.target.value },
                      })
                    }
                    placeholder="+918800003301"
                    className="w-full h-9 px-3 text-xs border border-slate-200 rounded-xl font-mono bg-white focus:border-[#c59b27] focus:outline-none"
                  />
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Operations SMS Mobile
                  </label>
                  <input
                    type="text"
                    value={data.adminAlerts.alertPhone}
                    onChange={(e) =>
                      setData({
                        ...data,
                        adminAlerts: { ...data.adminAlerts, alertPhone: e.target.value },
                      })
                    }
                    placeholder="+918800003301"
                    className="w-full h-9 px-3 text-xs border border-slate-200 rounded-xl font-mono bg-white focus:border-[#c59b27] focus:outline-none"
                  />
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Operations Alert Email
                  </label>
                  <input
                    type="email"
                    value={data.adminAlerts.alertEmail}
                    onChange={(e) =>
                      setData({
                        ...data,
                        adminAlerts: { ...data.adminAlerts, alertEmail: e.target.value },
                      })
                    }
                    placeholder="support@primerides.in"
                    className="w-full h-9 px-3 text-xs border border-slate-200 rounded-xl bg-white focus:border-[#c59b27] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-1">
                {ADMIN_EVENT_ROWS.map((row) => {
                  const rule = data.adminAlerts.events?.[row.key] || {
                    whatsapp: true,
                    sms: false,
                    email: true,
                  };
                  const toggle = (channel: "whatsapp" | "sms" | "email", checked: boolean) => {
                    const prevEvents =
                      data.adminAlerts.events ||
                      DEFAULT_NOTIFICATION_SETTINGS.adminAlerts.events!;
                    setData({
                      ...data,
                      adminAlerts: {
                        ...data.adminAlerts,
                        events: {
                          ...prevEvents,
                          [row.key]: { ...rule, [channel]: checked },
                        },
                      },
                    });
                  };
                  return (
                    <div key={row.key} className="admin-matrix-card">
                      <div>
                        <div className="font-bold text-[12.5px] text-[#090e1a] leading-snug">
                          {row.label}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                          {row.hint}
                        </div>
                      </div>
                      <div className="admin-channel-row">
                        {(["whatsapp", "sms", "email"] as const).map((ch) => (
                          <label
                            key={ch}
                            className={`admin-channel-pill ${rule[ch] ? "is-checked" : ""}`}
                          >
                            <input
                              type="checkbox"
                              checked={rule[ch]}
                              onChange={(e) => toggle(ch, e.target.checked)}
                              aria-label={`${row.label} Admin ${ch}`}
                            />
                            <span>
                              {ch === "whatsapp" ? "WhatsApp" : ch === "sms" ? "SMS" : "Email"}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </AdminCard>

            {/* Customer Routing Matrix */}
            <AdminCard className="admin-data-card admin-section-pad space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-extrabold text-[#090e1a] mb-0.5">
                    Customer Delivery Policy (WhatsApp / SMS / Email)
                  </h3>
                  <p className="text-xs text-slate-500 mb-0">
                    Configure customer channel preference options and per-event permitted channels.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <label
                    className={`admin-channel-pill ${
                      data.customerRouting?.allowCustomerChannelChoice !== false ? "is-checked" : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={data.customerRouting?.allowCustomerChannelChoice !== false}
                      onChange={(e) =>
                        setData({
                          ...data,
                          customerRouting: {
                            ...(data.customerRouting || DEFAULT_NOTIFICATION_SETTINGS.customerRouting!),
                            allowCustomerChannelChoice: e.target.checked,
                          },
                        })
                      }
                    />
                    <span>Allow Customer Preference</span>
                  </label>
                  <select
                    value={data.customerRouting?.defaultChannel || "both"}
                    onChange={(e) =>
                      setData({
                        ...data,
                        customerRouting: {
                          ...(data.customerRouting || DEFAULT_NOTIFICATION_SETTINGS.customerRouting!),
                          defaultChannel: e.target.value as CustomerNotificationChannel,
                        },
                      })
                    }
                    className="h-8 px-3 border border-slate-200 rounded-full bg-white text-xs font-semibold text-slate-800"
                  >
                    <option value="both">Default: Both WA &amp; SMS</option>
                    <option value="whatsapp">Default: WhatsApp Only</option>
                    <option value="sms">Default: SMS Only</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {CUSTOMER_USECASE_ROWS.map((row) => {
                  const routing =
                    data.customerRouting || DEFAULT_NOTIFICATION_SETTINGS.customerRouting!;
                  const rule = routing.events[row.key] || {
                    allowWhatsapp: true,
                    allowSms: true,
                    sendEmail: row.key !== "otp",
                  };
                  const toggle = (
                    field: "allowWhatsapp" | "allowSms" | "sendEmail",
                    checked: boolean
                  ) => {
                    setData({
                      ...data,
                      customerRouting: {
                        ...routing,
                        events: {
                          ...routing.events,
                          [row.key]: { ...rule, [field]: checked },
                        },
                      },
                    });
                  };
                  return (
                    <div key={row.key} className="admin-matrix-card">
                      <div>
                        <div className="font-bold text-[12.5px] text-[#090e1a] leading-snug">
                          {row.label}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                          {row.hint}
                        </div>
                      </div>
                      <div className="admin-channel-row">
                        <label
                          className={`admin-channel-pill ${rule.allowWhatsapp ? "is-checked" : ""}`}
                        >
                          <input
                            type="checkbox"
                            checked={rule.allowWhatsapp}
                            onChange={(e) => toggle("allowWhatsapp", e.target.checked)}
                            aria-label={`${row.label} Customer WhatsApp`}
                          />
                          <span>WhatsApp</span>
                        </label>
                        <label
                          className={`admin-channel-pill ${rule.allowSms ? "is-checked" : ""}`}
                        >
                          <input
                            type="checkbox"
                            checked={rule.allowSms}
                            onChange={(e) => toggle("allowSms", e.target.checked)}
                            aria-label={`${row.label} Customer SMS`}
                          />
                          <span>SMS</span>
                        </label>
                        <label
                          className={`admin-channel-pill ${rule.sendEmail ? "is-checked" : ""}`}
                        >
                          <input
                            type="checkbox"
                            checked={rule.sendEmail}
                            onChange={(e) => toggle("sendEmail", e.target.checked)}
                            aria-label={`${row.label} Customer Email`}
                          />
                          <span>Email</span>
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </AdminCard>

            {/* 24-Hour Session & SMS Fallback Text */}
            <AdminCard className="admin-data-card admin-section-pad space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h3 className="text-sm font-extrabold text-[#090e1a] mb-0">
                  24-Hour Session &amp; SMS Fallback Message Copy
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  Vars: {"{customer_name}"}, {"{booking_id}"}, {"{car_name}"}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { key: "bookingConfirmed" as const, title: "1. Booking Confirmed" },
                  { key: "kycApproved" as const, title: "2. KYC Approved" },
                  { key: "kycRejected" as const, title: "3. KYC Rejected" },
                  { key: "tripReminder" as const, title: "4. Trip Handover Reminder" },
                ].map((item) => (
                  <div key={item.key} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                    <label className="block font-bold text-xs text-[#090e1a] mb-0">{item.title}</label>
                    <textarea
                      rows={3}
                      value={data.templates[item.key].whatsapp}
                      onChange={(e) =>
                        setData({
                          ...data,
                          templates: {
                            ...data.templates,
                            [item.key]: {
                              ...data.templates[item.key],
                              whatsapp: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full p-2.5 text-xs border border-slate-200 rounded-xl bg-white focus:border-[#c59b27] focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </AdminCard>
          </div>
        )}

        {/* TAB 3: MOBILE PUSH & APP SETTINGS */}
        {activeTab === "push" && (
          <AdminCard className="admin-data-card admin-section-pad space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-slate-100">
              <div>
                <h2 className="text-base font-extrabold text-[#090e1a] mb-0.5">
                  Android &amp; iOS Push Triggers &amp; App Controls
                </h2>
                <p className="text-xs text-slate-500 mb-0">
                  Control automated mobile push categories, app store URLs, minimum supported version, and maintenance banner.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <AdminBadge variant="neutral">Devices: {deviceStats.totalActive}</AdminBadge>
                <AdminBadge variant={deviceStats.expoReady > 0 ? "success" : "warning"}>
                  Expo Tokens: {deviceStats.expoReady}
                </AdminBadge>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {(
                [
                  {
                    key: "enabled",
                    label: "Master Mobile Push",
                    desc: "Global switch for all automated customer device notifications",
                  },
                  {
                    key: "sendOnBooking",
                    label: "Booking Lifecycle",
                    desc: "Triggered on reservation creation, confirmation & cancellation",
                  },
                  {
                    key: "sendOnPayment",
                    label: "Payments & Dues",
                    desc: "Payment receipts, UTR decisions & pending reminders",
                  },
                  {
                    key: "sendOnKyc",
                    label: "KYC Compliance",
                    desc: "Instant push when DL / Aadhaar / Passport is verified or rejected",
                  },
                  {
                    key: "sendOnStatusUpdate",
                    label: "Trip Handover Status",
                    desc: "Vehicle dispatch, active trip & closure alerts",
                  },
                  {
                    key: "sendOnRefund",
                    label: "Refund Alerts",
                    desc: "Refund initiated & settlement confirmation notices",
                  },
                ] as const
              ).map((opt) => {
                const mp = data.mobilePush || DEFAULT_NOTIFICATION_SETTINGS.mobilePush!;
                const checked = Boolean(mp[opt.key]);
                return (
                  <label
                    key={opt.key}
                    className={`admin-push-tile ${checked ? "is-active" : ""}`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-xs font-bold text-[#090e1a]">{opt.label}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        {opt.desc}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setData({
                          ...data,
                          mobilePush: { ...mp, [opt.key]: e.target.checked },
                        })
                      }
                      aria-label={opt.label}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={`w-10 h-5.5 rounded-full relative inline-flex items-center shrink-0 transition-colors ${
                        checked ? "bg-[#c59b27]" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                          checked ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-4 text-xs">
              <h3 className="font-bold text-sm text-[#090e1a] mb-0">
                App Store URLs, Versioning &amp; Maintenance
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Google Play Store URL
                  </label>
                  <input
                    type="text"
                    value={data.mobileApp?.androidStoreUrl || ""}
                    onChange={(e) =>
                      setData({
                        ...data,
                        mobileApp: {
                          ...(data.mobileApp || DEFAULT_NOTIFICATION_SETTINGS.mobileApp!),
                          androidStoreUrl: e.target.value,
                        },
                      })
                    }
                    placeholder="https://play.google.com/store/apps/details?id=in.primerides.app"
                    className="w-full h-9 px-3 border border-slate-200 rounded-xl bg-white focus:border-[#c59b27] focus:outline-none"
                  />
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Apple App Store URL
                  </label>
                  <input
                    type="text"
                    value={data.mobileApp?.iosStoreUrl || ""}
                    onChange={(e) =>
                      setData({
                        ...data,
                        mobileApp: {
                          ...(data.mobileApp || DEFAULT_NOTIFICATION_SETTINGS.mobileApp!),
                          iosStoreUrl: e.target.value,
                        },
                      })
                    }
                    placeholder="https://apps.apple.com/app/primerides/id..."
                    className="w-full h-9 px-3 border border-slate-200 rounded-xl bg-white focus:border-[#c59b27] focus:outline-none"
                  />
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Minimum Supported Version
                  </label>
                  <input
                    type="text"
                    value={data.mobileApp?.minSupportedVersion || "1.0.0"}
                    onChange={(e) =>
                      setData({
                        ...data,
                        mobileApp: {
                          ...(data.mobileApp || DEFAULT_NOTIFICATION_SETTINGS.mobileApp!),
                          minSupportedVersion: e.target.value,
                        },
                      })
                    }
                    className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono bg-white focus:border-[#c59b27] focus:outline-none"
                  />
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Latest Published Version
                  </label>
                  <input
                    type="text"
                    value={data.mobileApp?.latestVersion || "1.0.0"}
                    onChange={(e) =>
                      setData({
                        ...data,
                        mobileApp: {
                          ...(data.mobileApp || DEFAULT_NOTIFICATION_SETTINGS.mobileApp!),
                          latestVersion: e.target.value,
                        },
                      })
                    }
                    className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono bg-white focus:border-[#c59b27] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                <label
                  className={`admin-push-tile ${
                    data.mobileApp?.forceUpdate ? "is-active" : ""
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-[#090e1a]">Force / Prompt App Update</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Show update banner to devices below Latest Version
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(data.mobileApp?.forceUpdate)}
                    onChange={(e) =>
                      setData({
                        ...data,
                        mobileApp: {
                          ...(data.mobileApp || DEFAULT_NOTIFICATION_SETTINGS.mobileApp!),
                          forceUpdate: e.target.checked,
                        },
                      })
                    }
                    className="w-4 h-4 shrink-0"
                  />
                </label>

                <label
                  className={`admin-push-tile ${
                    data.mobileApp?.maintenanceMode ? "border-rose-300 bg-rose-50/50" : ""
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-rose-800">Mobile Maintenance Banner</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Display scheduled maintenance advisory inside Android &amp; iOS apps
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(data.mobileApp?.maintenanceMode)}
                    onChange={(e) =>
                      setData({
                        ...data,
                        mobileApp: {
                          ...(data.mobileApp || DEFAULT_NOTIFICATION_SETTINGS.mobileApp!),
                          maintenanceMode: e.target.checked,
                        },
                      })
                    }
                    className="w-4 h-4 shrink-0 accent-rose-600"
                  />
                </label>
              </div>

              {data.mobileApp?.maintenanceMode && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Maintenance Notice Message
                  </label>
                  <input
                    type="text"
                    value={data.mobileApp?.maintenanceMessage || ""}
                    onChange={(e) =>
                      setData({
                        ...data,
                        mobileApp: {
                          ...(data.mobileApp || DEFAULT_NOTIFICATION_SETTINGS.mobileApp!),
                          maintenanceMessage: e.target.value,
                        },
                      })
                    }
                    className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-white"
                  />
                </div>
              )}
            </div>
          </AdminCard>
        )}

        {/* TAB 4: WEBSITE TOP ANNOUNCEMENT BAR */}
        {activeTab === "banner" && (
          <AdminCard className="admin-data-card admin-section-pad space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-base font-extrabold text-[#090e1a] mb-0.5">
                  Website Top Announcement Bar
                </h2>
                <p className="text-xs text-slate-500 mb-0">
                  Show a dismissible top promotion ribbon across storefront pages.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={data.announcementBar.enabled}
                onClick={() =>
                  setData({
                    ...data,
                    announcementBar: {
                      ...data.announcementBar,
                      enabled: !data.announcementBar.enabled,
                    },
                  })
                }
                className={`inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border text-xs font-bold cursor-pointer transition-all ${
                  data.announcementBar.enabled
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-slate-100 border-slate-200 text-slate-600"
                }`}
              >
                <span
                  className={`w-8 h-4.5 rounded-full relative inline-flex items-center transition-colors ${
                    data.announcementBar.enabled ? "bg-emerald-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                      data.announcementBar.enabled ? "translate-x-4" : "translate-x-0.5"
                    }`}
                  />
                </span>
                <span>{data.announcementBar.enabled ? "Visible on Website" : "Hidden / Disabled"}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Badge Label</label>
                <input
                  type="text"
                  value={data.announcementBar.badgeText}
                  onChange={(e) =>
                    setData({
                      ...data,
                      announcementBar: { ...data.announcementBar, badgeText: e.target.value },
                    })
                  }
                  className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-[#c59b27] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Action Button Text</label>
                <input
                  type="text"
                  value={data.announcementBar.linkText}
                  onChange={(e) =>
                    setData({
                      ...data,
                      announcementBar: { ...data.announcementBar, linkText: e.target.value },
                    })
                  }
                  className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-[#c59b27] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Action Link URL</label>
                <input
                  type="text"
                  placeholder="/cars"
                  value={data.announcementBar.linkUrl || ""}
                  onChange={(e) =>
                    setData({
                      ...data,
                      announcementBar: { ...data.announcementBar, linkUrl: e.target.value },
                    })
                  }
                  className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-[#c59b27] focus:outline-none font-mono"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">Announcement Headline / Copy</label>
              <input
                type="text"
                value={data.announcementBar.text}
                onChange={(e) =>
                  setData({
                    ...data,
                    announcementBar: { ...data.announcementBar, text: e.target.value },
                  })
                }
                className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-[#c59b27] focus:outline-none"
              />
            </div>
          </AdminCard>
        )}
      </form>

      {/* TEST & BROADCAST TOOLS ON THEIR RESPECTIVE TABS */}
      {activeTab === "templates" && (
        <form onSubmit={handleTestVeblika} className="mt-5">
          <AdminCard className="admin-data-card admin-section-pad border-[#e6d7ad] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-[#c59b27]" />
                <h3 className="font-extrabold text-sm text-[#090e1a] mb-0">
                  Live Veblika Test Dispatch
                </h3>
              </div>
              <span className="text-xs text-slate-500">
                Verify template delivery directly through Veblika WhatsApp gateway
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Recipient WhatsApp *</label>
                <input
                  type="text"
                  required
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="e.g. 8800003301"
                  className="w-full h-10 px-3 border border-slate-200 rounded-xl font-mono bg-slate-50 focus:bg-white focus:border-[#c59b27] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Dispatch Mode</label>
                <select
                  value={testMode}
                  onChange={(e) => setTestMode(e.target.value as "template" | "text")}
                  className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-white"
                >
                  <option value="template">Approved Meta Template</option>
                  <option value="text">Session Text (24hr window only)</option>
                </select>
              </div>
              {testMode === "template" ? (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Template Name *</label>
                  <input
                    type="text"
                    required
                    value={testTemplateName}
                    onChange={(e) => setTestTemplateName(e.target.value)}
                    placeholder="e.g. primerides_booking_confirmed"
                    className="w-full h-10 px-3 border border-slate-200 rounded-xl font-mono bg-slate-50 focus:bg-white"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Message Text</label>
                  <input
                    type="text"
                    value={testTextMessage}
                    onChange={(e) => setTestTextMessage(e.target.value)}
                    className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white"
                  />
                </div>
              )}
            </div>

            {testMode === "template" && (
              <div className="text-xs">
                <label className="block font-bold text-slate-700 mb-1">
                  Comma-Separated Template Variables (<code>{"{{1}}"}, {"{{2}}"}, ...</code>)
                </label>
                <input
                  type="text"
                  value={testParamsCsv}
                  onChange={(e) => setTestParamsCsv(e.target.value)}
                  className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <AdminButton type="submit" variant="primary" size="sm" isLoading={isTesting} icon={<Send className="w-3.5 h-3.5" />}>
                Send Test via Veblika
              </AdminButton>

              {testResult && (
                <div
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
                    testResult.sent
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-rose-50 text-rose-800 border-rose-200"
                  }`}
                >
                  {testResult.sent
                    ? `Sent (${testResult.mode})${testResult.providerMessageId ? ` — ID: ${testResult.providerMessageId}` : ""}`
                    : `Failed (${testResult.errorType || testResult.mode}): ${testResult.error}`}
                </div>
              )}
            </div>
          </AdminCard>
        </form>
      )}

      {activeTab === "push" && (
        <form onSubmit={handleSendPushBroadcast} className="mt-5">
          <AdminCard className="admin-data-card admin-section-pad border-[#e6d7ad] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <BellRing className="w-4 h-4 text-[#c59b27]" />
                <h3 className="font-extrabold text-sm text-[#090e1a] mb-0">
                  Send Mobile Push Broadcast / Test Alert
                </h3>
              </div>
              <span className="text-xs text-slate-500">
                Delivers to registered Android/iOS Expo Push tokens &amp; in-app inbox
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Push Title *</label>
                <input
                  type="text"
                  required
                  value={pushTitle}
                  onChange={(e) => setPushTitle(e.target.value)}
                  placeholder="e.g. Weekend 20% OFF on SUVs"
                  className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tap Destination Screen</label>
                <select
                  value={pushRoute}
                  onChange={(e) => setPushRoute(e.target.value)}
                  className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-white"
                >
                  <option value="/(tabs)">Explore Fleet &amp; Promos</option>
                  <option value="/(tabs)/bookings">My Rides &amp; Bookings</option>
                  <option value="/account/payments">Payments &amp; Ledger</option>
                  <option value="/account/documents">KYC Verification</option>
                  <option value="/(tabs)/concierge">Hubs &amp; FAQs</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Target Phone / ID (Blank = All)
                </label>
                <input
                  type="text"
                  value={pushTestTarget}
                  onChange={(e) => setPushTestTarget(e.target.value)}
                  placeholder="Leave blank to broadcast all users"
                  className="w-full h-10 px-3 border border-slate-200 rounded-xl font-mono bg-slate-50 focus:bg-white"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">Message Body *</label>
              <textarea
                rows={2}
                required
                value={pushBody}
                onChange={(e) => setPushBody(e.target.value)}
                placeholder="Book Fortuner 4x4 or Thar with code WELCOME10 before Sunday midnight!"
                className="w-full p-2.5 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <AdminButton
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSendingPush}
                icon={<BellRing className="w-3.5 h-3.5" />}
              >
                {pushTestTarget.trim() ? "Send Test Push to Customer" : "Broadcast Push to All Devices"}
              </AdminButton>

              {pushResultMsg && (
                <div
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
                    pushResultMsg.ok
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-rose-50 text-rose-800 border-rose-200"
                  }`}
                >
                  {pushResultMsg.text}
                </div>
              )}
            </div>
          </AdminCard>
        </form>
      )}
    </PageContainer>
  );
}
