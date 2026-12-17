import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getCurrentCustomer: vi.fn(),
  siteSettingStore: new Map<string, any>(),
  customerFindFirst: vi.fn(),
  customerCreate: vi.fn(),
  customerUpdate: vi.fn(),
  sessionUpdateMany: vi.fn(),
  notifSettingsAsync: vi.fn(),
  notifSettingsSync: vi.fn(),
  siteSettingsSync: vi.fn(),
  createRefreshTokenSession: vi.fn(),
  createAccessToken: vi.fn(),
  hashPassword: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock("@/server/db/client", () => {
  const siteSettingApi = {
    findUnique: vi.fn(async ({ where }: any) => {
      const val = mocks.siteSettingStore.get(where.key);
      return val === undefined ? null : { id: 1, key: where.key, value: val };
    }),
    upsert: vi.fn(async ({ where, update, create }: any) => {
      const value = mocks.siteSettingStore.has(where.key) ? update.value : create.value;
      mocks.siteSettingStore.set(where.key, value);
      return { id: 1, key: where.key, value };
    }),
    update: vi.fn(async ({ where, data }: any) => {
      mocks.siteSettingStore.set(where.key, data.value);
      return { id: 1, key: where.key, value: data.value };
    }),
    deleteMany: vi.fn(async ({ where }: any) => {
      const existed = mocks.siteSettingStore.delete(where.key);
      return { count: existed ? 1 : 0 };
    }),
  };

  const tx = {
    siteSetting: siteSettingApi,
    customerUser: {
      findFirst: mocks.customerFindFirst,
      create: mocks.customerCreate,
      update: mocks.customerUpdate,
    },
    session: {
      updateMany: mocks.sessionUpdateMany,
    },
    $queryRaw: vi.fn(async () => []),
  };

  return {
    prisma: {
      ...tx,
      $transaction: vi.fn(async (cb: any) => cb(tx)),
    },
  };
});

vi.mock("@/server/auth/customer", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    getCurrentCustomer: mocks.getCurrentCustomer,
  };
});

vi.mock("@/server/settings", () => ({
  getSiteSettings: mocks.siteSettingsSync,
  getNotificationSettings: mocks.notifSettingsSync,
  getNotificationSettingsAsync: mocks.notifSettingsAsync,
}));

vi.mock("@/server/auth/tokens", () => ({
  createRefreshTokenSession: mocks.createRefreshTokenSession,
  createAccessToken: mocks.createAccessToken,
}));

vi.mock("@/server/auth/passwords", () => ({
  hashPassword: mocks.hashPassword,
}));

vi.mock("@/lib/rateLimit", () => ({
  authRateLimiter: vi.fn(async () => null),
}));

import { GET as getCustomerPrefRoute, PUT as putCustomerPrefRoute } from "@/app/api/v1/customer/preferences/route";
import { POST as sendOtpRoute } from "@/app/api/v1/auth/otp/send/route";
import { POST as verifyOtpRoute } from "@/app/api/v1/auth/otp/verify/route";
import { createPendingVerifyToken, PENDING_VERIFY_COOKIE_NAME } from "@/server/auth/otp";
import { getPublicSiteUrl, resolveSafeRedirectUrl } from "@/lib/public-url";
import {
  notifyBookingConfirmed,
  notifyPaymentPending,
  notifyPaymentFailed,
  notifyBookingStatusUpdate,
  notifyRefundUpdate,
  notifyKycSubmitted,
  notifyNewLead,
} from "@/server/notifications";

const ORIGINAL_ENV = { ...process.env };

function makeNotifSettings(overrides: Record<string, any> = {}) {
  return {
    announcementBar: { enabled: false, text: "", badgeText: "", linkText: "", linkUrl: "" },
    templates: {
      bookingConfirmed: { whatsapp: "", sms: "" },
      kycApproved: { whatsapp: "", sms: "" },
      kycRejected: { whatsapp: "", sms: "" },
      tripReminder: { whatsapp: "", sms: "" },
    },
    adminAlerts: {
      newBookingSms: true,
      newBookingEmail: false,
      newKycAlert: true,
      alertEmail: "ops@primerides.in",
      alertPhone: "+917015312155",
      alertWhatsappPhone: "+917015312155",
      events: {
        newBookingPending: { whatsapp: true, sms: false, email: false },
        paymentPending: { whatsapp: true, sms: false, email: false },
        paymentDone: { whatsapp: true, sms: false, email: false },
        paymentFailed: { whatsapp: true, sms: false, email: false },
        bookingStatusChange: { whatsapp: true, sms: false, email: false },
        refundUpdate: { whatsapp: true, sms: false, email: false },
        kycSubmitted: { whatsapp: true, sms: false, email: false },
        kycDecision: { whatsapp: true, sms: false, email: false },
        newLead: { whatsapp: true, sms: false, email: false },
      },
      ...(overrides.adminAlerts || {}),
    },
    customerRouting: {
      allowCustomerChannelChoice: true,
      defaultChannel: "both",
      events: {
        otp: { allowWhatsapp: true, allowSms: true, sendEmail: false },
        bookingPending: { allowWhatsapp: true, allowSms: true, sendEmail: false },
        paymentPending: { allowWhatsapp: true, allowSms: true, sendEmail: false },
        paymentDone: { allowWhatsapp: true, allowSms: true, sendEmail: false },
        paymentFailed: { allowWhatsapp: true, allowSms: true, sendEmail: false },
        bookingStatusChange: { allowWhatsapp: true, allowSms: true, sendEmail: false },
        refundUpdate: { allowWhatsapp: true, allowSms: true, sendEmail: false },
        kycDecision: { allowWhatsapp: true, allowSms: true, sendEmail: false },
        passwordReset: { allowWhatsapp: true, allowSms: true, sendEmail: false },
        ...(overrides.customerRouting?.events || {}),
      },
      ...(overrides.customerRouting || {}),
    },
    veblikaTemplates: {
      language: "en",
      bookingConfirmedName: "",
      kycApprovedName: "",
      kycRejectedName: "",
      bookingCancelledName: "",
      passwordResetName: "",
      adminAlertName: "",
      otpName: "",
      ...(overrides.veblikaTemplates || {}),
    },
  };
}

describe("Notification channel routing, Admin 7015312155 alerts & OTP flows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.siteSettingStore.clear();
    process.env = {
      ...ORIGINAL_ENV,
      JWT_SECRET: "unit-test-jwt-secret-value-1234567890",
      VEBLIKA_WHATSAPP_API_KEY: "veb-key",
      VEBLIKA_PHONE_NUMBER_ID: "phone-id-123",
    };
    delete process.env.FAST2SMS_API_KEY;
    delete process.env.MSG91_AUTH_KEY;
    delete process.env.SMS_API_KEY;
    delete process.env.RESEND_API_KEY;

    mocks.siteSettingsSync.mockReturnValue({
      whatsapp: "+91-90453-01702",
      email: "concierge@primerides.in",
    });
    const defaults = makeNotifSettings();
    mocks.notifSettingsSync.mockReturnValue(defaults);
    mocks.notifSettingsAsync.mockResolvedValue(defaults);
    mocks.createRefreshTokenSession.mockResolvedValue({
      sessionId: "sess-1",
      refreshToken: "refresh-tok-1",
    });
    mocks.createAccessToken.mockResolvedValue("access-tok-1");
    mocks.hashPassword.mockResolvedValue("argon2id-new-hash");
    mocks.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ messageId: "wamid.ok" }),
    });
    vi.stubGlobal("fetch", mocks.fetch);
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.unstubAllGlobals();
  });

  it("allows customer to choose whatsapp / sms / both and enforces admin lock policy", async () => {
    mocks.getCurrentCustomer.mockResolvedValue({ id: 42, fullName: "Aarav", phone: "9876543210" });

    const putRes = await putCustomerPrefRoute(
      new NextRequest("http://localhost:3000/api/v1/customer/preferences", {
        method: "PUT",
        body: JSON.stringify({ notificationChannel: "sms" }),
      })
    );
    expect(putRes.status).toBe(200);

    const getRes = await getCustomerPrefRoute(
      new NextRequest("http://localhost:3000/api/v1/customer/preferences")
    );
    const getJson = await getRes.json();
    expect(getRes.status).toBe(200);
    expect(getJson.data.notificationChannel).toBe("sms");

    // Lock choice via admin setting
    mocks.notifSettingsAsync.mockResolvedValueOnce(
      makeNotifSettings({ customerRouting: { allowCustomerChannelChoice: false, defaultChannel: "whatsapp" } })
    );
    const lockedRes = await putCustomerPrefRoute(
      new NextRequest("http://localhost:3000/api/v1/customer/preferences", {
        method: "PUT",
        body: JSON.stringify({ notificationChannel: "whatsapp" }),
      })
    );
    expect(lockedRes.status).toBe(403);
  });

  it("customer preference 'sms' skips WhatsApp and routes SMS only; 'whatsapp' sends WhatsApp", async () => {
    process.env.FAST2SMS_API_KEY = "fast2sms-test-key";
    // Save preference as 'sms' for customer 99
    mocks.siteSettingStore.set("cust_notif_pref:99", { channel: "sms" });

    await notifyPaymentPending({
      customerId: 99,
      customerName: "Rohan",
      customerPhone: "9811112222",
      bookingCode: "PR/2627/000401",
      carName: "Scorpio-N",
      amount: 4500,
      method: "UPI UTR",
      transactionRef: "UTR998877",
    });

    const urlsAndTargets = mocks.fetch.mock.calls.map(([url, init]) => ({
      url,
      body: JSON.parse(init.body),
    }));

    // Customer SMS went to Fast2SMS, Customer did NOT receive Veblika WhatsApp, Admin 7015312155 DID receive Veblika WhatsApp
    expect(urlsAndTargets.some((c) => c.url.includes("fast2sms.com") && c.body.numbers === "9811112222")).toBe(true);
    expect(urlsAndTargets.some((c) => c.url.includes("veblika.com") && c.body.to === "919811112222")).toBe(false);
    expect(urlsAndTargets.some((c) => c.url.includes("veblika.com") && c.body.to === "917015312155")).toBe(true);
  });

  it("sends admin WhatsApp alerts to 7015312155 for pending booking, payment done, payment failed, status, refund, KYC upload, and lead", async () => {
    await notifyBookingConfirmed({
      customerName: "Guest",
      customerPhone: "9800001111",
      bookingCode: "PR/2627/000500",
      carName: "Thar ROXX",
      startDate: new Date("2026-12-20T05:00:00Z"),
      endDate: new Date("2026-12-21T05:00:00Z"),
      totalAmount: 5500,
      bookingStatus: "pending",
      paymentStatus: "pending",
    });
    await notifyPaymentFailed({
      customerName: "Guest",
      customerPhone: "9800001111",
      bookingCode: "PR/2627/000500",
      carName: "Thar ROXX",
      amount: 5500,
      reason: "Insufficient funds",
    });
    await notifyBookingStatusUpdate({
      customerName: "Guest",
      customerPhone: "9800001111",
      bookingCode: "PR/2627/000500",
      carName: "Thar ROXX",
      fromStatus: "confirmed",
      toStatus: "active",
      reason: "Keys handed over",
    });
    await notifyRefundUpdate({
      customerName: "Guest",
      customerPhone: "9800001111",
      bookingCode: "PR/2627/000500",
      amount: 5500,
      status: "refunded",
      refundRef: "rfnd_123",
    });
    await notifyKycSubmitted({
      customerId: 7,
      customerName: "Guest",
      customerPhone: "9800001111",
      documentType: "DRIVING LICENSE FRONT",
    });
    await notifyNewLead({
      name: "Inquiry User",
      phone: "9800002222",
      carType: "Fortuner 4x4",
      pickupCity: "Delhi NCR",
    });

    const adminMessages = mocks.fetch.mock.calls
      .map(([, init]) => JSON.parse(init.body))
      .filter((b) => b.to === "917015312155")
      .map((b) => b.text);

    expect(adminMessages.some((t) => t.includes("NEW BOOKING (PAYMENT PENDING)"))).toBe(true);
    expect(adminMessages.some((t) => t.includes("PAYMENT FAILED"))).toBe(true);
    expect(adminMessages.some((t) => t.includes("BOOKING STATUS UPDATED -> ACTIVE"))).toBe(true);
    expect(adminMessages.some((t) => t.includes("REFUND REFUNDED"))).toBe(true);
    expect(adminMessages.some((t) => t.includes("NEW KYC UPLOADED"))).toBe(true);
    expect(adminMessages.some((t) => t.includes("NEW WEBSITE LEAD"))).toBe(true);
  });

  it("sends single-use OTP on chosen WhatsApp or SMS channel, blocks disabled channel, and rejects replay", async () => {
    mocks.customerFindFirst.mockResolvedValue({
      id: 12,
      full_name: "Kapil",
      phone: "9876543210",
      email: "kapil@example.com",
      avatar_url: null,
    });

    // Disabled WhatsApp OTP policy returns 400
    mocks.notifSettingsAsync.mockResolvedValueOnce(
      makeNotifSettings({
        customerRouting: {
          allowCustomerChannelChoice: true,
          defaultChannel: "sms",
          events: { otp: { allowWhatsapp: false, allowSms: true, sendEmail: false } },
        },
      })
    );
    const blockedRes = await sendOtpRoute(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/send", {
        method: "POST",
        body: JSON.stringify({ phone: "9876543210", purpose: "login", channel: "whatsapp" }),
      })
    );
    expect(blockedRes.status).toBe(400);

    // Send OTP via WhatsApp
    mocks.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ messageId: "wamid.otp1" }),
    });
    const sendRes = await sendOtpRoute(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/send", {
        method: "POST",
        body: JSON.stringify({ phone: "9876543210", purpose: "login", channel: "whatsapp" }),
      })
    );
    expect(sendRes.status).toBe(200);
    const sendText = await sendRes.text();
    const sentWaBody = JSON.parse(mocks.fetch.mock.calls[0][1].body);
    const otpMatch = sentWaBody.text.match(/\b(\d{6})\b/);
    expect(otpMatch).not.toBeNull();
    const realOtp = otpMatch![1];
    expect(sendText).not.toContain(realOtp); // OTP never leaked in API response

    // Wrong OTP fails with remaining attempt count
    const wrongRes = await verifyOtpRoute(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({ phone: "9876543210", purpose: "login", otp: "000000" }),
      })
    );
    expect(wrongRes.status).toBe(401);

    // Correct OTP succeeds & issues cookies
    const okRes = await verifyOtpRoute(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({ phone: "9876543210", purpose: "login", otp: realOtp }),
      })
    );
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.data.accessToken).toBe("access-tok-1");
    expect(okRes.headers.get("set-cookie")).toContain("primerides_customer_token");

    // Replaying the same OTP fails
    const replayRes = await verifyOtpRoute(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({ phone: "9876543210", purpose: "login", otp: realOtp }),
      })
    );
    expect(replayRes.status).toBe(401);
  });

  it("includes Veblika Copy Code button parameter when otpName template (primerides_otp_verify) is active", async () => {
    mocks.customerFindFirst.mockResolvedValue({
      id: 12,
      full_name: "Kapil",
      phone: "7015312155",
      email: "kapil@example.com",
      avatar_url: null,
    });
    mocks.notifSettingsAsync.mockResolvedValue(
      makeNotifSettings({
        veblikaTemplates: {
          language: "en",
          otpName: "primerides_otp_verify",
        },
      })
    );
    mocks.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: "wamid.otp_tpl_1" }),
    });

    const res = await sendOtpRoute(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/send", {
        method: "POST",
        body: JSON.stringify({ phone: "7015312155", purpose: "login", channel: "whatsapp" }),
      })
    );
    expect(res.status).toBe(200);
    const sentWaBody = JSON.parse(mocks.fetch.mock.calls[0][1].body);
    expect(sentWaBody.type).toBe("template");
    expect(sentWaBody.name).toBe("primerides_otp_verify");
    expect(sentWaBody.bodyParams).toHaveLength(1);
    expect(sentWaBody.bodyParams[0]).toMatch(/^\d{6}$/);
    expect(sentWaBody.buttons).toEqual([
      { sub_type: "url", text: sentWaBody.bodyParams[0] },
    ]);
  });

  it("resets password via SMS OTP and revokes existing customer sessions", async () => {
    process.env.FAST2SMS_API_KEY = "fast2sms-test-key";
    mocks.customerFindFirst.mockResolvedValue({
      id: 15,
      full_name: "Priya",
      phone: "9876500001",
      email: "priya@example.com",
    });

    const sendRes = await sendOtpRoute(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/send", {
        method: "POST",
        body: JSON.stringify({ phone: "9876500001", purpose: "reset_password", channel: "sms" }),
      })
    );
    expect(sendRes.status).toBe(200);

    const smsBody = JSON.parse(mocks.fetch.mock.calls[0][1].body);
    const realOtp = smsBody.message.match(/\b(\d{6})\b/)![1];

    const verifyRes = await verifyOtpRoute(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          phone: "9876500001",
          purpose: "reset_password",
          otp: realOtp,
          newPassword: "NewStrongPassword123",
        }),
      })
    );
    expect(verifyRes.status).toBe(200);
    expect(mocks.customerUpdate).toHaveBeenCalledWith({
      where: { id: 15 },
      data: { password: "argon2id-new-hash" },
    });
    expect(mocks.sessionUpdateMany).toHaveBeenCalledTimes(1);
  });

  it("resolves dynamic public site URLs without leaking 127.0.0.1/localhost behind Nginx or trusting spoofed hosts", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    (process.env as any).NODE_ENV = "production";
    expect(getPublicSiteUrl()).toBe("https://new.primerides.in");

    const behindNginxReq = new NextRequest("http://127.0.0.1:3000/admin/bookings", {
      headers: {
        "x-forwarded-host": "new.primerides.in",
        "x-forwarded-proto": "https",
      },
    });
    expect(resolveSafeRedirectUrl(behindNginxReq, "/admin/login").toString()).toBe(
      "https://new.primerides.in/admin/login"
    );

    const spoofedReq = new NextRequest("http://127.0.0.1:3000/admin", {
      headers: {
        "x-forwarded-host": "evil.example.com",
        "x-forwarded-proto": "https",
      },
    });
    const safeUrl = resolveSafeRedirectUrl(spoofedReq, "/admin/login").toString();
    expect(safeUrl).not.toContain("evil.example.com");
    expect(safeUrl).toBe("https://new.primerides.in/admin/login");
  });

  it("keeps Quick OTP login restricted to registered customers (404 when unregistered)", async () => {
    mocks.customerFindFirst.mockResolvedValue(null);
    const res = await sendOtpRoute(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/send", {
        method: "POST",
        body: JSON.stringify({ phone: "9876598765", purpose: "login", channel: "whatsapp" }),
      })
    );
    expect(res.status).toBe(404);
  });

  it("verifies first-time password login via signed pending cookie + OTP and sets is_verified=true permanently", async () => {
    // Missing pending verification cookie -> 401
    const unauthSend = await sendOtpRoute(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/send", {
        method: "POST",
        body: JSON.stringify({ purpose: "first_login_verify", channel: "whatsapp" }),
      })
    );
    expect(unauthSend.status).toBe(401);

    mocks.customerFindFirst.mockResolvedValue({
      id: 42,
      full_name: "Aarav Mehta",
      phone: "9876598765",
      email: null,
      avatar_url: null,
      is_verified: false,
    });
    mocks.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ messageId: "wamid.first_login_otp" }),
    });

    const pendingToken = createPendingVerifyToken({ customerId: 42, phone: "9876598765" });
    const sendRes = await sendOtpRoute(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/send", {
        method: "POST",
        headers: {
          cookie: `${PENDING_VERIFY_COOKIE_NAME}=${pendingToken}`,
        },
        body: JSON.stringify({ purpose: "first_login_verify", channel: "whatsapp" }),
      })
    );
    expect(sendRes.status).toBe(200);

    const sentWaBody = JSON.parse(mocks.fetch.mock.calls[0][1].body);
    const realOtp = sentWaBody.text.match(/\b(\d{6})\b/)![1];

    const verifyRes = await verifyOtpRoute(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        headers: {
          cookie: `${PENDING_VERIFY_COOKIE_NAME}=${pendingToken}`,
        },
        body: JSON.stringify({
          purpose: "first_login_verify",
          otp: realOtp,
        }),
      })
    );
    expect(verifyRes.status).toBe(200);
    const verifyJson = await verifyRes.json();
    expect(verifyJson.data.verified).toBe(true);
    expect(mocks.customerUpdate).toHaveBeenCalledWith({
      where: { id: 42 },
      data: { is_verified: true },
    });
    const setCookies = verifyRes.headers.get("set-cookie") || "";
    expect(setCookies).toContain("primerides_customer_token");
    expect(setCookies).toContain(`${PENDING_VERIFY_COOKIE_NAME}=;`);
  });
});
