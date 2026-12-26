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

  // Live Test Dispatch state
  const [testPhone, setTestPhone] = useState("7015312155");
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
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

      setSuccessMsg("Announcement bar, notification templates, and Veblika configuration saved.");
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

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Communications & WhatsApp API"
        title="Notifications & Veblika WhatsApp"
        description="Configure Veblika approved Meta WhatsApp templates, announcement tickers, and operations alerts."
        icon={<Bell className="w-5 h-5 text-[#c59b27]" />}
        actions={
          <AdminButton
            onClick={handleSave}
            disabled={isSaving || isLoading}
            className="btn btn-primary btn-sm d-inline-flex align-items-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? "Saving..." : "Save Notification Rules"}</span>
          </AdminButton>
        }
      />

      {successMsg && (
        <div className="mb-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-3 shadow-xs">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <div className="text-sm font-semibold">{successMsg}</div>
        </div>
      )}

      {errorMsg && (
        <div className="mb-4 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-3 shadow-xs">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          <div className="text-sm font-semibold">{errorMsg}</div>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Section 1: Veblika WhatsApp Cloud Integration & Template Mapping */}
        <AdminCard className="p-5 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              <h2 className="text-base font-bold text-slate-900">
                Veblika WhatsApp API &amp; Approved Template Mapping
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <AdminBadge
                variant={veblikaStatus?.apiKeyConfigured ? "success" : "danger"}
                className="text-[11px]"
              >
                API Key: {veblikaStatus?.apiKeyConfigured ? "Configured" : "Missing"}
              </AdminBadge>
              <AdminBadge
                variant={veblikaStatus?.phoneNumberIdConfigured ? "success" : "danger"}
                className="text-[11px]"
              >
                Phone Number ID: {veblikaStatus?.phoneNumberIdConfigured ? "Configured" : "Missing"}
              </AdminBadge>
            </div>
          </div>

          <p className="text-xs text-slate-600 mb-0">
            Enter the exact <strong>Approved Meta Template Names</strong> from your Veblika dashboard (<code>Marketing → Templates</code>). When set, automated events send structured <code>type: &quot;template&quot;</code> messages so Meta delivers even outside the 24-hour customer chat window. Environment variables (<code>VEBLIKA_TEMPLATE_*</code>) take precedence if set.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Template Language Code
              </label>
              <input
                type="text"
                value={tpl.language}
                onChange={(e) => updateVeblikaTemplate("language", e.target.value)}
                placeholder="en"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
              />
              <span className="text-[11px] text-slate-500">Default: en (matches Veblika template language)</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                1. Booking Confirmed Template
              </label>
              <input
                type="text"
                value={tpl.bookingConfirmedName}
                onChange={(e) => updateVeblikaTemplate("bookingConfirmedName", e.target.value)}
                placeholder={veblikaStatus?.envTemplates.bookingConfirmedName || "e.g. booking_confirmed"}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
              />
              <span className="text-[11px] text-slate-500">
                Vars: <code>{"{{1}}"}</code> Name, <code>{"{{2}}"}</code> Code, <code>{"{{3}}"}</code> Car, <code>{"{{4}}"}</code> Pickup, <code>{"{{5}}"}</code> Return, <code>{"{{6}}"}</code> Paid
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                2. KYC Approved Template
              </label>
              <input
                type="text"
                value={tpl.kycApprovedName}
                onChange={(e) => updateVeblikaTemplate("kycApprovedName", e.target.value)}
                placeholder={veblikaStatus?.envTemplates.kycApprovedName || "e.g. kyc_approved"}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
              />
              <span className="text-[11px] text-slate-500">
                Vars: <code>{"{{1}}"}</code> Customer Name
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                3. KYC Rejected Template
              </label>
              <input
                type="text"
                value={tpl.kycRejectedName}
                onChange={(e) => updateVeblikaTemplate("kycRejectedName", e.target.value)}
                placeholder={veblikaStatus?.envTemplates.kycRejectedName || "e.g. kyc_rejected"}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
              />
              <span className="text-[11px] text-slate-500">
                Vars: <code>{"{{1}}"}</code> Customer Name, <code>{"{{2}}"}</code> Reason
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                4. Booking Cancelled Template
              </label>
              <input
                type="text"
                value={tpl.bookingCancelledName}
                onChange={(e) => updateVeblikaTemplate("bookingCancelledName", e.target.value)}
                placeholder={veblikaStatus?.envTemplates.bookingCancelledName || "e.g. booking_cancelled"}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
              />
              <span className="text-[11px] text-slate-500">
                Vars: <code>{"{{1}}"}</code> Name, <code>{"{{2}}"}</code> Booking Code, <code>{"{{3}}"}</code> Refund Info
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                5. Password Reset Template (Optional)
              </label>
              <input
                type="text"
                value={tpl.passwordResetName}
                onChange={(e) => updateVeblikaTemplate("passwordResetName", e.target.value)}
                placeholder={veblikaStatus?.envTemplates.passwordResetName || "e.g. password_reset"}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
              />
              <span className="text-[11px] text-slate-500">
                Vars: <code>{"{{1}}"}</code> Reset URL / Token
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                6. Operations Alert Template (Optional)
              </label>
              <input
                type="text"
                value={tpl.adminAlertName}
                onChange={(e) => updateVeblikaTemplate("adminAlertName", e.target.value)}
                placeholder={veblikaStatus?.envTemplates.adminAlertName || "e.g. admin_booking_alert"}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
              />
              <span className="text-[11px] text-slate-500">
                Vars: <code>{"{{1}}"}</code> Code, <code>{"{{2}}"}</code> Name, <code>{"{{3}}"}</code> Event/Car, <code>{"{{4}}"}</code> Time, <code>{"{{5}}"}</code> Amount
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                7. Customer OTP Template (Optional)
              </label>
              <input
                type="text"
                value={tpl.otpName || ""}
                onChange={(e) => updateVeblikaTemplate("otpName", e.target.value)}
                placeholder={veblikaStatus?.envTemplates.otpName || "e.g. primerides_otp_code"}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
              />
              <span className="text-[11px] text-slate-500">
                Vars: <code>{"{{1}}"}</code> 6-digit OTP code (Authentication template)
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                8. Payment Pending Reminder Template (Optional)
              </label>
              <input
                type="text"
                value={tpl.paymentReminderName || ""}
                onChange={(e) => updateVeblikaTemplate("paymentReminderName", e.target.value)}
                placeholder={veblikaStatus?.envTemplates.paymentReminderName || "e.g. primerides_payment_reminder"}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
              />
              <span className="text-[11px] text-slate-500">
                Vars: <code>{"{{1}}"}</code> Name, <code>{"{{2}}"}</code> Code, <code>{"{{3}}"}</code> Car, <code>{"{{4}}"}</code> Amount Due
              </span>
            </div>
          </div>
        </AdminCard>

        {/* Section 2: Top Announcement Bar */}
        <AdminCard className="card border mb-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#c59b27]" />
              <h2 className="text-base font-bold text-slate-900">Website Top Announcement Bar</h2>
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={data.announcementBar.enabled}
                onChange={(e) =>
                  setData({
                    ...data,
                    announcementBar: { ...data.announcementBar, enabled: e.target.checked },
                  })
                }
                className="w-4 h-4 text-[#c59b27] rounded focus:ring-[#c59b27]"
              />
              <span>{data.announcementBar.enabled ? "Active on Website" : "Disabled"}</span>
            </label>
          </div>

          <div className="row g-3 pt-3">
            <div className="col-12 col-md-4">
              <label className="form-label fw-semibold text-dark mb-1">Badge Label</label>
              <input
                type="text"
                value={data.announcementBar.badgeText}
                onChange={(e) =>
                  setData({
                    ...data,
                    announcementBar: { ...data.announcementBar, badgeText: e.target.value },
                  })
                }
                className="form-control form-control-sm"
              />
            </div>

            <div className="col-12 col-md-4">
              <label className="form-label fw-semibold text-dark mb-1">Action Button Text</label>
              <input
                type="text"
                value={data.announcementBar.linkText}
                onChange={(e) =>
                  setData({
                    ...data,
                    announcementBar: { ...data.announcementBar, linkText: e.target.value },
                  })
                }
                className="form-control form-control-sm"
              />
            </div>

            <div className="col-12 col-md-4">
              <label className="form-label fw-semibold text-dark mb-1">Action Link URL</label>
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
                className="form-control form-control-sm"
              />
            </div>

            <div className="col-12">
              <label className="form-label fw-semibold text-dark mb-1">Announcement Headline / Promotion</label>
              <input
                type="text"
                value={data.announcementBar.text}
                onChange={(e) =>
                  setData({
                    ...data,
                    announcementBar: { ...data.announcementBar, text: e.target.value },
                  })
                }
                className="form-control form-control-sm"
              />
            </div>
          </div>
        </AdminCard>

        {/* Section 3: Fallback Free-Form Message Templates */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900">24-Hour Window &amp; SMS Message Templates</h3>
            <span className="text-xs text-slate-500">Variables: {"{customer_name}"}, {"{booking_id}"}, {"{car_name}"}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <AdminCard className="p-5 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="font-bold text-xs text-slate-900">1. Booking Confirmed</span>
                <AdminBadge variant="neutral" className="text-[10px]">WhatsApp &amp; SMS</AdminBadge>
              </div>
              <textarea
                rows={3}
                value={data.templates.bookingConfirmed.whatsapp}
                onChange={(e) =>
                  setData({
                    ...data,
                    templates: {
                      ...data.templates,
                      bookingConfirmed: {
                        ...data.templates.bookingConfirmed,
                        whatsapp: e.target.value,
                      },
                    },
                  })
                }
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:ring-1 focus:ring-[#c59b27]"
              />
            </AdminCard>

            <AdminCard className="p-5 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="font-bold text-xs text-slate-900">2. KYC Approved (Handover Ready)</span>
                <AdminBadge variant="neutral" className="text-[10px]">Gate Passed</AdminBadge>
              </div>
              <textarea
                rows={3}
                value={data.templates.kycApproved.whatsapp}
                onChange={(e) =>
                  setData({
                    ...data,
                    templates: {
                      ...data.templates,
                      kycApproved: {
                        ...data.templates.kycApproved,
                        whatsapp: e.target.value,
                      },
                    },
                  })
                }
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:ring-1 focus:ring-[#c59b27]"
              />
            </AdminCard>

            <AdminCard className="p-5 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="font-bold text-xs text-slate-900">3. KYC Rejected (Re-upload Alert)</span>
                <AdminBadge variant="neutral" className="text-[10px]">WhatsApp &amp; SMS</AdminBadge>
              </div>
              <textarea
                rows={3}
                value={data.templates.kycRejected.whatsapp}
                onChange={(e) =>
                  setData({
                    ...data,
                    templates: {
                      ...data.templates,
                      kycRejected: {
                        ...data.templates.kycRejected,
                        whatsapp: e.target.value,
                      },
                    },
                  })
                }
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:ring-1 focus:ring-[#c59b27]"
              />
            </AdminCard>

            <AdminCard className="p-5 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="font-bold text-xs text-slate-900">4. Trip Handover Reminder</span>
                <AdminBadge variant="neutral" className="text-[10px]">WhatsApp &amp; SMS</AdminBadge>
              </div>
              <textarea
                rows={3}
                value={data.templates.tripReminder.whatsapp}
                onChange={(e) =>
                  setData({
                    ...data,
                    templates: {
                      ...data.templates,
                      tripReminder: {
                        ...data.templates.tripReminder,
                        whatsapp: e.target.value,
                      },
                    },
                  })
                }
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:ring-1 focus:ring-[#c59b27]"
              />
            </AdminCard>
          </div>
        </div>

        {/* Section 4: Operations Staff Alerts */}
        <AdminCard className="p-5 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#c59b27]" />
              <h3 className="font-bold text-sm text-slate-900">Operations Staff Event Dispatch</h3>
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={data.adminAlerts.newBookingSms}
                onChange={(e) =>
                  setData({
                    ...data,
                    adminAlerts: { ...data.adminAlerts, newBookingSms: e.target.checked },
                  })
                }
                className="w-4 h-4 text-[#c59b27] rounded"
              />
              <span>Send WhatsApp Alert on Booking</span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="form-label fw-semibold text-dark mb-1">Owner / Admin WhatsApp Number</label>
              <input
                type="text"
                value={data.adminAlerts.alertWhatsappPhone ?? data.adminAlerts.alertPhone ?? "+917015312155"}
                onChange={(e) =>
                  setData({
                    ...data,
                    adminAlerts: { ...data.adminAlerts, alertWhatsappPhone: e.target.value },
                  })
                }
                placeholder="+917015312155"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:ring-1 focus:ring-[#c59b27] font-mono"
              />
              <span className="text-[11px] text-slate-500">Receives live WhatsApp alerts for bookings, payments &amp; KYC</span>
            </div>
            <div>
              <label className="form-label fw-semibold text-dark mb-1">Operations SMS Mobile Number</label>
              <input
                type="text"
                value={data.adminAlerts.alertPhone}
                onChange={(e) =>
                  setData({
                    ...data,
                    adminAlerts: { ...data.adminAlerts, alertPhone: e.target.value },
                  })
                }
                placeholder="+917015312155"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:ring-1 focus:ring-[#c59b27] font-mono"
              />
              <span className="text-[11px] text-slate-500">Receives SMS alerts when SMS toggle is checked below</span>
            </div>
            <div>
              <label className="form-label fw-semibold text-dark mb-1">Operations Alert Email</label>
              <input
                type="email"
                value={data.adminAlerts.alertEmail}
                onChange={(e) =>
                  setData({
                    ...data,
                    adminAlerts: { ...data.adminAlerts, alertEmail: e.target.value },
                  })
                }
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:ring-1 focus:ring-[#c59b27]"
              />
            </div>
          </div>

          {/* Where to Get What: Admin Matrix */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-xs text-slate-900">Where to Get What — Admin Alert Channel Matrix</h4>
              <span className="text-[11px] text-slate-500">
                Choose which events trigger WhatsApp, SMS, or Email to your Admin contacts
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
                  <div
                    key={row.key}
                    className="p-3.5 rounded-xl border border-[#e8edf2] bg-slate-50/60 flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="font-bold text-xs text-[#090e1a]">{row.label}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{row.hint}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200/70">
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rule.whatsapp}
                          onChange={(e) => toggle("whatsapp", e.target.checked)}
                          aria-label={`${row.label} Admin WhatsApp`}
                          className="w-4 h-4 accent-[#c59b27] cursor-pointer"
                        />
                        <span>WhatsApp</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rule.sms}
                          onChange={(e) => toggle("sms", e.target.checked)}
                          aria-label={`${row.label} Admin SMS`}
                          className="w-4 h-4 accent-[#c59b27] cursor-pointer"
                        />
                        <span>SMS</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rule.email}
                          onChange={(e) => toggle("email", e.target.checked)}
                          aria-label={`${row.label} Admin Email`}
                          className="w-4 h-4 accent-[#c59b27] cursor-pointer"
                        />
                        <span>Email</span>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Customer Channel Policy Matrix */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-bold text-xs text-slate-900">Customer Channel &amp; OTP Delivery Management</h4>
                <p className="text-[11px] text-slate-500">
                  Control whether customers can choose SMS vs WhatsApp in their profile/login, and which channels each use case permits.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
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
                    className="w-4 h-4 accent-[#c59b27]"
                  />
                  <span>Allow Customer SMS/WhatsApp Choice</span>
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
                  className="px-2.5 py-1 border border-slate-300 rounded-lg bg-white text-xs font-medium"
                >
                  <option value="both">Default: Both WA &amp; SMS</option>
                  <option value="whatsapp">Default: WhatsApp Only</option>
                  <option value="sms">Default: SMS Only</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
                  <div
                    key={row.key}
                    className="p-3.5 rounded-xl border border-[#e8edf2] bg-slate-50/60 flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="font-bold text-xs text-[#090e1a]">{row.label}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{row.hint}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200/70">
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rule.allowWhatsapp}
                          onChange={(e) => toggle("allowWhatsapp", e.target.checked)}
                          aria-label={`${row.label} Customer WhatsApp`}
                          className="w-4 h-4 accent-[#c59b27] cursor-pointer"
                        />
                        <span>Allow WhatsApp</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rule.allowSms}
                          onChange={(e) => toggle("allowSms", e.target.checked)}
                          aria-label={`${row.label} Customer SMS`}
                          className="w-4 h-4 accent-[#c59b27] cursor-pointer"
                        />
                        <span>Allow SMS</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rule.sendEmail}
                          onChange={(e) => toggle("sendEmail", e.target.checked)}
                          aria-label={`${row.label} Customer Email`}
                          className="w-4 h-4 accent-[#c59b27] cursor-pointer"
                        />
                        <span>Send Email</span>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </AdminCard>

        {/* Mobile App Push Notification & Store Version Controls */}
        <AdminCard className="p-5 bg-white border border-[#e8edf2] rounded-3 shadow-xs space-y-5 mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#c59b27]" />
              <h3 className="font-bold text-sm text-slate-900">
                Android &amp; iOS Mobile Push &amp; App Controls
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <AdminBadge variant="neutral">Devices: {deviceStats.totalActive}</AdminBadge>
              <AdminBadge variant="neutral">Android: {deviceStats.android}</AdminBadge>
              <AdminBadge variant="neutral">iOS: {deviceStats.ios}</AdminBadge>
              <AdminBadge variant={deviceStats.expoReady > 0 ? "success" : "warning"}>
                Push Tokens: {deviceStats.expoReady}
              </AdminBadge>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {(
              [
                { key: "enabled", label: "Master Mobile Push Enabled" },
                { key: "sendOnBooking", label: "Booking Created / Confirmed / Cancelled" },
                { key: "sendOnPayment", label: "Payment Alerts & Reminders" },
                { key: "sendOnKyc", label: "KYC Approved / Rejected" },
                { key: "sendOnStatusUpdate", label: "Trip Status Updates" },
                { key: "sendOnRefund", label: "Refund Initiated / Settled" },
              ] as const
            ).map((opt) => {
              const mp = data.mobilePush || DEFAULT_NOTIFICATION_SETTINGS.mobilePush!;
              return (
                <label
                  key={opt.key}
                  className="p-3 rounded-xl border border-[#e8edf2] bg-slate-50/70 flex items-center gap-2.5 cursor-pointer font-semibold text-slate-800"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(mp[opt.key])}
                    onChange={(e) =>
                      setData({
                        ...data,
                        mobilePush: { ...mp, [opt.key]: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-[#c59b27]"
                  />
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3 text-xs">
            <h4 className="font-bold text-slate-900">Mobile App Version, Store URLs &amp; Maintenance</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Google Play Store URL</label>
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
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Apple App Store URL</label>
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
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Minimum Supported Version</label>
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
                  placeholder="1.0.0"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Latest Published Version</label>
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
                  placeholder="1.0.0"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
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
                  className="w-4 h-4 accent-[#c59b27]"
                />
                <span>Prompt Users to Update Below Latest Version</span>
              </label>
              <label className="inline-flex items-center gap-2 font-semibold text-rose-700 cursor-pointer">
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
                  className="w-4 h-4 accent-rose-600"
                />
                <span>Enable Mobile App Maintenance Notice</span>
              </label>
            </div>

            {data.mobileApp?.maintenanceMode && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">Maintenance Notice Message</label>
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
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            )}
          </div>
        </AdminCard>
      </form>

      {/* Live Veblika Test Dispatch Panel (separate form so Enter doesn't overwrite settings) */}
      <form onSubmit={handleTestVeblika} className="mt-6">
        <AdminCard className="p-5 bg-white border border-[#e6d7ad] rounded-3 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Send className="w-4 h-4 text-[#c59b27]" />
              <h3 className="font-bold text-sm text-slate-900">Live Veblika Test Dispatch</h3>
            </div>
            <span className="text-xs text-slate-500">
              Send a real test message via automate.veblika.com to verify template approval
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slate-800 mb-1">Recipient WhatsApp Number *</label>
              <input
                type="text"
                required
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="e.g. 9045301702"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-800 mb-1">Dispatch Mode</label>
              <select
                value={testMode}
                onChange={(e) => setTestMode(e.target.value as "template" | "text")}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="template">Approved Meta Template</option>
                <option value="text">Session Text (24hr window only)</option>
              </select>
            </div>
            {testMode === "template" ? (
              <div>
                <label className="block font-bold text-slate-800 mb-1">Approved Template Name *</label>
                <input
                  type="text"
                  required
                  value={testTemplateName}
                  onChange={(e) => setTestTemplateName(e.target.value)}
                  placeholder="e.g. booking_confirmed"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            ) : (
              <div>
                <label className="block font-bold text-slate-800 mb-1">Text Body</label>
                <input
                  type="text"
                  value={testTextMessage}
                  onChange={(e) => setTestTextMessage(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            )}
          </div>

          {testMode === "template" && (
            <div className="text-xs">
              <label className="block font-bold text-slate-800 mb-1">
                Comma-Separated Variable Values (<code>{"{{1}}"}, {"{{2}}"}, ...</code>)
              </label>
              <input
                type="text"
                value={testParamsCsv}
                onChange={(e) => setTestParamsCsv(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <AdminButton type="submit" variant="primary" size="sm" isLoading={isTesting} icon={<Send className="w-3.5 h-3.5" />}>
              Send Test via Veblika
            </AdminButton>

            {testResult && (
              <div
                className={`px-3 py-2 rounded-lg text-xs font-semibold border ${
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

      {/* Send Mobile Push Broadcast / Test Push Form */}
      <form onSubmit={handleSendPushBroadcast} className="mt-6">
        <AdminCard className="p-5 bg-white border border-[#e6d7ad] rounded-3 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-[#c59b27]" />
              <h3 className="font-bold text-sm text-slate-900">
                Send Mobile Push Broadcast / Test Alert
              </h3>
            </div>
            <span className="text-xs text-slate-500">
              Delivers to registered Android/iOS Expo Push tokens &amp; in-app Notifications Inbox
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slate-800 mb-1">Push Title *</label>
              <input
                type="text"
                required
                value={pushTitle}
                onChange={(e) => setPushTitle(e.target.value)}
                placeholder="e.g. Weekend 20% OFF on SUVs"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-800 mb-1">Tap Destination Screen</label>
              <select
                value={pushRoute}
                onChange={(e) => setPushRoute(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="/(tabs)">Explore Fleet &amp; Promos</option>
                <option value="/(tabs)/bookings">My Rides &amp; Bookings</option>
                <option value="/account/payments">Payments &amp; Ledger</option>
                <option value="/account/documents">KYC Verification</option>
                <option value="/(tabs)/concierge">Hubs &amp; FAQs</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-800 mb-1">
                Test Target Phone / ID (blank = All Devices)
              </label>
              <input
                type="text"
                value={pushTestTarget}
                onChange={(e) => setPushTestTarget(e.target.value)}
                placeholder="Leave blank to broadcast all users"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="text-xs">
            <label className="block font-bold text-slate-800 mb-1">Notification Message Body *</label>
            <textarea
              rows={2}
              required
              value={pushBody}
              onChange={(e) => setPushBody(e.target.value)}
              placeholder="Book Fortuner 4x4 or Thar with code WELCOME10 before Sunday midnight!"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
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
                className={`px-3 py-2 rounded-lg text-xs font-semibold border ${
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
    </PageContainer>
  );
}
