import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getCurrentAdmin: vi.fn(),
  getNotificationSettings: vi.fn(),
  getNotificationSettingsAsync: vi.fn(),
  saveNotificationSettings: vi.fn(),
  getSiteSettings: vi.fn(),
  auditLogCreate: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock("@/server/db/client", () => ({
  prisma: {
    auditLog: {
      create: mocks.auditLogCreate,
    },
  },
}));

vi.mock("@/server/auth/rbac", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    getCurrentAdmin: mocks.getCurrentAdmin,
  };
});

vi.mock("@/server/settings", () => ({
  getSiteSettings: mocks.getSiteSettings,
  getNotificationSettings: mocks.getNotificationSettings,
  getNotificationSettingsAsync: mocks.getNotificationSettingsAsync,
  saveNotificationSettings: mocks.saveNotificationSettings,
  saveNotificationSettingsAsync: mocks.saveNotificationSettings,
}));

vi.mock("@/server/notifications/push", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    getRegisteredDeviceStats: vi.fn().mockResolvedValue({ total: 0, android: 0, ios: 0 }),
    sendCustomerPush: vi.fn().mockResolvedValue(undefined),
  };
});

import {
  dispatchWhatsAppViaVeblika,
  notifyBookingConfirmed,
  notifyKycStatusChange,
  notifyBookingCancelled,
  notifyPasswordReset,
} from "@/server/notifications";
import { GET as getNotificationsRoute, PUT as putNotificationsRoute } from "@/app/api/v1/admin/notifications/route";
import { POST as postTestNotificationRoute } from "@/app/api/v1/admin/notifications/test/route";
import { ADMIN_PERMISSIONS } from "@/server/auth/rbac";

const ORIGINAL_ENV = { ...process.env };

function baseNotificationSettings(overrides: Record<string, any> = {}) {
  return {
    announcementBar: { enabled: false, text: "", badge: "", linkText: "", linkUrl: "" },
    templates: {
      bookingConfirmedSms: "Hi {name}, booking {code} for {car} is confirmed.",
      bookingCancelledSms: "Hi {name}, booking {code} cancelled.",
      kycApprovedSms: "Hi {name}, KYC verified.",
      kycRejectedSms: "Hi {name}, KYC rejected: {reason}",
    },
    veblikaTemplates: {
      language: "en",
      bookingConfirmedName: "",
      kycApprovedName: "",
      kycRejectedName: "",
      bookingCancelledName: "",
      passwordResetName: "",
      adminAlertName: "",
      ...(overrides.veblikaTemplates || {}),
    },
    adminAlerts: {
      newBookingSms: false,
      newKycEmail: true,
      alertEmail: "ops@primerides.in",
      alertPhone: "9876543210",
      ...(overrides.adminAlerts || {}),
    },
  };
}

describe("Veblika WhatsApp Business API integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...ORIGINAL_ENV };
    delete process.env.VEBLIKA_WHATSAPP_API_KEY;
    delete process.env.VEBLIKA_PHONE_NUMBER_ID;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    delete process.env.RESEND_API_KEY;
    delete process.env.FAST2SMS_API_KEY;
    delete process.env.MSG91_AUTH_KEY;
    delete process.env.SMS_API_KEY;
    delete process.env.VEBLIKA_TEMPLATE_LANGUAGE;
    delete process.env.VEBLIKA_TEMPLATE_BOOKING_CONFIRMED;
    delete process.env.VEBLIKA_TEMPLATE_KYC_APPROVED;
    delete process.env.VEBLIKA_TEMPLATE_KYC_REJECTED;
    delete process.env.VEBLIKA_TEMPLATE_BOOKING_CANCELLED;
    delete process.env.VEBLIKA_TEMPLATE_PASSWORD_RESET;
    delete process.env.VEBLIKA_TEMPLATE_ADMIN_ALERT;

    mocks.getSiteSettings.mockReturnValue({
      whatsapp: "+91-90453-01702",
      contactPhone: "+91-90453-01702",
    });
    mocks.getNotificationSettings.mockReturnValue(baseNotificationSettings());
    mocks.getNotificationSettingsAsync.mockResolvedValue(baseNotificationSettings());
    mocks.auditLogCreate.mockResolvedValue({ id: 1 });
    vi.stubGlobal("fetch", mocks.fetch);
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.unstubAllGlobals();
  });

  describe("dispatchWhatsAppViaVeblika", () => {
    it("returns stub mode when VEBLIKA_WHATSAPP_API_KEY is missing", async () => {
      const result = await dispatchWhatsAppViaVeblika("9876543210", "Hello PrimeRides");

      expect(result.sent).toBe(false);
      expect(result.mode).toBe("stub");
      expect(mocks.fetch).not.toHaveBeenCalled();
    });

    it("returns error mode when VEBLIKA_PHONE_NUMBER_ID is missing", async () => {
      process.env.VEBLIKA_WHATSAPP_API_KEY = "test-veblika-key";

      const result = await dispatchWhatsAppViaVeblika("9876543210", "Hello PrimeRides");

      expect(result.sent).toBe(false);
      expect(result.mode).toBe("error");
      expect(result.error).toContain("VEBLIKA_PHONE_NUMBER_ID");
      expect(mocks.fetch).not.toHaveBeenCalled();
    });

    it("dispatches template payload with sanitized bodyParams (no newlines/tabs)", async () => {
      process.env.VEBLIKA_WHATSAPP_API_KEY = "test-veblika-key";
      process.env.VEBLIKA_PHONE_NUMBER_ID = "1029384756";
      mocks.fetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ messageId: "wamid.abc123" }),
      });

      const result = await dispatchWhatsAppViaVeblika("+91 98765-43210", "fallback text", {
        name: "booking_confirmed_v1",
        language: "en",
        bodyParams: ["Kapil\nChopra", "PR/2627/000101\t ", "  ", "Fortuner   4x4"],
      });

      expect(result.sent).toBe(true);
      expect(result.mode).toBe("template");
      expect(result.statusCode).toBe(200);
      expect(result.providerMessageId).toBe("wamid.abc123");
      expect(mocks.fetch).toHaveBeenCalledTimes(1);

      const [url, init] = mocks.fetch.mock.calls[0];
      expect(url).toBe("https://automate.veblika.com/api/v2/whatsapp-business/messages");
      expect(init.method).toBe("POST");
      expect(init.headers.Authorization).toBe("Bearer test-veblika-key");

      const sentPayload = JSON.parse(init.body);
      expect(sentPayload).toEqual({
        to: "919876543210",
        phoneNoId: "1029384756",
        type: "template",
        name: "booking_confirmed_v1",
        language: "en",
        bodyParams: ["Kapil Chopra", "PR/2627/000101", "-", "Fortuner 4x4"],
      });
    });

    it("serializes Authentication Copy Code button payload (sub_type: 'url') when provided", async () => {
      process.env.VEBLIKA_WHATSAPP_API_KEY = "test-veblika-key";
      process.env.VEBLIKA_PHONE_NUMBER_ID = "1029384756";
      mocks.fetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ id: "wamid.otp_btn_1" }),
      });

      const result = await dispatchWhatsAppViaVeblika("7015312155", "482910 is your code", {
        name: "primerides_otp_verify",
        language: "en",
        bodyParams: ["482910"],
        buttons: [{ sub_type: "url", text: "482910" }],
      });

      expect(result.sent).toBe(true);
      expect(result.mode).toBe("template");
      const sentPayload = JSON.parse(mocks.fetch.mock.calls[0][1].body);
      expect(sentPayload).toEqual({
        to: "917015312155",
        phoneNoId: "1029384756",
        type: "template",
        name: "primerides_otp_verify",
        language: "en",
        bodyParams: ["482910"],
        buttons: [{ sub_type: "url", text: "482910" }],
      });
    });

    it("dispatches free-form text payload when templateOptions is omitted", async () => {
      process.env.VEBLIKA_WHATSAPP_API_KEY = "test-veblika-key";
      process.env.VEBLIKA_PHONE_NUMBER_ID = "1029384756";
      mocks.fetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ id: "msg_002" }),
      });

      const result = await dispatchWhatsAppViaVeblika("09876543210", "Direct test ping");

      expect(result.sent).toBe(true);
      expect(result.mode).toBe("text");
      expect(result.providerMessageId).toBe("msg_002");

      const [, init] = mocks.fetch.mock.calls[0];
      expect(JSON.parse(init.body)).toEqual({
        to: "919876543210",
        phoneNoId: "1029384756",
        type: "text",
        text: "Direct test ping",
      });
    });

    it("surfaces InsufficientWalletBalance and ConversationExpiredError cleanly", async () => {
      process.env.VEBLIKA_WHATSAPP_API_KEY = "test-veblika-key";
      process.env.VEBLIKA_PHONE_NUMBER_ID = "1029384756";

      mocks.fetch.mockResolvedValueOnce({
        ok: false,
        status: 402,
        json: async () => ({
          type: "InsufficientWalletBalance",
          message: "Top up wallet",
          required: 1,
          current: 0,
        }),
      });
      const walletErr = await dispatchWhatsAppViaVeblika("9876543210", "hello");
      expect(walletErr.sent).toBe(false);
      expect(walletErr.mode).toBe("text");
      expect(walletErr.statusCode).toBe(402);
      expect(walletErr.errorType).toBe("InsufficientWalletBalance");

      mocks.fetch.mockResolvedValueOnce({
        ok: false,
        status: 422,
        json: async () => ({ type: "ConversationExpiredError", message: "24h window closed" }),
      });
      const windowErr = await dispatchWhatsAppViaVeblika("9876543210", "hello");
      expect(windowErr.sent).toBe(false);
      expect(windowErr.statusCode).toBe(422);
      expect(windowErr.errorType).toBe("ConversationExpiredError");
    });
  });

  describe("Domain notification workflows", () => {
    beforeEach(() => {
      process.env.VEBLIKA_WHATSAPP_API_KEY = "test-veblika-key";
      process.env.VEBLIKA_PHONE_NUMBER_ID = "1029384756";
      mocks.fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ messageId: "wamid.ok" }),
      });
    });

    it("notifyBookingConfirmed sends 6-param customer template and 5-param admin alert template when configured", async () => {
      mocks.getNotificationSettingsAsync.mockResolvedValue(
        baseNotificationSettings({
          veblikaTemplates: {
            language: "en",
            bookingConfirmedName: "booking_confirmed_tpl",
            adminAlertName: "admin_booking_alert_tpl",
          },
          adminAlerts: {
            newBookingSms: true,
            alertPhone: "9988776655",
          },
        })
      );

      await notifyBookingConfirmed({
        customerName: "Kapil\nChopra",
        customerPhone: "9876543210",
        customerEmail: "kapil@example.com",
        bookingCode: "PR/2627/000123",
        carName: "Toyota Fortuner 4x4",
        startDate: new Date("2026-12-20T04:30:00.000Z"),
        endDate: new Date("2026-12-21T04:30:00.000Z"),
        totalAmount: 5999,
      });

      expect(mocks.fetch).toHaveBeenCalledTimes(2);
      const payloads = mocks.fetch.mock.calls.map((c) => JSON.parse(c[1].body));

      const customerPayload = payloads.find((p) => p.to === "919876543210");
      expect(customerPayload).toBeDefined();
      expect(customerPayload.type).toBe("template");
      expect(customerPayload.name).toBe("booking_confirmed_tpl");
      expect(customerPayload.bodyParams).toHaveLength(6);
      expect(customerPayload.bodyParams[0]).toBe("Kapil Chopra");
      expect(customerPayload.bodyParams[1]).toBe("PR/2627/000123");
      expect(customerPayload.bodyParams[2]).toBe("Toyota Fortuner 4x4");
      expect(customerPayload.bodyParams[5]).toBe("Rs.5,999");

      const adminPayload = payloads.find((p) => p.to === "919988776655");
      expect(adminPayload).toBeDefined();
      expect(adminPayload.type).toBe("template");
      expect(adminPayload.name).toBe("admin_booking_alert_tpl");
      expect(adminPayload.bodyParams).toHaveLength(5);
      expect(adminPayload.bodyParams[0]).toBe("PR/2627/000123");
      expect(adminPayload.bodyParams[4]).toBe("Rs.5,999");
    });

    it("notifyKycStatusChange sends 1-param verified template and 2-param rejected template", async () => {
      mocks.getNotificationSettingsAsync.mockResolvedValue(
        baseNotificationSettings({
          veblikaTemplates: {
            kycApprovedName: "kyc_approved_tpl",
            kycRejectedName: "kyc_rejected_tpl",
          },
        })
      );

      await notifyKycStatusChange({
        customerName: "Aarav Mehta",
        customerPhone: "9876543210",
        documentType: "Driving License",
        status: "verified",
      });

      await notifyKycStatusChange({
        customerName: "Aarav Mehta",
        customerPhone: "9876543210",
        documentType: "Driving License",
        status: "rejected",
        rejectionReason: "Photo blurry",
      });

      expect(mocks.fetch).toHaveBeenCalledTimes(2);
      const verifiedPayload = JSON.parse(mocks.fetch.mock.calls[0][1].body);
      const rejectedPayload = JSON.parse(mocks.fetch.mock.calls[1][1].body);

      expect(verifiedPayload.name).toBe("kyc_approved_tpl");
      expect(verifiedPayload.bodyParams).toEqual(["Aarav Mehta"]);

      expect(rejectedPayload.name).toBe("kyc_rejected_tpl");
      expect(rejectedPayload.bodyParams).toEqual(["Aarav Mehta", "Photo blurry"]);
    });

    it("notifyBookingCancelled and notifyPasswordReset pass exact template names and params", async () => {
      mocks.getNotificationSettingsAsync.mockResolvedValue(
        baseNotificationSettings({
          veblikaTemplates: {
            bookingCancelledName: "booking_cancelled_tpl",
            passwordResetName: "password_reset_tpl",
          },
        })
      );

      await notifyBookingCancelled({
        customerName: "Riya Sharma",
        customerPhone: "9876543210",
        bookingCode: "PR/2627/000222",
        carName: "Mahindra Thar ROXX",
      });

      await notifyPasswordReset({
        customerName: "Riya Sharma",
        customerPhone: "9876543210",
        resetUrl: "https://new.primerides.in/reset-password?token=abc",
      });

      expect(mocks.fetch).toHaveBeenCalledTimes(2);
      const cancelPayload = JSON.parse(mocks.fetch.mock.calls[0][1].body);
      const resetPayload = JSON.parse(mocks.fetch.mock.calls[1][1].body);

      expect(cancelPayload.name).toBe("booking_cancelled_tpl");
      expect(cancelPayload.bodyParams).toEqual([
        "Riya Sharma",
        "PR/2627/000222",
        "Eligible refunds are processed within 5-7 business days per policy.",
      ]);

      expect(resetPayload.name).toBe("password_reset_tpl");
      expect(resetPayload.bodyParams).toEqual(["https://new.primerides.in/reset-password?token=abc"]);
    });
  });

  describe("Admin Notifications API routes & RBAC", () => {
    it("GET /api/v1/admin/notifications denies unauthorized users and never exposes raw Veblika keys", async () => {
      mocks.getCurrentAdmin.mockResolvedValueOnce({
        id: 5,
        permissions: [ADMIN_PERMISSIONS.BOOKINGS_MANAGE],
      });
      const forbiddenRes = await getNotificationsRoute(
        new NextRequest("http://localhost:3000/api/v1/admin/notifications")
      );
      expect(forbiddenRes.status).toBe(403);

      process.env.VEBLIKA_WHATSAPP_API_KEY = "super-secret-veblika-key-value";
      process.env.VEBLIKA_PHONE_NUMBER_ID = "1122334455";
      process.env.VEBLIKA_TEMPLATE_BOOKING_CONFIRMED = "env_booking_tpl";
      mocks.getCurrentAdmin.mockResolvedValueOnce({
        id: 1,
        permissions: [ADMIN_PERMISSIONS.CONTENT_MANAGE],
      });

      const okRes = await getNotificationsRoute(
        new NextRequest("http://localhost:3000/api/v1/admin/notifications")
      );
      expect(okRes.status).toBe(200);
      const rawText = await okRes.text();
      expect(rawText).not.toContain("super-secret-veblika-key-value");
      expect(rawText).not.toContain("1122334455");

      const json = JSON.parse(rawText);
      expect(json.data.veblikaStatus.apiKeyConfigured).toBe(true);
      expect(json.data.veblikaStatus.phoneNumberIdConfigured).toBe(true);
      expect(json.data.veblikaStatus.envTemplates.bookingConfirmedName).toBe("env_booking_tpl");
    });

    it("PUT /api/v1/admin/notifications enforces CONTENT_MANAGE and saves template config", async () => {
      mocks.getCurrentAdmin.mockResolvedValueOnce({
        id: 4,
        permissions: [ADMIN_PERMISSIONS.ADMINS_MANAGE],
      });
      const forbiddenRes = await putNotificationsRoute(
        new NextRequest("http://localhost:3000/api/v1/admin/notifications", {
          method: "PUT",
          body: JSON.stringify({}),
        })
      );
      expect(forbiddenRes.status).toBe(403);

      const savedPayload = baseNotificationSettings({
        veblikaTemplates: { bookingConfirmedName: "pr_booking_confirmed" },
      });
      mocks.saveNotificationSettings.mockReturnValueOnce(savedPayload);
      mocks.getCurrentAdmin.mockResolvedValueOnce({
        id: 1,
        permissions: [ADMIN_PERMISSIONS.CONTENT_MANAGE],
      });

      const okRes = await putNotificationsRoute(
        new NextRequest("http://localhost:3000/api/v1/admin/notifications", {
          method: "PUT",
          body: JSON.stringify({ veblikaTemplates: { bookingConfirmedName: "pr_booking_confirmed" } }),
        })
      );
      expect(okRes.status).toBe(200);
      expect(mocks.saveNotificationSettings).toHaveBeenCalledTimes(1);
    });

    it("POST /api/v1/admin/notifications/test validates RBAC, phone, templateName, and logs AuditLog", async () => {
      mocks.getCurrentAdmin.mockResolvedValueOnce({
        id: 7,
        permissions: [ADMIN_PERMISSIONS.BOOKINGS_MANAGE],
      });
      const forbiddenRes = await postTestNotificationRoute(
        new NextRequest("http://localhost:3000/api/v1/admin/notifications/test", {
          method: "POST",
          body: JSON.stringify({ phone: "9876543210", mode: "text" }),
        })
      );
      expect(forbiddenRes.status).toBe(403);

      mocks.getCurrentAdmin.mockResolvedValue({
        id: 1,
        permissions: [ADMIN_PERMISSIONS.CONTENT_MANAGE],
      });

      const badPhoneRes = await postTestNotificationRoute(
        new NextRequest("http://localhost:3000/api/v1/admin/notifications/test", {
          method: "POST",
          body: JSON.stringify({ phone: "12345", mode: "text" }),
        })
      );
      expect(badPhoneRes.status).toBe(400);

      const missingTplRes = await postTestNotificationRoute(
        new NextRequest("http://localhost:3000/api/v1/admin/notifications/test", {
          method: "POST",
          body: JSON.stringify({ phone: "9876543210", mode: "template", templateName: "" }),
        })
      );
      expect(missingTplRes.status).toBe(400);

      process.env.VEBLIKA_WHATSAPP_API_KEY = "test-veblika-key";
      process.env.VEBLIKA_PHONE_NUMBER_ID = "1029384756";
      mocks.fetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ messageId: "wamid.test999" }),
      });

      const okRes = await postTestNotificationRoute(
        new NextRequest("http://localhost:3000/api/v1/admin/notifications/test", {
          method: "POST",
          body: JSON.stringify({
            phone: "9876543210",
            mode: "template",
            templateName: "booking_confirmed_v1",
            language: "en",
            bodyParams: ["Kapil", "PR/2627/0001", "Fortuner", "20 Dec", "21 Dec", "Rs.5,999"],
          }),
        })
      );

      expect(okRes.status).toBe(200);
      const okJson = await okRes.json();
      expect(okJson.data.sent).toBe(true);
      expect(okJson.data.mode).toBe("template");
      expect(okJson.data.providerMessageId).toBe("wamid.test999");

      expect(mocks.auditLogCreate).toHaveBeenCalledTimes(1);
      expect(mocks.auditLogCreate.mock.calls[0][0].data).toMatchObject({
        actor_id: 1,
        actor_type: "admin",
        action: "WHATSAPP_TEST_DISPATCH",
        entity: "NotificationSettings",
        after_state: {
          mode: "template",
          sent: true,
          templateName: "booking_confirmed_v1",
        },
      });
    });
  });
});
