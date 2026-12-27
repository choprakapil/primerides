/**
 * PrimeRides Notification & Communication Engine
 *
 * Architecture:
 * - Enterprise-grade notification pipeline supporting Email, SMS, and WhatsApp.
 * - Email: Resend adapter with luxury gold-accented HTML templates and graceful console stub.
 * - SMS: DLT-compliant Indian gateway adapter (Fast2SMS / MSG91) with phone normalizer.
 * - WhatsApp: Concierge direct link generator and Meta WhatsApp Cloud API adapter.
 *
 * Environment variables:
 *   RESEND_API_KEY             — Resend.com API key for production email delivery
 *   EMAIL_FROM / NOTIFICATION_FROM — Verified sender (default: noreply@primerides.in)
 *   ADMIN_ALERT_EMAIL          — Operations inbox for internal alerts
 *   SMS_PROVIDER               — "fast2sms" | "msg91" | "stub" (default: stub)
 *   FAST2SMS_API_KEY / SMS_API_KEY — Fast2SMS authorization key
 *   MSG91_AUTH_KEY             — MSG91 authorization key
 *   SMS_SENDER_ID              — DLT 6-character sender ID (default: PRMRDS)
 *   WHATSAPP_API_TOKEN         — Meta WhatsApp Cloud API access token
 *   WHATSAPP_PHONE_NUMBER_ID   — Meta WhatsApp business phone number ID
 */

import "server-only";
import { SITE_CONFIG } from "@/data/siteConfig";
import {
  getSiteSettings,
  getNotificationSettings,
  getNotificationSettingsAsync,
  type AdminNotificationEventKey,
  type CustomerNotificationChannel,
  type CustomerNotificationUseCaseKey,
  type NotificationSettings,
} from "@/server/settings";
import { getCustomerNotificationChannel } from "@/server/auth/preferences";
import { getPublicSiteUrl } from "@/lib/public-url";
import { formatIstDateTime } from "@/lib/dates";
import { sendCustomerPush } from "@/server/notifications/push";
export { formatIstDateTime };

// ─────────────────────────────────────────────────────────────────────────────
// Types & Contexts
// ─────────────────────────────────────────────────────────────────────────────

export interface NotificationPayload {
  to: string;             // Recipient email or phone number
  subject?: string;       // Email subject line
  body: string;           // Plain-text content (SMS / WhatsApp / Text-only email)
  htmlBody?: string;      // Responsive branded HTML email content
}

export interface BookingNotificationContext {
  customerId?: number;
  customerName: string;
  customerEmail?: string | null;
  customerPhone: string;
  bookingCode: string;
  carName: string;
  startDate: Date | string;
  endDate: Date | string;
  totalAmount: number;
  pickupLocation?: string | null;
  bookingStatus?: string;
  paymentStatus?: string;
}

export interface KycNotificationContext {
  customerId?: number;
  customerName: string;
  customerEmail?: string | null;
  customerPhone: string;
  documentType: string;
  status: "verified" | "rejected";
  rejectionReason?: string | null;
}

export interface PasswordResetNotificationContext {
  customerId?: number;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  resetUrl: string;
  expiresInMinutes?: number;
  preferredChannel?: CustomerNotificationChannel;
}

export interface CustomerOtpNotificationContext {
  customerId?: number;
  customerName?: string;
  phone: string;
  otp: string;
  purpose: "login" | "register" | "reset_password";
  channel?: "whatsapp" | "sms";
}

export interface PaymentEventNotificationContext {
  customerId?: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  bookingCode: string;
  carName: string;
  amount: number;
  method?: string;
  transactionRef?: string;
  reason?: string;
}

export interface BookingStatusUpdateNotificationContext {
  customerId?: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  bookingCode: string;
  carName: string;
  fromStatus: string;
  toStatus: string;
  reason?: string;
}

export interface RefundNotificationContext {
  customerId?: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  bookingCode: string;
  amount: number;
  status: "initiated" | "pending" | "refunded" | "failed";
  refundRef?: string;
  reason?: string;
}

export interface KycSubmittedNotificationContext {
  customerId?: number;
  customerName: string;
  customerPhone: string;
  documentType: string;
}

export interface NewLeadNotificationContext {
  name: string;
  phone: string;
  email?: string | null;
  carType?: string | null;
  pickupCity?: string | null;
  message?: string;
}

export interface PaymentPendingReminderContext {
  customerId?: number;
  customerName: string;
  customerEmail?: string | null;
  customerPhone: string;
  bookingId: number;
  bookingCode: string;
  carName: string;
  amountDue: number;
  expiresInMinutes?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Luxury Gold Email Template Builder
// ─────────────────────────────────────────────────────────────────────────────

interface EmailTemplateOptions {
  title: string;
  badgeText?: string;
  badgeVariant?: "gold" | "green" | "red" | "blue";
  recipientName: string;
  introText: string;
  items?: { label: string; value: string; isHighlight?: boolean }[];
  warningText?: string;
  ctaText?: string;
  ctaUrl?: string;
  footerNote?: string;
}

function escapeEmailHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderBrandEmailTemplate(opts: EmailTemplateOptions): string {
  const badgeColors = {
    gold: { bg: "rgba(197, 155, 39, 0.15)", text: "#f7d58b", border: "rgba(197, 155, 39, 0.4)" },
    green: { bg: "rgba(34, 197, 94, 0.15)", text: "#86efac", border: "rgba(34, 197, 94, 0.4)" },
    red: { bg: "rgba(239, 68, 68, 0.15)", text: "#fca5a5", border: "rgba(239, 68, 68, 0.4)" },
    blue: { bg: "rgba(59, 130, 246, 0.15)", text: "#93c5fd", border: "rgba(59, 130, 246, 0.4)" },
  };

  const badgeStyle = badgeColors[opts.badgeVariant || "gold"];

  const itemsHtml = opts.items && opts.items.length > 0
    ? `
      <table style="width:100%;border-collapse:collapse;margin:20px 0;background:#0d1424;border-radius:12px;border:1px solid #1e293b;overflow:hidden">
        <tbody>
          ${opts.items.map((item, idx) => `
            <tr style="${idx > 0 ? "border-top:1px solid #1e293b;" : ""}">
              <td style="padding:12px 18px;color:#94a3b8;font-size:13px;width:38%">${escapeEmailHtml(item.label)}</td>
              <td style="padding:12px 18px;color:${item.isHighlight ? "#f7d58b" : "#f8fafc"};font-size:${item.isHighlight ? "16px" : "14px"};font-weight:${item.isHighlight ? "700" : "500"};text-align:right">${escapeEmailHtml(item.value)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `
    : "";

  const ctaHtml = opts.ctaUrl && opts.ctaText
    ? `
      <div style="text-align:center;margin:28px 0 16px 0">
        <a href="${escapeEmailHtml(opts.ctaUrl)}" style="display:inline-block;background:linear-gradient(135deg, #f7d58b 0%, #c59b27 100%);color:#090e1a;font-weight:700;font-size:14px;text-decoration:none;padding:12px 32px;border-radius:9999px;letter-spacing:0.5px;box-shadow:0 4px 14px rgba(197, 155, 39, 0.25)">
          ${escapeEmailHtml(opts.ctaText)} →
        </a>
      </div>
    `
    : "";

  const warningHtml = opts.warningText
    ? `
      <div style="background:rgba(239, 68, 68, 0.1);border-left:3px solid #ef4444;padding:12px 16px;border-radius:4px;margin:20px 0;color:#fca5a5;font-size:13px;line-height:1.5">
        ${escapeEmailHtml(opts.warningText)}
      </div>
    `
    : "";

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeEmailHtml(opts.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#060a12;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#060a12;padding:40px 16px">
    <tr>
      <td align="center">
        <!-- Master Card -->
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width:540px;background:#0d1424;border:1px solid #1e293b;border-radius:18px;overflow:hidden;box-shadow:0 20px 40px rgba(0,0,0,0.5)">
          <!-- Brand Header -->
          <tr>
            <td style="background:linear-gradient(180deg, #151f34 0%, #0d1424 100%);padding:32px 36px;border-bottom:1px solid #1e293b;text-align:center">
              <span style="font-size:24px;font-weight:800;letter-spacing:3px;color:#f7d58b;text-transform:uppercase">PRIME<span style="color:#c59b27">RIDES</span></span>
              <div style="font-size:11px;letter-spacing:3px;color:#94a3b8;text-transform:uppercase;margin-top:4px;font-weight:500">Luxury Self-Drive Fleet</div>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:36px">
              ${opts.badgeText ? `
                <div style="margin-bottom:16px">
                  <span style="display:inline-block;background:${badgeStyle.bg};color:${badgeStyle.text};border:1px solid ${badgeStyle.border};font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;padding:4px 12px;border-radius:9999px">
                    ${escapeEmailHtml(opts.badgeText)}
                  </span>
                </div>
              ` : ""}

              <h1 style="color:#f8fafc;font-size:22px;font-weight:700;margin:0 0 16px 0;letter-spacing:-0.3px">${escapeEmailHtml(opts.title)}</h1>
              <p style="color:#cbd5e1;font-size:14px;line-height:1.6;margin:0 0 16px 0">Dear <strong>${escapeEmailHtml(opts.recipientName)}</strong>,</p>
              <p style="color:#cbd5e1;font-size:14px;line-height:1.6;margin:0 0 20px 0">${escapeEmailHtml(opts.introText)}</p>

              ${itemsHtml}
              ${warningHtml}
              ${ctaHtml}

              <div style="margin-top:32px;padding-top:20px;border-top:1px solid #1e293b;color:#94a3b8;font-size:12px;line-height:1.6">
                ${opts.footerNote || "For instant concierge assistance or booking modifications, reply to this email or connect with our 24/7 dedicated support desk."}
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#090d18;padding:24px 36px;border-top:1px solid #172033;text-align:center;color:#64748b;font-size:11px;line-height:1.6">
              © ${new Date().getFullYear()} PrimeRides Luxury Mobility. All rights reserved.<br>
              Delhi NCR • Lucknow
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

// ─────────────────────────────────────────────────────────────────────────────
// Delivery Primitives
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Dispatches an email via Resend API or logs gracefully to the console.
 */
export async function sendEmail(payload: NotificationPayload): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || process.env.NOTIFICATION_FROM || "PrimeRides <noreply@primerides.in>";

  if (!apiKey) {
    console.log(
      `[Notification:Email:STUB] TO=${payload.to} SUBJECT="${payload.subject}"\n${payload.body}`
    );
    return;
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [payload.to],
        subject: payload.subject || "Notification from PrimeRides",
        text: payload.body,
        html: payload.htmlBody || `<pre>${escapeEmailHtml(payload.body)}</pre>`,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error("[Notification:Email] Resend delivery failed:", err);
      import("@/server/logging/forensic")
        .then(({ recordForensicEvent }) =>
          recordForensicEvent({
            category: "ERROR",
            severity: "warn",
            action: "EMAIL_RESEND_FAILED",
            summary: `Email delivery failed for ${payload.to}: ${err.slice(0, 200)}`,
          })
        )
        .catch(() => {});
    }
  } catch (err) {
    console.error("[Notification:Email] Resend request error:", err);
    import("@/server/logging/forensic")
      .then(({ recordForensicEvent }) =>
        recordForensicEvent({
          category: "ERROR",
          severity: "warn",
          action: "EMAIL_RESEND_EXCEPTION",
          summary: `Email request threw error for ${payload.to}`,
          meta: { error: err instanceof Error ? err.message : String(err) },
        })
      )
      .catch(() => {});
  }
}

/**
 * Normalises phone number to 10-digit Indian standard.
 */
export function normalizeIndianPhone(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.substring(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.substring(1);
  }
  return digits.slice(-10);
}

export interface SmsDispatchResult {
  sent: boolean;
  mode: "fast2sms" | "msg91" | "stub";
  error?: string;
}

/**
 * Dispatches an SMS via Fast2SMS, MSG91, or logs gracefully as a stub.
 */
export async function sendSMS(phone: string, message: string, dltTemplateId?: string): Promise<SmsDispatchResult> {
  const cleanPhone = normalizeIndianPhone(phone);
  const provider = (process.env.SMS_PROVIDER || "stub").toLowerCase();
  const fast2SmsKey = process.env.FAST2SMS_API_KEY || (provider === "fast2sms" ? process.env.SMS_API_KEY : undefined);
  const msg91Key = process.env.MSG91_AUTH_KEY || (provider === "msg91" ? process.env.SMS_API_KEY : undefined);
  const senderId = process.env.SMS_SENDER_ID || "PRMRDS";

  // Fast2SMS Integration
  if (fast2SmsKey) {
    try {
      const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
        method: "POST",
        headers: {
          authorization: fast2SmsKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          route: dltTemplateId ? "dlt" : "q",
          message,
          numbers: cleanPhone,
          flash: 0,
          ...(dltTemplateId ? { sender_id: senderId, message_id: dltTemplateId } : {}),
        }),
      });

      if (!res.ok) {
        const err = await res.text();
        console.error("[Notification:SMS:Fast2SMS] Failed:", err);
        return { sent: false, mode: "fast2sms", error: err.slice(0, 200) };
      }
      return { sent: true, mode: "fast2sms" };
    } catch (err: any) {
      console.error("[Notification:SMS:Fast2SMS] Request error:", err);
      return { sent: false, mode: "fast2sms", error: err?.message || "Fast2SMS network error" };
    }
  }

  // MSG91 Integration
  if (msg91Key) {
    try {
      const res = await fetch("https://control.msg91.com/api/v5/flow/", {
        method: "POST",
        headers: {
          authkey: msg91Key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          template_id: dltTemplateId || process.env.MSG91_DEFAULT_TEMPLATE_ID || "",
          short_url: "0",
          recipients: [{ mobiles: `91${cleanPhone}`, message }],
        }),
      });

      if (!res.ok) {
        const err = await res.text();
        console.error("[Notification:SMS:MSG91] Failed:", err);
        return { sent: false, mode: "msg91", error: err.slice(0, 200) };
      }
      return { sent: true, mode: "msg91" };
    } catch (err: any) {
      console.error("[Notification:SMS:MSG91] Request error:", err);
      return { sent: false, mode: "msg91", error: err?.message || "MSG91 network error" };
    }
  }

  // Graceful Stub Logging
  console.log(`[Notification:SMS:STUB] TO=+91${cleanPhone} MSG="${message}"`);
  return { sent: false, mode: "stub" };
}

// ─────────────────────────────────────────────────────────────────────────────
// WhatsApp Integration & Concierge Link Helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generates a direct WhatsApp click-to-chat URL with pre-filled message.
 */
export function generateWhatsAppConciergeLink(phone?: string, text?: string): string {
  const settings = getSiteSettings();
  const rawTarget = phone || settings.whatsapp || SITE_CONFIG.whatsapp;
  const cleanDigits = rawTarget.replace(/[^0-9]/g, "");
  const formattedPhone = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
  const defaultText = text || "Hello PrimeRides Concierge, I would like to inquire about a luxury car reservation.";
  return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(defaultText)}`;
}

/**
 * Generates a customer-facing pre-filled WhatsApp link for a specific reservation.
 */
export function generateBookingWhatsAppLink(ctx: BookingNotificationContext): string {
  const text =
    `Hello PrimeRides Team,\n\n` +
    `I have a question regarding my reservation:\n` +
    `• Booking Code: ${ctx.bookingCode}\n` +
    `• Vehicle: ${ctx.carName}\n` +
    `• Guest: ${ctx.customerName}\n\n` +
    `Could you please assist me?`;
  return generateWhatsAppConciergeLink(undefined, text);
}

export interface WhatsAppTemplateOptions {
  name?: string;
  language?: string;
  bodyParams?: string[];
  buttons?: { sub_type: string; text: string }[];
  headerUrl?: string;
  headerFilename?: string;
}

export interface VeblikaDispatchResult {
  sent: boolean;
  mode: "template" | "text" | "stub" | "error";
  statusCode?: number;
  errorType?: string;
  error?: string;
  providerMessageId?: string;
}

function sanitizeTemplateParam(val: unknown): string {
  const cleaned = String(val ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned || "-";
}

function resolveTemplateSetting(envKey: string, configuredName?: string): string {
  const fromEnv = process.env[envKey]?.trim();
  if (fromEnv) return fromEnv;
  return (configuredName || "").trim();
}

/**
 * Dispatches a WhatsApp message via Veblika API (automate.veblika.com) and returns structured outcome.
 */
export async function dispatchWhatsAppViaVeblika(
  phone: string,
  message: string,
  templateOptions?: WhatsAppTemplateOptions
): Promise<VeblikaDispatchResult> {
  const veblikaKey = process.env.VEBLIKA_WHATSAPP_API_KEY || "";
  const phoneNoId =
    process.env.VEBLIKA_PHONE_NUMBER_ID ||
    process.env.WHATSAPP_PHONE_NUMBER_ID ||
    "";
  const cleanPhone = normalizeIndianPhone(phone);

  if (!veblikaKey) {
    console.log(`[Notification:WhatsApp:STUB] TO=+91${cleanPhone} MSG="${message}"`);
    return { sent: false, mode: "stub", error: "VEBLIKA_WHATSAPP_API_KEY is not configured." };
  }

  if (!phoneNoId) {
    console.warn("[Notification:WhatsApp:Veblika] Missing VEBLIKA_PHONE_NUMBER_ID.");
    return { sent: false, mode: "error", error: "VEBLIKA_PHONE_NUMBER_ID is not configured." };
  }

  if (!cleanPhone || cleanPhone.length < 10) {
    return { sent: false, mode: "error", error: "Invalid recipient phone number." };
  }

  const templateName = templateOptions?.name?.trim();
  const templateLang =
    templateOptions?.language?.trim() ||
    process.env.VEBLIKA_TEMPLATE_LANGUAGE?.trim() ||
    "en";

  try {
    let payload: Record<string, any>;

    if (templateName) {
      const sanitizedParams = (templateOptions?.bodyParams || []).map(sanitizeTemplateParam);
      const sanitizedButtons = Array.isArray(templateOptions?.buttons)
        ? templateOptions.buttons
            .filter((b) => b && b.sub_type && b.text !== undefined)
            .map((b) => ({
              sub_type: String(b.sub_type).trim(),
              text: sanitizeTemplateParam(b.text),
            }))
        : [];
      payload = {
        to: `91${cleanPhone}`,
        phoneNoId,
        type: "template",
        name: templateName,
        language: templateLang,
        bodyParams: sanitizedParams,
        ...(sanitizedButtons.length > 0 ? { buttons: sanitizedButtons } : {}),
        ...(templateOptions?.headerUrl
          ? {
              headerType: "document",
              headerUrl: templateOptions.headerUrl,
              headerFilename: templateOptions.headerFilename || "Invoice.pdf",
            }
          : {}),
      };
    } else {
      payload = {
        to: `91${cleanPhone}`,
        phoneNoId,
        type: "text",
        text: message,
      };
    }

    const res = await fetch("https://automate.veblika.com/api/v2/whatsapp-business/messages", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${veblikaKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => null);

    if (!res.ok) {
      if (data?.type === "InsufficientWalletBalance") {
        console.warn(
          `[Notification:WhatsApp:Veblika] Insufficient wallet balance on Veblika (required: ${data.required}, available: ${data.current}). Please top up at https://automate.veblika.com.`
        );
      } else if (data?.type === "ConversationExpiredError") {
        console.warn(
          `[Notification:WhatsApp:Veblika] 24hr customer conversation window expired for +91${cleanPhone}. A template message is required to restart conversation.`
        );
      } else {
        console.error("[Notification:WhatsApp:Veblika] Error response:", data || res.statusText);
      }
      return {
        sent: false,
        mode: templateName ? "template" : "text",
        statusCode: res.status,
        errorType: data?.type || undefined,
        error: data?.message || data?.error || res.statusText || "Veblika API rejected request",
      };
    }

    console.log(`[Notification:WhatsApp:Veblika] Successfully dispatched to +91${cleanPhone} (${templateName ? `template:${templateName}` : "text"})`);
    return {
      sent: true,
      mode: templateName ? "template" : "text",
      statusCode: res.status,
      providerMessageId: data?.id || data?.messageId || data?.data?.id || undefined,
    };
  } catch (err: any) {
    console.error("[Notification:WhatsApp] Request error:", err);
    return {
      sent: false,
      mode: "error",
      error: err?.message || "Network error dispatching Veblika WhatsApp message",
    };
  }
}

/**
 * Sends a message via Veblika WhatsApp API (automate.veblika.com) / Meta Cloud API or logs to console stub.
 */
export async function sendWhatsAppNotification(
  phone: string,
  message: string,
  templateOptions?: WhatsAppTemplateOptions
): Promise<void> {
  await dispatchWhatsAppViaVeblika(phone, message, templateOptions);
}

// ─────────────────────────────────────────────────────────────────────────────
// High-Level Domain Workflows
// ─────────────────────────────────────────────────────────────────────────────

async function resolveCustomerDeliveryChannels(
  notifSettings: NotificationSettings,
  useCase: CustomerNotificationUseCaseKey,
  customerId?: number,
  explicitChannel?: CustomerNotificationChannel
): Promise<{ sendWhatsapp: boolean; sendSms: boolean; sendEmail: boolean }> {
  const routing = notifSettings.customerRouting;
  const rule = routing?.events?.[useCase] ?? {
    allowWhatsapp: true,
    allowSms: true,
    sendEmail: useCase !== "otp",
  };
  const allowChoice = routing?.allowCustomerChannelChoice !== false;
  const defaultPref: CustomerNotificationChannel = routing?.defaultChannel || "both";

  let customerPref: CustomerNotificationChannel = defaultPref;
  if (explicitChannel) {
    customerPref = explicitChannel;
  } else if (allowChoice && customerId) {
    customerPref = await getCustomerNotificationChannel(customerId, defaultPref);
  }

  const wantsWhatsapp = customerPref === "whatsapp" || customerPref === "both";
  const wantsSms = customerPref === "sms" || customerPref === "both";

  let sendWhatsapp = Boolean(rule.allowWhatsapp && wantsWhatsapp);
  let sendSms = Boolean(rule.allowSms && wantsSms);

  // If customer picked a disabled channel while another channel is admin-enabled, fail gracefully to enabled channel
  if (!sendWhatsapp && !sendSms) {
    if (rule.allowWhatsapp) sendWhatsapp = true;
    else if (rule.allowSms) sendSms = true;
  }

  return {
    sendWhatsapp,
    sendSms,
    sendEmail: Boolean(rule.sendEmail),
  };
}

async function dispatchAdminEventAlert(params: {
  notifSettings: NotificationSettings;
  settings: ReturnType<typeof getSiteSettings>;
  eventKey: AdminNotificationEventKey;
  subject: string;
  messageBody: string;
  templateContext?: {
    eventCode: string;
    customerSummary: string;
    headline: string;
    timeLabel: string;
    amountLabel: string;
  };
}): Promise<void> {
  const { notifSettings, settings, eventKey, subject, messageBody, templateContext } = params;
  const adminAlerts = notifSettings.adminAlerts;
  const rule = adminAlerts?.events?.[eventKey];

  const sendWhatsapp = rule ? rule.whatsapp : Boolean(adminAlerts?.newBookingSms);
  const sendSmsFlag = rule ? rule.sms : false;
  const sendEmailFlag = rule ? rule.email : Boolean(adminAlerts?.newBookingEmail ?? true);

  const whatsappTarget =
    adminAlerts?.alertWhatsappPhone?.trim() || adminAlerts?.alertPhone?.trim() || "";
  const smsTarget = adminAlerts?.alertPhone?.trim() || whatsappTarget;
  const emailTarget =
    adminAlerts?.alertEmail?.trim() || process.env.ADMIN_ALERT_EMAIL || settings.email;

  const tplLang =
    process.env.VEBLIKA_TEMPLATE_LANGUAGE?.trim() ||
    notifSettings.veblikaTemplates?.language ||
    "en";
  const adminAlertTpl = resolveTemplateSetting(
    "VEBLIKA_TEMPLATE_ADMIN_ALERT",
    notifSettings.veblikaTemplates?.adminAlertName
  );

  const jobs: Promise<unknown>[] = [];

  if (sendWhatsapp && whatsappTarget) {
    jobs.push(
      dispatchWhatsAppViaVeblika(
        whatsappTarget,
        messageBody,
        adminAlertTpl && templateContext
          ? {
              name: adminAlertTpl,
              language: tplLang,
              bodyParams: [
                templateContext.eventCode,
                templateContext.customerSummary,
                templateContext.headline,
                templateContext.timeLabel,
                templateContext.amountLabel,
              ],
            }
          : undefined
      )
    );
  }

  if (sendSmsFlag && smsTarget) {
    jobs.push(sendSMS(smsTarget, messageBody));
  }

  if (sendEmailFlag && emailTarget) {
    jobs.push(
      sendEmail({
        to: emailTarget,
        subject,
        body: messageBody,
      })
    );
  }

  if (jobs.length > 0) {
    await Promise.allSettled(jobs);
  }
}

/**
 * Fired when a booking is created (pending payment) or confirmed/paid.
 */
export async function notifyBookingConfirmed(ctx: BookingNotificationContext): Promise<void> {
  const settings = getSiteSettings();
  const notifSettings = await getNotificationSettingsAsync().catch(() => getNotificationSettings());
  const siteUrl = getPublicSiteUrl();

  const startFormatted = formatIstDateTime(ctx.startDate);
  const endFormatted = formatIstDateTime(ctx.endDate);
  const isPendingPayment =
    ctx.bookingStatus === "pending" && ctx.paymentStatus !== "captured" && ctx.totalAmount > 0;
  const amountText = `Rs.${ctx.totalAmount.toLocaleString("en-IN")}`;

  const useCase: CustomerNotificationUseCaseKey = isPendingPayment
    ? "bookingPending"
    : "paymentDone";
  const channels = await resolveCustomerDeliveryChannels(
    notifSettings,
    useCase,
    ctx.customerId
  );

  const smsBody = isPendingPayment
    ? `Hi ${ctx.customerName}, your PrimeRides reservation ${ctx.bookingCode} for ${ctx.carName} is created and awaiting payment (${amountText}). Complete payment in your portal: ${siteUrl}/account/bookings`
    : `Hi ${ctx.customerName}, your PrimeRides booking for ${ctx.carName} is confirmed! Code: ${ctx.bookingCode}. Pickup: ${startFormatted}. Complete your KYC at ${siteUrl}/account/documents prior to handover. Concierge: ${settings.whatsapp || SITE_CONFIG.whatsapp}`;

  const tplLang =
    process.env.VEBLIKA_TEMPLATE_LANGUAGE?.trim() ||
    notifSettings.veblikaTemplates?.language ||
    "en";
  const bookingConfirmedTpl = resolveTemplateSetting(
    "VEBLIKA_TEMPLATE_BOOKING_CONFIRMED",
    notifSettings.veblikaTemplates?.bookingConfirmedName
  );

  const promises: Promise<unknown>[] = [];

  if (channels.sendSms && ctx.customerPhone) {
    promises.push(sendSMS(ctx.customerPhone, smsBody));
  }

  if (channels.sendWhatsapp && ctx.customerPhone) {
    promises.push(
      sendWhatsAppNotification(
        ctx.customerPhone,
        smsBody,
        !isPendingPayment && bookingConfirmedTpl
          ? {
              name: bookingConfirmedTpl,
              language: tplLang,
              bodyParams: [
                ctx.customerName,
                ctx.bookingCode,
                ctx.carName,
                startFormatted,
                endFormatted,
                amountText,
              ],
            }
          : undefined
      )
    );
  }

  // Operations Alert (WhatsApp 7015312155 / SMS / Email based on Admin routing settings)
  const adminEventKey: AdminNotificationEventKey = isPendingPayment
    ? "newBookingPending"
    : "paymentDone";
  const adminAlertTpl = resolveTemplateSetting(
    "VEBLIKA_TEMPLATE_ADMIN_ALERT",
    notifSettings.veblikaTemplates?.adminAlertName
  );
  const legacyNewBookingEnabled = Boolean(notifSettings.adminAlerts?.newBookingSms);
  const matrixRule = notifSettings.adminAlerts?.events?.[adminEventKey];
  const shouldSendAdminAlert = Boolean(
    matrixRule
      ? matrixRule.whatsapp || matrixRule.sms || matrixRule.email
      : legacyNewBookingEnabled || notifSettings.adminAlerts?.newBookingEmail
  );

  if (shouldSendAdminAlert) {
    const opsSummary = isPendingPayment
      ? `NEW BOOKING (PAYMENT PENDING)\nCode: ${ctx.bookingCode}\nCustomer: ${ctx.customerName} (${ctx.customerPhone})\nCar: ${ctx.carName}\nPickup: ${startFormatted}\nAmount Due: ${amountText}`
      : `BOOKING CONFIRMED / PAYMENT DONE\nCode: ${ctx.bookingCode}\nCustomer: ${ctx.customerName} (${ctx.customerPhone})\nCar: ${ctx.carName}\nPickup: ${startFormatted}\nTotal Paid: ${amountText}`;

    // Preserve direct adminAlertTpl dispatch when configured even if only newBookingSms was toggled
    if (!matrixRule && legacyNewBookingEnabled && adminAlertTpl && (notifSettings.adminAlerts?.alertWhatsappPhone || notifSettings.adminAlerts?.alertPhone)) {
      const targetPhone = notifSettings.adminAlerts.alertWhatsappPhone || notifSettings.adminAlerts.alertPhone;
      promises.push(
        sendWhatsAppNotification(targetPhone, opsSummary, {
          name: adminAlertTpl,
          language: tplLang,
          bodyParams: [ctx.bookingCode, ctx.customerName, ctx.carName, startFormatted, amountText],
        })
      );
    } else {
      promises.push(
        dispatchAdminEventAlert({
          notifSettings,
          settings,
          eventKey: adminEventKey,
          subject: isPendingPayment
            ? `[Operations] New Booking (Payment Pending) — ${ctx.bookingCode}`
            : `[Operations] Booking Confirmed & Paid — ${ctx.bookingCode}`,
          messageBody: opsSummary,
          templateContext: {
            eventCode: ctx.bookingCode,
            customerSummary: `${ctx.customerName} (${ctx.customerPhone})`,
            headline: isPendingPayment ? `${ctx.carName} [PAYMENT PENDING]` : ctx.carName,
            timeLabel: startFormatted,
            amountLabel: amountText,
          },
        })
      );
    }
  }

  if (channels.sendEmail && ctx.customerEmail) {
    const htmlBody = renderBrandEmailTemplate({
      title: isPendingPayment ? "Reservation Created — Payment Pending" : "Reservation Confirmed",
      badgeText: isPendingPayment ? "Awaiting Payment" : "Booking Confirmed",
      badgeVariant: isPendingPayment ? "gold" : "green",
      recipientName: ctx.customerName,
      introText: isPendingPayment
        ? "Your vehicle slot has been reserved cleanly while we await payment confirmation:"
        : "Your luxury driving experience has been reserved and confirmed. Here are your booking details:",
      items: [
        { label: "Booking Code", value: ctx.bookingCode, isHighlight: true },
        { label: "Vehicle", value: ctx.carName },
        { label: "Pickup Schedule", value: startFormatted },
        { label: "Return Schedule", value: endFormatted },
        { label: "Pickup Hub", value: ctx.pickupLocation || "Doorstep Delivery" },
        {
          label: isPendingPayment ? "Amount Payable" : "Total Paid",
          value: `₹${ctx.totalAmount.toLocaleString("en-IN")}`,
          isHighlight: true,
        },
      ],
      warningText:
        "⚠️ Mandatory KYC: Please upload your valid Driving Licence and Aadhaar/Passport before arriving for vehicle handover.",
      ctaText: isPendingPayment ? "Complete Payment Now" : "Upload KYC Documents",
      ctaUrl: isPendingPayment ? `${siteUrl}/account/bookings` : `${siteUrl}/account/documents`,
      footerNote: `Need assistance? WhatsApp our concierge at ${settings.whatsapp || SITE_CONFIG.whatsapp}.`,
    });

    promises.push(
      sendEmail({
        to: ctx.customerEmail,
        subject: isPendingPayment
          ? `Reservation Pending Payment — ${ctx.carName} (${ctx.bookingCode}) — PrimeRides`
          : `Reservation Confirmed — ${ctx.carName} (${ctx.bookingCode}) — PrimeRides`,
        body: smsBody,
        htmlBody,
      })
    );
  }

  promises.push(
    sendCustomerPush({
      customerId: ctx.customerId,
      category: "booking",
      title: isPendingPayment
        ? `Reservation Created (${ctx.bookingCode})`
        : `Booking Confirmed! (${ctx.bookingCode})`,
      body: isPendingPayment
        ? `${ctx.carName} reserved for ${startFormatted}. Pay advance to confirm.`
        : `${ctx.carName} confirmed for ${startFormatted} at ${ctx.pickupLocation || "PrimeRides Hub"}.`,
      route: "/(tabs)/bookings",
    })
  );

  await Promise.allSettled(promises);
}

/**
 * Fired when an admin approves or rejects a KYC document.
 */
export async function notifyKycStatusChange(ctx: KycNotificationContext): Promise<void> {
  const settings = getSiteSettings();
  const notifSettings = await getNotificationSettingsAsync().catch(() => getNotificationSettings());
  const siteUrl = getPublicSiteUrl();
  const isApproved = ctx.status === "verified";
  const channels = await resolveCustomerDeliveryChannels(
    notifSettings,
    "kycDecision",
    ctx.customerId
  );

  const smsBody = isApproved
    ? `Hi ${ctx.customerName}, great news! Your ${ctx.documentType} has been verified by PrimeRides. You are cleared for vehicle handover.`
    : `Hi ${ctx.customerName}, your ${ctx.documentType} could not be verified. ${ctx.rejectionReason ? `Reason: ${ctx.rejectionReason}. ` : ""}Please re-upload at ${siteUrl}/account/documents`;

  const tplLang =
    process.env.VEBLIKA_TEMPLATE_LANGUAGE?.trim() ||
    notifSettings.veblikaTemplates?.language ||
    "en";
  const kycTpl = isApproved
    ? resolveTemplateSetting("VEBLIKA_TEMPLATE_KYC_APPROVED", notifSettings.veblikaTemplates?.kycApprovedName)
    : resolveTemplateSetting("VEBLIKA_TEMPLATE_KYC_REJECTED", notifSettings.veblikaTemplates?.kycRejectedName);

  const promises: Promise<unknown>[] = [];

  if (channels.sendSms && ctx.customerPhone) {
    promises.push(sendSMS(ctx.customerPhone, smsBody));
  }

  if (channels.sendWhatsapp && ctx.customerPhone) {
    promises.push(
      sendWhatsAppNotification(
        ctx.customerPhone,
        smsBody,
        kycTpl
          ? {
              name: kycTpl,
              language: tplLang,
              bodyParams: isApproved
                ? [ctx.customerName]
                : [ctx.customerName, ctx.rejectionReason || "Please upload clearer documents in your account portal."],
            }
          : undefined
      )
    );
  }

  if (channels.sendEmail && ctx.customerEmail) {
    const htmlBody = renderBrandEmailTemplate({
      title: isApproved ? "KYC Documents Approved" : "KYC Action Required",
      badgeText: isApproved ? "Verification Complete" : "Action Required",
      badgeVariant: isApproved ? "green" : "red",
      recipientName: ctx.customerName,
      introText: isApproved
        ? `We are pleased to inform you that your ${ctx.documentType} has been reviewed and verified by our compliance team. You are now cleared for fast-track vehicle handover!`
        : `Our compliance team reviewed your uploaded ${ctx.documentType} and was unable to verify it.`,
      warningText: !isApproved && ctx.rejectionReason ? `Reason: ${ctx.rejectionReason}` : undefined,
      ctaText: isApproved ? "View My Bookings" : "Re-Upload Documents",
      ctaUrl: isApproved ? `${siteUrl}/account/bookings` : `${siteUrl}/account/documents`,
      footerNote: `If you have questions regarding document standards, please message us on WhatsApp: ${settings.whatsapp || SITE_CONFIG.whatsapp}.`,
    });

    promises.push(
      sendEmail({
        to: ctx.customerEmail,
        subject: isApproved
          ? "KYC Verification Approved — PrimeRides"
          : "Action Required: KYC Verification Update — PrimeRides",
        body: smsBody,
        htmlBody,
      })
    );
  }

  if (notifSettings.adminAlerts?.events?.kycDecision) {
    promises.push(
      dispatchAdminEventAlert({
        notifSettings,
        settings,
        eventKey: "kycDecision",
        subject: `[Operations] KYC ${isApproved ? "Approved" : "Rejected"} — ${ctx.customerName}`,
        messageBody: `KYC ${isApproved ? "VERIFIED" : "REJECTED"}: ${ctx.customerName} (${ctx.customerPhone}) — ${ctx.documentType}${ctx.rejectionReason ? ` | Reason: ${ctx.rejectionReason}` : ""}`,
        templateContext: {
          eventCode: isApproved ? "KYC-APPROVED" : "KYC-REJECTED",
          customerSummary: `${ctx.customerName} (${ctx.customerPhone})`,
          headline: ctx.documentType,
          timeLabel: formatIstDateTime(new Date()),
          amountLabel: isApproved ? "Verified" : "Rejected",
        },
      })
    );
  }

  promises.push(
    sendCustomerPush({
      customerId: ctx.customerId,
      category: "kyc",
      title: isApproved ? "KYC Verified" : "KYC Re-upload Needed",
      body: isApproved
        ? `Your ${ctx.documentType} is verified. You are cleared for handover!`
        : `Please re-upload your ${ctx.documentType}.${ctx.rejectionReason ? ` Reason: ${ctx.rejectionReason}` : ""}`,
      route: "/account/documents",
    })
  );

  await Promise.allSettled(promises);
}

/**
 * Fired when a customer self-cancels a booking or an admin cancels it.
 */
export async function notifyBookingCancelled(
  ctx: Pick<
    BookingNotificationContext,
    "customerId" | "customerName" | "customerEmail" | "customerPhone" | "bookingCode" | "carName"
  >
): Promise<void> {
  const settings = getSiteSettings();
  const notifSettings = await getNotificationSettingsAsync().catch(() => getNotificationSettings());
  const siteUrl = getPublicSiteUrl();
  const channels = await resolveCustomerDeliveryChannels(
    notifSettings,
    "bookingStatusChange",
    ctx.customerId
  );

  const body =
    `Hi ${ctx.customerName}, your PrimeRides booking ${ctx.bookingCode} for ${ctx.carName} has been cancelled as requested. ` +
    `Refunds are processed within 5–7 business days per policy. Explore vehicles: ${siteUrl}/cars`;

  const tplLang =
    process.env.VEBLIKA_TEMPLATE_LANGUAGE?.trim() ||
    notifSettings.veblikaTemplates?.language ||
    "en";
  const cancelTpl = resolveTemplateSetting(
    "VEBLIKA_TEMPLATE_BOOKING_CANCELLED",
    notifSettings.veblikaTemplates?.bookingCancelledName
  );

  const promises: Promise<unknown>[] = [];

  if (channels.sendSms && ctx.customerPhone) {
    promises.push(sendSMS(ctx.customerPhone, body));
  }

  if (channels.sendWhatsapp && ctx.customerPhone) {
    promises.push(
      sendWhatsAppNotification(
        ctx.customerPhone,
        body,
        cancelTpl
          ? {
              name: cancelTpl,
              language: tplLang,
              bodyParams: [
                ctx.customerName,
                ctx.bookingCode,
                "Eligible refunds are processed within 5-7 business days per policy.",
              ],
            }
          : undefined
      )
    );
  }

  if (channels.sendEmail && ctx.customerEmail) {
    const htmlBody = renderBrandEmailTemplate({
      title: "Booking Cancellation Confirmed",
      badgeText: "Booking Cancelled",
      badgeVariant: "red",
      recipientName: ctx.customerName,
      introText: `Your reservation <strong>${escapeEmailHtml(ctx.bookingCode)}</strong> for <strong>${escapeEmailHtml(ctx.carName)}</strong> has been cancelled as per your request.`,
      items: [
        { label: "Booking Code", value: ctx.bookingCode },
        { label: "Vehicle", value: ctx.carName },
        { label: "Refund Timeline", value: "5–7 Business Days", isHighlight: true },
      ],
      ctaText: "Browse Luxury Fleet",
      ctaUrl: `${siteUrl}/cars`,
      footerNote: "Any eligible refund will be credited to the original payment source according to our terms.",
    });

    promises.push(
      sendEmail({
        to: ctx.customerEmail,
        subject: `Cancellation Confirmed — ${ctx.bookingCode} — PrimeRides`,
        body,
        htmlBody,
      })
    );
  }

  promises.push(
    sendCustomerPush({
      customerId: ctx.customerId,
      category: "booking",
      title: "Booking Cancelled",
      body: `Reservation ${ctx.bookingCode} for ${ctx.carName} has been cancelled.`,
      route: "/(tabs)/bookings",
    })
  );

  if (notifSettings.adminAlerts?.events?.bookingStatusChange) {
    promises.push(
      dispatchAdminEventAlert({
        notifSettings,
        settings,
        eventKey: "bookingStatusChange",
        subject: `[Operations] Booking Cancelled — ${ctx.bookingCode}`,
        messageBody: `BOOKING CANCELLED\nCode: ${ctx.bookingCode}\nCustomer: ${ctx.customerName} (${ctx.customerPhone})\nVehicle: ${ctx.carName}`,
        templateContext: {
          eventCode: ctx.bookingCode,
          customerSummary: `${ctx.customerName} (${ctx.customerPhone})`,
          headline: `${ctx.carName} [CANCELLED]`,
          timeLabel: formatIstDateTime(new Date()),
          amountLabel: "Cancelled",
        },
      })
    );
  }

  await Promise.allSettled(promises);
}

/**
 * Fired when a password reset is requested.
 */
export async function notifyPasswordReset(ctx: PasswordResetNotificationContext): Promise<void> {
  const notifSettings = await getNotificationSettingsAsync().catch(() => getNotificationSettings());
  const expiresIn = ctx.expiresInMinutes || 60;
  const channels = await resolveCustomerDeliveryChannels(
    notifSettings,
    "passwordReset",
    ctx.customerId,
    ctx.preferredChannel
  );

  const body =
    `Hi ${ctx.customerName}, you requested to reset your PrimeRides password. ` +
    `Use this link to set a new password: ${ctx.resetUrl} (Valid for ${expiresIn} minutes). ` +
    `If you did not request this, please ignore this message.`;

  const tplLang =
    process.env.VEBLIKA_TEMPLATE_LANGUAGE?.trim() ||
    notifSettings.veblikaTemplates?.language ||
    "en";
  const resetTpl = resolveTemplateSetting(
    "VEBLIKA_TEMPLATE_PASSWORD_RESET",
    notifSettings.veblikaTemplates?.passwordResetName
  );

  const promises: Promise<unknown>[] = [];

  if (ctx.customerPhone) {
    if (channels.sendSms) {
      promises.push(sendSMS(ctx.customerPhone, body));
    }
    if (channels.sendWhatsapp && resetTpl) {
      promises.push(
        sendWhatsAppNotification(ctx.customerPhone, body, {
          name: resetTpl,
          language: tplLang,
          bodyParams: [ctx.resetUrl],
        })
      );
    }
  }

  if (channels.sendEmail && ctx.customerEmail) {
    const htmlBody = renderBrandEmailTemplate({
      title: "Reset Your Password",
      badgeText: "Security Notice",
      badgeVariant: "gold",
      recipientName: ctx.customerName,
      introText: `We received a request to reset the password for your PrimeRides account. Click the button below to choose a new password. This link is valid for ${expiresIn} minutes.`,
      warningText: "If you did not request this change, you can safely disregard this email. Your password will remain unchanged.",
      ctaText: "Reset My Password",
      ctaUrl: ctx.resetUrl,
      footerNote: "For your security, never forward or share this password reset link with anyone.",
    });

    promises.push(
      sendEmail({
        to: ctx.customerEmail,
        subject: "Reset your PrimeRides password",
        body,
        htmlBody,
      })
    );
  }

  await Promise.allSettled(promises);
}

/**
 * Dispatches a 6-digit OTP via WhatsApp (Veblika) and/or SMS depending on customer selection & Admin OTP policy.
 */
export async function sendCustomerOtpNotification(
  ctx: CustomerOtpNotificationContext
): Promise<{
  channelUsed: "whatsapp" | "sms" | "both";
  whatsappResult?: VeblikaDispatchResult;
  smsResult?: SmsDispatchResult;
  smsDispatched: boolean;
}> {
  const notifSettings = await getNotificationSettingsAsync().catch(() => getNotificationSettings());
  const channels = await resolveCustomerDeliveryChannels(
    notifSettings,
    "otp",
    ctx.customerId,
    ctx.channel
  );

  const purposeText =
    ctx.purpose === "reset_password"
      ? "password reset"
      : ctx.purpose === "register"
        ? "account registration"
        : "sign in";
  const greeting = ctx.customerName ? `Hi ${ctx.customerName}, ` : "";
  const message = `${greeting}Your PrimeRides OTP for ${purposeText} is ${ctx.otp}. Valid for 10 minutes. Never share this code with anyone.`;

  const tplLang =
    process.env.VEBLIKA_TEMPLATE_LANGUAGE?.trim() ||
    notifSettings.veblikaTemplates?.language ||
    "en";
  const otpTpl = resolveTemplateSetting(
    "VEBLIKA_TEMPLATE_OTP",
    notifSettings.veblikaTemplates?.otpName
  );

  let whatsappResult: VeblikaDispatchResult | undefined;
  let smsResult: SmsDispatchResult | undefined;
  let smsDispatched = false;

  const jobs: Promise<unknown>[] = [];

  if (channels.sendWhatsapp) {
    jobs.push(
      dispatchWhatsAppViaVeblika(
        ctx.phone,
        message,
        otpTpl
          ? {
              name: otpTpl,
              language: tplLang,
              bodyParams: [ctx.otp],
              buttons: [{ sub_type: "url", text: ctx.otp }],
            }
          : undefined
      ).then((res) => {
        whatsappResult = res;
      })
    );
  }

  if (channels.sendSms) {
    jobs.push(
      sendSMS(ctx.phone, message).then((res) => {
        smsResult = res;
        smsDispatched = res.sent || res.mode === "stub";
      })
    );
  }

  await Promise.allSettled(jobs);

  const channelUsed: "whatsapp" | "sms" | "both" =
    channels.sendWhatsapp && channels.sendSms
      ? "both"
      : channels.sendWhatsapp
        ? "whatsapp"
        : "sms";

  return { channelUsed, whatsappResult, smsResult, smsDispatched };
}

/**
 * Fired when a payment is pending verification (UPI UTR / Handover Cash/POS scheduled / Checkout pending).
 */
export async function notifyPaymentPending(ctx: PaymentEventNotificationContext): Promise<void> {
  const settings = getSiteSettings();
  const notifSettings = await getNotificationSettingsAsync().catch(() => getNotificationSettings());
  const amountText = `Rs.${ctx.amount.toLocaleString("en-IN")}`;
  const channels = await resolveCustomerDeliveryChannels(
    notifSettings,
    "paymentPending",
    ctx.customerId
  );

  const methodLabel = ctx.method || "Manual / Pending Settlement";
  const customerMsg =
    `Hi ${ctx.customerName}, we recorded your pending payment update for booking ${ctx.bookingCode} ` +
    `(${ctx.carName}, ${amountText} via ${methodLabel}${ctx.transactionRef ? `, Ref: ${ctx.transactionRef}` : ""}). ` +
    `Our Finance desk is verifying this and will confirm shortly.`;

  const promises: Promise<unknown>[] = [];
  if (channels.sendSms && ctx.customerPhone) promises.push(sendSMS(ctx.customerPhone, customerMsg));
  if (channels.sendWhatsapp && ctx.customerPhone) promises.push(sendWhatsAppNotification(ctx.customerPhone, customerMsg));
  if (channels.sendEmail && ctx.customerEmail) {
    promises.push(
      sendEmail({
        to: ctx.customerEmail,
        subject: `Payment Pending Verification — ${ctx.bookingCode} — PrimeRides`,
        body: customerMsg,
      })
    );
  }

  const adminMsg =
    `PAYMENT PENDING UPDATE\nBooking: ${ctx.bookingCode}\nCustomer: ${ctx.customerName} (${ctx.customerPhone})\n` +
    `Car: ${ctx.carName}\nAmount: ${amountText}\nMethod: ${methodLabel}${ctx.transactionRef ? `\nRef/UTR: ${ctx.transactionRef}` : ""}`;

  promises.push(
    dispatchAdminEventAlert({
      notifSettings,
      settings,
      eventKey: "paymentPending",
      subject: `[Operations] Payment Pending Verification — ${ctx.bookingCode}`,
      messageBody: adminMsg,
      templateContext: {
        eventCode: ctx.bookingCode,
        customerSummary: `${ctx.customerName} (${ctx.customerPhone})`,
        headline: `Payment Pending (${methodLabel})`,
        timeLabel: formatIstDateTime(new Date()),
        amountLabel: amountText,
      },
    })
  );

  promises.push(
    sendCustomerPush({
      customerId: ctx.customerId,
      category: "payment",
      title: `Payment Under Verification (${ctx.bookingCode})`,
      body: `${amountText} payment recorded via ${methodLabel}. Finance verification is underway.`,
      route: "/account/payments",
    })
  );

  await Promise.allSettled(promises);
}

/**
 * Fired when a Razorpay payment fails or an admin rejects a submitted UTR.
 */
export async function notifyPaymentFailed(ctx: PaymentEventNotificationContext): Promise<void> {
  const settings = getSiteSettings();
  const notifSettings = await getNotificationSettingsAsync().catch(() => getNotificationSettings());
  const amountText = `Rs.${ctx.amount.toLocaleString("en-IN")}`;
  const channels = await resolveCustomerDeliveryChannels(
    notifSettings,
    "paymentFailed",
    ctx.customerId
  );
  const reasonText = ctx.reason || "Payment could not be completed.";
  const siteUrl = getPublicSiteUrl();
  const customerMsg =
    `Hi ${ctx.customerName}, your payment of ${amountText} for booking ${ctx.bookingCode} (${ctx.carName}) did not succeed. ` +
    `Reason: ${reasonText}. Please retry payment at ${siteUrl}/account/bookings`;

  const promises: Promise<unknown>[] = [];
  if (channels.sendSms && ctx.customerPhone) promises.push(sendSMS(ctx.customerPhone, customerMsg));
  if (channels.sendWhatsapp && ctx.customerPhone) promises.push(sendWhatsAppNotification(ctx.customerPhone, customerMsg));
  if (channels.sendEmail && ctx.customerEmail) {
    promises.push(
      sendEmail({
        to: ctx.customerEmail,
        subject: `Payment Unsuccessful — ${ctx.bookingCode} — PrimeRides`,
        body: customerMsg,
      })
    );
  }

  const adminMsg =
    `PAYMENT FAILED / REJECTED\nBooking: ${ctx.bookingCode}\nCustomer: ${ctx.customerName} (${ctx.customerPhone})\n` +
    `Car: ${ctx.carName}\nAmount: ${amountText}\nReason: ${reasonText}`;

  promises.push(
    dispatchAdminEventAlert({
      notifSettings,
      settings,
      eventKey: "paymentFailed",
      subject: `[Operations] Payment Failed — ${ctx.bookingCode}`,
      messageBody: adminMsg,
      templateContext: {
        eventCode: ctx.bookingCode,
        customerSummary: `${ctx.customerName} (${ctx.customerPhone})`,
        headline: `Payment Failed (${reasonText.slice(0, 40)})`,
        timeLabel: formatIstDateTime(new Date()),
        amountLabel: amountText,
      },
    })
  );

  promises.push(
    sendCustomerPush({
      customerId: ctx.customerId,
      category: "payment",
      title: `Payment Unsuccessful — ${ctx.bookingCode}`,
      body: `${amountText} for ${ctx.carName} failed (${reasonText}). Tap to retry.`,
      route: "/account/payments",
    })
  );

  await Promise.allSettled(promises);
}

/**
 * Fired when an admin updates a booking's operational lifecycle status (confirmed/active/completed).
 */
export async function notifyBookingStatusUpdate(
  ctx: BookingStatusUpdateNotificationContext
): Promise<void> {
  const settings = getSiteSettings();
  const notifSettings = await getNotificationSettingsAsync().catch(() => getNotificationSettings());
  const channels = await resolveCustomerDeliveryChannels(
    notifSettings,
    "bookingStatusChange",
    ctx.customerId
  );

  const label = ctx.toStatus.toUpperCase();
  const customerMsg =
    `Hi ${ctx.customerName}, your PrimeRides booking ${ctx.bookingCode} (${ctx.carName}) status is now ${label}.` +
    (ctx.reason ? ` Note: ${ctx.reason}` : "");

  const promises: Promise<unknown>[] = [];
  if (channels.sendSms && ctx.customerPhone) promises.push(sendSMS(ctx.customerPhone, customerMsg));
  if (channels.sendWhatsapp && ctx.customerPhone) promises.push(sendWhatsAppNotification(ctx.customerPhone, customerMsg));
  if (channels.sendEmail && ctx.customerEmail) {
    promises.push(
      sendEmail({
        to: ctx.customerEmail,
        subject: `Trip Status Update (${label}) — ${ctx.bookingCode}`,
        body: customerMsg,
      })
    );
  }

  const adminMsg =
    `BOOKING STATUS UPDATED -> ${label}\nCode: ${ctx.bookingCode}\nCustomer: ${ctx.customerName} (${ctx.customerPhone})\nVehicle: ${ctx.carName}${ctx.reason ? `\nNote: ${ctx.reason}` : ""}`;

  promises.push(
    dispatchAdminEventAlert({
      notifSettings,
      settings,
      eventKey: "bookingStatusChange",
      subject: `[Operations] Booking ${label} — ${ctx.bookingCode}`,
      messageBody: adminMsg,
      templateContext: {
        eventCode: ctx.bookingCode,
        customerSummary: `${ctx.customerName} (${ctx.customerPhone})`,
        headline: `${ctx.carName} -> ${label}`,
        timeLabel: formatIstDateTime(new Date()),
        amountLabel: label,
      },
    })
  );

  promises.push(
    sendCustomerPush({
      customerId: ctx.customerId,
      category: "status",
      title: `Booking ${label} — ${ctx.bookingCode}`,
      body: `Your ${ctx.carName} reservation is now ${label}.${ctx.reason ? ` (${ctx.reason})` : ""}`,
      route: "/(tabs)/bookings",
    })
  );

  await Promise.allSettled(promises);
}

/**
 * Fired when a refund is initiated, processed, or failed.
 */
export async function notifyRefundUpdate(ctx: RefundNotificationContext): Promise<void> {
  const settings = getSiteSettings();
  const notifSettings = await getNotificationSettingsAsync().catch(() => getNotificationSettings());
  const channels = await resolveCustomerDeliveryChannels(
    notifSettings,
    "refundUpdate",
    ctx.customerId
  );
  const amountText = `Rs.${ctx.amount.toLocaleString("en-IN")}`;
  const statusLabel = ctx.status.toUpperCase();

  const customerMsg =
    `Hi ${ctx.customerName}, your refund of ${amountText} for booking ${ctx.bookingCode} is ${statusLabel}` +
    `${ctx.refundRef ? ` (Ref: ${ctx.refundRef})` : ""}.`;

  const promises: Promise<unknown>[] = [];
  if (channels.sendSms && ctx.customerPhone) promises.push(sendSMS(ctx.customerPhone, customerMsg));
  if (channels.sendWhatsapp && ctx.customerPhone) promises.push(sendWhatsAppNotification(ctx.customerPhone, customerMsg));
  if (channels.sendEmail && ctx.customerEmail) {
    promises.push(
      sendEmail({
        to: ctx.customerEmail,
        subject: `Refund ${statusLabel} — ${ctx.bookingCode} — PrimeRides`,
        body: customerMsg,
      })
    );
  }

  const adminMsg =
    `REFUND ${statusLabel}\nBooking: ${ctx.bookingCode}\nCustomer: ${ctx.customerName} (${ctx.customerPhone})\nAmount: ${amountText}${ctx.refundRef ? `\nRef: ${ctx.refundRef}` : ""}`;

  promises.push(
    dispatchAdminEventAlert({
      notifSettings,
      settings,
      eventKey: "refundUpdate",
      subject: `[Operations] Refund ${statusLabel} — ${ctx.bookingCode}`,
      messageBody: adminMsg,
      templateContext: {
        eventCode: ctx.bookingCode,
        customerSummary: `${ctx.customerName} (${ctx.customerPhone})`,
        headline: `Refund ${statusLabel}`,
        timeLabel: formatIstDateTime(new Date()),
        amountLabel: amountText,
      },
    })
  );

  promises.push(
    sendCustomerPush({
      customerId: ctx.customerId,
      category: "refund",
      title: `Refund ${statusLabel} — ${ctx.bookingCode}`,
      body: `Refund of ${amountText} is ${statusLabel}.${ctx.refundRef ? ` Ref: ${ctx.refundRef}` : ""}`,
      route: "/account/payments",
    })
  );

  await Promise.allSettled(promises);
}

/**
 * Fired when a customer uploads a new KYC document for verification.
 */
export async function notifyKycSubmitted(ctx: KycSubmittedNotificationContext): Promise<void> {
  const settings = getSiteSettings();
  const notifSettings = await getNotificationSettingsAsync().catch(() => getNotificationSettings());
  const msg =
    `NEW KYC UPLOADED FOR REVIEW\nCustomer: ${ctx.customerName} (${ctx.customerPhone})\nDocument Type: ${ctx.documentType}`;

  await dispatchAdminEventAlert({
    notifSettings,
    settings,
    eventKey: "kycSubmitted",
    subject: `[Operations] New KYC Document Uploaded — ${ctx.customerName}`,
    messageBody: msg,
    templateContext: {
      eventCode: `KYC-${ctx.customerId || "NEW"}`,
      customerSummary: `${ctx.customerName} (${ctx.customerPhone})`,
      headline: `KYC Upload: ${ctx.documentType}`,
      timeLabel: formatIstDateTime(new Date()),
      amountLabel: "Pending Review",
    },
  });
}

/**
 * Fired when a website visitor submits a concierge / contact inquiry lead.
 */
export async function notifyNewLead(ctx: NewLeadNotificationContext): Promise<void> {
  const settings = getSiteSettings();
  const notifSettings = await getNotificationSettingsAsync().catch(() => getNotificationSettings());
  const msg =
    `NEW WEBSITE LEAD / INQUIRY\nName: ${ctx.name}\nPhone: ${ctx.phone}` +
    `${ctx.pickupCity ? `\nHub: ${ctx.pickupCity}` : ""}` +
    `${ctx.carType ? `\nVehicle: ${ctx.carType}` : ""}` +
    `${ctx.message ? `\nNote: ${ctx.message}` : ""}`;

  await dispatchAdminEventAlert({
    notifSettings,
    settings,
    eventKey: "newLead",
    subject: `[Operations] New Concierge Lead — ${ctx.name}`,
    messageBody: msg,
    templateContext: {
      eventCode: "NEW-LEAD",
      customerSummary: `${ctx.name} (${ctx.phone})`,
      headline: ctx.carType || "General Rental Inquiry",
      timeLabel: formatIstDateTime(new Date()),
      amountLabel: ctx.pickupCity || "Web Lead",
    },
  });
}

/**
 * Sends a one-time payment reminder to a customer whose booking is still pending
 * after closing checkout or leaving the site without completing payment.
 */
export async function notifyPaymentPendingReminder(
  ctx: PaymentPendingReminderContext
): Promise<void> {
  const notifSettings = await getNotificationSettingsAsync().catch(() => getNotificationSettings());
  const siteUrl = getPublicSiteUrl();
  const amountText = `Rs.${Math.max(0, Math.round(ctx.amountDue)).toLocaleString("en-IN")}`;
  const channels = await resolveCustomerDeliveryChannels(
    notifSettings,
    "bookingPending",
    ctx.customerId
  );

  const expiryHint =
    ctx.expiresInMinutes && ctx.expiresInMinutes > 0
      ? ` within ${ctx.expiresInMinutes} minutes`
      : " soon";

  const customerMsg =
    `Hi ${ctx.customerName}, your PrimeRides booking ${ctx.bookingCode} (${ctx.carName}) ` +
    `is awaiting payment of ${amountText}. Please pay your amount${expiryHint} to confirm your booking before the hold expires: ${siteUrl}/account/payments`;

  const tplLang =
    process.env.VEBLIKA_TEMPLATE_LANGUAGE?.trim() ||
    notifSettings.veblikaTemplates?.language ||
    "en";
  const reminderTpl = resolveTemplateSetting(
    "VEBLIKA_TEMPLATE_PAYMENT_REMINDER",
    notifSettings.veblikaTemplates?.paymentReminderName
  );

  const promises: Promise<unknown>[] = [];
  if (channels.sendSms && ctx.customerPhone) {
    promises.push(sendSMS(ctx.customerPhone, customerMsg));
  }
  if (channels.sendWhatsapp && ctx.customerPhone) {
    promises.push(
      sendWhatsAppNotification(
        ctx.customerPhone,
        customerMsg,
        reminderTpl
          ? {
              name: reminderTpl,
              language: tplLang,
              bodyParams: [ctx.customerName, ctx.bookingCode, ctx.carName, amountText],
            }
          : undefined
      )
    );
  }
  if (channels.sendEmail && ctx.customerEmail) {
    const htmlBody = renderBrandEmailTemplate({
      title: "Complete Payment to Confirm Your Booking",
      badgeText: "Payment Pending",
      badgeVariant: "gold",
      recipientName: ctx.customerName,
      introText: `Your reservation ${ctx.bookingCode} for ${ctx.carName} is temporarily held for you. Complete your payment of ${amountText}${expiryHint} so your vehicle stays reserved.`,
      items: [
        { label: "Booking Reference", value: ctx.bookingCode },
        { label: "Vehicle", value: ctx.carName },
        { label: "Amount Due", value: amountText, isHighlight: true },
      ],
      ctaText: "Complete Payment Now",
      ctaUrl: `${siteUrl}/account/payments`,
      footerNote: "Unpaid pending holds automatically release after 30 minutes.",
    });
    promises.push(
      sendEmail({
        to: ctx.customerEmail,
        subject: `Complete payment to confirm booking ${ctx.bookingCode} — PrimeRides`,
        body: customerMsg,
        htmlBody,
      })
    );
  }

  promises.push(
    sendCustomerPush({
      customerId: ctx.customerId,
      category: "payment",
      title: `Payment Reminder — ${ctx.bookingCode}`,
      body: `Complete ${amountText}${expiryHint} to lock your ${ctx.carName} reservation.`,
      route: "/account/payments",
    })
  );

  await Promise.allSettled(promises);
}
