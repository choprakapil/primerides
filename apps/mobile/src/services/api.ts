import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { ApiResponse, AuthTokens, Booking, Car, Category, CustomerUser, FaqItem, IdentityDocument, Location, PaymentLedgerData } from "../types";

// Auto-detect local backend IP depending on platform, with live production fallback
const PROD_FALLBACK_URL = "https://new.primerides.in";
const DEFAULT_HOST = Platform.OS === "android" ? "http://10.0.2.2:3000" : "http://localhost:3000";
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? DEFAULT_HOST : PROD_FALLBACK_URL);

const REFRESH_TOKEN_KEY = "primerides_mobile_refresh_token";

// In-memory access token storage
let inMemoryAccessToken: string | null = null;
let isRefreshing = false;
let refreshSubscribers: ((token: string | null) => void)[] = [];

export function setAccessToken(token: string | null) {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export async function saveRefreshToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
}

export async function getStoredRefreshToken(): Promise<string | null> {
  return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

export async function clearTokens(): Promise<void> {
  inMemoryAccessToken = null;
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY).catch(() => {});
}

function onRefreshed(token: string | null) {
  refreshSubscribers.forEach((callback) => callback(token));
  refreshSubscribers = [];
}

/**
 * Core HTTP Request Wrapper matching PrimeRides API Envelope.
 * Automatically performs silent refresh on 401 Unauthorized before failing.
 */
export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {},
  retry = true
): Promise<ApiResponse<T>> {
  const url = `${API_BASE_URL}${endpoint}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    "x-client-platform": Platform.OS,
    ...(options.headers as Record<string, string>),
  };

  if (inMemoryAccessToken) {
    headers["Authorization"] = `Bearer ${inMemoryAccessToken}`;
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers,
    });

    // Handle 401: Attempt silent refresh once
    if (res.status === 401 && retry) {
      if (!isRefreshing) {
        isRefreshing = true;
        const storedRefreshToken = await getStoredRefreshToken();

        if (storedRefreshToken) {
          try {
            const refreshRes = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ refreshToken: storedRefreshToken }),
            });

            const refreshJson: ApiResponse<AuthTokens> = await refreshRes.json();
            if (refreshRes.ok && refreshJson.success && refreshJson.data) {
              const newAccessToken = refreshJson.data.accessToken;
              const newRefreshToken = refreshJson.data.refreshToken;

              setAccessToken(newAccessToken);
              if (newRefreshToken) {
                await saveRefreshToken(newRefreshToken);
              }

              isRefreshing = false;
              onRefreshed(newAccessToken);

              // Retry original request with new access token
              headers["Authorization"] = `Bearer ${newAccessToken}`;
              const retryRes = await fetch(url, { ...options, headers });
              return await retryRes.json();
            }
          } catch (refreshErr) {
            console.warn("Silent token refresh failed:", refreshErr);
          }
        }

        // Refresh failed: notify waiting requests cleanly and clear session
        isRefreshing = false;
        onRefreshed(null);
        await clearTokens();
        return {
          success: false,
          error: "Session expired. Please sign in again.",
        };
      } else {
        // Wait for active refresh to complete
        return new Promise((resolve) => {
          refreshSubscribers.push(async (newToken) => {
            if (!newToken) {
              resolve({
                success: false,
                error: "Session expired. Please sign in again.",
              });
              return;
            }
            headers["Authorization"] = `Bearer ${newToken}`;
            const retryRes = await fetch(url, { ...options, headers });
            resolve(await retryRes.json());
          });
        });
      }
    }

    const json: ApiResponse<T> = await res.json();
    return json;
  } catch (err: any) {
    return {
      success: false,
      error: err.message || "Network request failed. Please check your connection.",
    };
  }
}

// Typed PrimeRides API Client
export const api = {
  auth: {
    async register(data: { fullName: string; phone: string; password: string; email?: string }) {
      const res = await apiRequest<any>("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify(data),
      }, false);

      return res;
    },

    async login(data: { identifier: string; password: string }) {
      const res = await apiRequest<{
        accessToken: string;
        refreshToken: string;
        customer: CustomerUser;
      }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify(data),
      }, false);

      if (res.success && res.data) {
        setAccessToken(res.data.accessToken);
        await saveRefreshToken(res.data.refreshToken);
      }

      return res;
    },

    async sendOtp(data: { phone: string; purpose?: "login" | "register" | "reset_password"; channel?: "whatsapp" | "sms" }) {
      return await apiRequest<{
        sent: boolean;
        accountExists?: boolean;
        channelUsed?: string;
        expiresInSeconds?: number;
      }>("/api/v1/auth/otp/send", {
        method: "POST",
        body: JSON.stringify({
          phone: data.phone,
          purpose: data.purpose || "login",
          channel: data.channel || "whatsapp",
        }),
      }, false);
    },

    async verifyOtp(data: { phone: string; otp: string; purpose?: "login" | "register" | "reset_password"; fullName?: string; newPassword?: string }) {
      const res = await apiRequest<{
        accessToken?: string;
        refreshToken?: string;
        createdNewAccount?: boolean;
        customer?: CustomerUser;
      }>("/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          phone: data.phone,
          otp: data.otp,
          purpose: data.purpose || "login",
          fullName: data.fullName,
          newPassword: data.newPassword,
        }),
      }, false);

      if (res.success && res.data?.accessToken && res.data?.refreshToken) {
        setAccessToken(res.data.accessToken);
        await saveRefreshToken(res.data.refreshToken);
      }

      return res;
    },

    async me() {
      return await apiRequest<CustomerUser>("/api/v1/auth/me");
    },

    async updateProfile(data: {
      fullName?: string;
      email?: string | null;
      currentPassword?: string;
      newPassword?: string;
    }) {
      return await apiRequest<{ customer: CustomerUser }>("/api/v1/auth/me", {
        method: "PATCH",
        body: JSON.stringify(data),
      });
    },

    async logout() {
      const storedRefreshToken = await getStoredRefreshToken();
      if (storedRefreshToken) {
        await apiRequest("/api/v1/auth/logout", {
          method: "POST",
          body: JSON.stringify({ refreshToken: storedRefreshToken }),
        }).catch(() => {});
      }
      await clearTokens();
    },

    async deleteAccount() {
      const res = await apiRequest<{ deleted: boolean }>("/api/v1/auth/delete-account", {
        method: "POST",
      });
      if (res.success) {
        await clearTokens();
      }
      return res;
    },
  },

  locations: {
    async getLocations(): Promise<ApiResponse<Location[]>> {
      const res = await apiRequest<any>("/api/v1/locations");
      if (res.success && res.data) {
        const list = Array.isArray(res.data) ? res.data : res.data.locations || [];
        return { ...res, data: list };
      }
      return res;
    },
  },

  cms: {
    async getSettings() {
      return await apiRequest<any>(`/api/v1/cms/settings?platform=${encodeURIComponent(Platform.OS)}`);
    },
    async getFaqs(): Promise<ApiResponse<FaqItem[]>> {
      return await apiRequest<FaqItem[]>("/api/v1/cms/faqs");
    },
    async getBlogs(): Promise<ApiResponse<any[]>> {
      return await apiRequest<any[]>("/api/v1/cms/blogs");
    },
    async getTestimonials(): Promise<ApiResponse<any>> {
      return await apiRequest<any>("/api/v1/cms/testimonials");
    },
  },

  categories: {
    async getCategories(): Promise<ApiResponse<Category[]>> {
      const res = await apiRequest<any>("/api/v1/categories");
      if (res.success && res.data) {
        const list = Array.isArray(res.data) ? res.data : res.data.categories || [];
        return { ...res, data: list };
      }
      return res;
    },
  },

  coupons: {
    async validate(data: { code: string; amount: number; customerId?: number; phone?: string }) {
      return await apiRequest<{
        code: string;
        discountAmount: number;
        netPayableAmount: number;
      }>("/api/v1/coupons/validate", {
        method: "POST",
        body: JSON.stringify({ ...data, platform: Platform.OS }),
      });
    },
  },

  fleet: {
    async getCars(params?: {
      categoryId?: number;
      featuredOnly?: boolean;
      search?: string;
      location_id?: number;
      startDate?: string;
      endDate?: string;
    }): Promise<ApiResponse<Car[]>> {
      let qs = "";
      if (params) {
        const query = new URLSearchParams();
        if (params.categoryId) query.append("categoryId", String(params.categoryId));
        if (params.featuredOnly) query.append("featured", "true");
        if (params.search) query.append("search", params.search);
        if (params.location_id) query.append("location_id", String(params.location_id));
        if (params.startDate) query.append("startDate", params.startDate);
        if (params.endDate) query.append("endDate", params.endDate);
        qs = `?${query.toString()}`;
      }
      const res = await apiRequest<any>(`/api/v1/cars${qs}`);
      if (res.success && res.data) {
        const list = Array.isArray(res.data) ? res.data : res.data.cars || [];
        return { ...res, data: list };
      }
      return res;
    },

    async getCarBySlug(slug: string) {
      return await apiRequest<Car>(`/api/v1/cars/${slug}`);
    },
  },

  bookings: {
    async getMyBookings(): Promise<ApiResponse<Booking[]>> {
      const res = await apiRequest<any>("/api/v1/bookings");
      if (res.success && res.data) {
        const list = Array.isArray(res.data) ? res.data : res.data.bookings || [];
        return { ...res, data: list };
      }
      return res;
    },

    async createBooking(data: {
      carId: number;
      rentalPlanId?: number;
      locationId?: number;
      startDate: string;
      endDate: string;
      pickupLocation?: string;
      dropLocation?: string;
      withChauffeur?: boolean;
      couponCode?: string;
    }) {
      return await apiRequest<Booking>("/api/v1/bookings", {
        method: "POST",
        body: JSON.stringify({ ...data, platform: Platform.OS }),
      });
    },

    async extendBooking(bookingId: number, newEndDate: string, reason?: string) {
      return await apiRequest<Booking>(`/api/v1/bookings/${bookingId}/extend`, {
        method: "POST",
        body: JSON.stringify({ newEndDate, reason }),
      });
    },

    async cancelBooking(bookingId: number, reason?: string) {
      return await apiRequest<any>(`/api/v1/bookings/${bookingId}`, {
        method: "DELETE",
        body: JSON.stringify({ reason }),
      });
    },

    async getInvoiceJson(bookingId: number) {
      return await apiRequest<any>(`/api/v1/bookings/${bookingId}/invoice?format=json`);
    },
  },

  contact: {
    async submitInquiry(data: {
      name: string;
      phone: string;
      email?: string;
      carType?: string;
      pickupCity?: string;
      message?: string;
    }) {
      return await apiRequest<any>("/api/v1/contact", {
        method: "POST",
        body: JSON.stringify(data),
      }, false);
    },
  },

  customer: {
    async getPreferences() {
      return await apiRequest<{
        notificationChannel: "whatsapp" | "sms" | "both";
        allowCustomerChannelChoice: boolean;
        defaultChannel: "whatsapp" | "sms" | "both";
        savedAddresses?: { id: string; label: string; address: string; city?: string }[];
      }>("/api/v1/customer/preferences");
    },

    async updatePreferences(channel: "whatsapp" | "sms" | "both") {
      return await apiRequest<{ notificationChannel: "whatsapp" | "sms" | "both" }>(
        "/api/v1/customer/preferences",
        {
          method: "PUT",
          body: JSON.stringify({ notificationChannel: channel }),
        }
      );
    },

    async saveAddresses(savedAddresses: { id?: string; label: string; address: string; city?: string }[]) {
      return await apiRequest<{ savedAddresses: { id: string; label: string; address: string; city?: string }[] }>(
        "/api/v1/customer/preferences",
        {
          method: "PUT",
          body: JSON.stringify({ savedAddresses }),
        }
      );
    },

    async getNotifications() {
      return await apiRequest<{
        items: {
          id: string;
          title: string;
          body: string;
          category: string;
          route?: string;
          createdAt: string;
          read?: boolean;
        }[];
        unreadCount: number;
      }>("/api/v1/customer/notifications");
    },

    async markNotificationsRead(id?: string) {
      return await apiRequest<{ readAll: boolean; id?: string | null }>("/api/v1/customer/notifications", {
        method: "PATCH",
        body: JSON.stringify(id ? { id } : { readAll: true }),
      });
    },

    async uploadAvatar(data: { fileBase64: string; fileName?: string; mimeType?: string }): Promise<ApiResponse<{ avatarUrl: string }>> {
      return await apiRequest<{ avatarUrl: string }>("/api/v1/customer/avatar", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },

    async removeAvatar() {
      return await apiRequest<{ avatarUrl: null }>("/api/v1/customer/avatar", {
        method: "DELETE",
      });
    },
  },

  documents: {
    async getMyDocuments() {
      return await apiRequest<IdentityDocument[]>("/api/v1/customer/documents");
    },

    async uploadDocument(data: { type: string; fileBase64: string; fileName?: string; mimeType?: string }) {
      return await apiRequest<IdentityDocument>("/api/v1/customer/documents", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },
  },

  payments: {
    async getMyPayments() {
      return await apiRequest<PaymentLedgerData>("/api/v1/customer/payments");
    },

    async submitPayment(data: {
      bookingId: number;
      paymentMethod: string;
      paymentOption?: "advance" | "full";
      transactionRef?: string;
      amount?: number;
      notes?: string;
    }) {
      return await apiRequest("/api/v1/customer/payments", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },

    async createRazorpayOrder(data: { bookingId: number; paymentOption: "advance" | "full" }) {
      return await apiRequest<{
        orderId: string;
        amount: number;
        amountInRupees: number;
        currency: string;
        keyId: string;
        isMock: boolean;
        checkoutToken?: string;
        checkoutUrl?: string;
      }>("/api/v1/payments/create-order", {
        method: "POST",
        body: JSON.stringify({ ...data, currency: "INR" }),
      });
    },
  },

  devices: {
    async registerDeviceToken(data: { deviceType: string; fcmToken: string }) {
      return await apiRequest<{ registered: boolean }>("/api/v1/customer/device", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },
  },
};

