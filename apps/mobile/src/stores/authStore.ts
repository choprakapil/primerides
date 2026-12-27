import { Platform } from "react-native";
import { create } from "zustand";
import { CustomerUser } from "../types";
import { api, clearTokens, getStoredRefreshToken, setOnUnauthorizedHandler } from "../services/api";

async function syncDevicePushToken() {
  try {
    const Notifications = await import("expo-notifications").catch(() => null);
    if (!Notifications) return;

    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "PrimeRides Alerts",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#c59b27",
      }).catch(() => {});
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== "granted") return;

    const ConstantsMod = await import("expo-constants").catch(() => null);
    const projectId =
      ConstantsMod?.default?.expoConfig?.extra?.eas?.projectId ??
      ConstantsMod?.default?.easConfig?.projectId;

    const tokenData = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    ).catch(() => null);

    if (tokenData?.data) {
      await api.devices.registerDeviceToken({
        deviceType: Platform.OS,
        fcmToken: tokenData.data,
      });
    }
  } catch (err) {
    // Non-blocking in Expo Go SDK 53+ or simulator environments
    console.log("Device token sync skipped:", err);
  }
}

function normalizeCustomerUser(raw: any): CustomerUser | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw.customer && typeof raw.customer === "object" ? raw.customer : raw;
  return {
    id: Number(c.id || 0),
    fullName: String(c.fullName || c.full_name || "PrimeRides Member").trim(),
    phone: String(c.phone || ""),
    email: c.email ?? null,
    avatarUrl: c.avatarUrl ?? c.avatar_url ?? null,
  };
}

interface AuthState {
  user: CustomerUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;

  login: (identifier: string, pass: string) => Promise<boolean>;
  sendLoginOtp: (phone: string, channel?: "whatsapp" | "sms") => Promise<{ ok: boolean; message?: string; accountExists?: boolean }>;
  verifyLoginOtp: (phone: string, otp: string, fullName?: string) => Promise<boolean>;
  register: (fullName: string, phone: string, pass: string, email?: string) => Promise<boolean>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<boolean>;
  restoreSession: () => Promise<boolean>;
  updateUser: (partial: Partial<CustomerUser>) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  error: null,

  async login(identifier: string, pass: string) {
    set({ isLoading: true, error: null });
    try {
      const res = await api.auth.login({ identifier, password: pass });

      if (res.success && res.data) {
        set({
          user: normalizeCustomerUser(res.data),
          isAuthenticated: true,
          error: null,
        });
        syncDevicePushToken().catch(() => {});
        return true;
      } else {
        set({
          user: null,
          isAuthenticated: false,
          error: res.error || "Invalid phone/email or password.",
        });
        return false;
      }
    } catch (err: any) {
      set({
        user: null,
        isAuthenticated: false,
        error: err?.message || "Network error during login.",
      });
      return false;
    } finally {
      set({ isLoading: false });
    }
  },

  async sendLoginOtp(phone: string, channel: "whatsapp" | "sms" = "whatsapp") {
    set({ isLoading: true, error: null });
    try {
      const res = await api.auth.sendOtp({ phone, purpose: "login", channel });
      set({ error: res.success ? null : res.error || "Failed to send OTP." });
      return {
        ok: Boolean(res.success),
        message: res.message,
        accountExists: res.data?.accountExists,
      };
    } catch (err: any) {
      set({ error: err?.message || "Failed to send OTP." });
      return { ok: false, message: err?.message };
    } finally {
      set({ isLoading: false });
    }
  },

  async verifyLoginOtp(phone: string, otp: string, fullName?: string) {
    set({ isLoading: true, error: null });
    try {
      const res = await api.auth.verifyOtp({ phone, otp, purpose: "login", fullName });
      if (res.success && res.data?.customer) {
        set({
          user: normalizeCustomerUser(res.data),
          isAuthenticated: true,
          error: null,
        });
        syncDevicePushToken().catch(() => {});
        return true;
      }
      set({
        user: null,
        isAuthenticated: false,
        error: res.error || "Invalid or expired OTP.",
      });
      return false;
    } catch (err: any) {
      set({
        user: null,
        isAuthenticated: false,
        error: err?.message || "Failed to verify OTP.",
      });
      return false;
    } finally {
      set({ isLoading: false });
    }
  },

  updateUser(partial) {
    const current = get().user;
    if (!current) return;
    set({ user: { ...current, ...partial } });
  },

  async register(fullName: string, phone: string, pass: string, email?: string) {
    set({ isLoading: true, error: null });
    try {
      const res = await api.auth.register({
        fullName,
        phone,
        password: pass,
        email: email || undefined,
      });

      if (res.success) {
        if (res.data?.requiresOtpVerification) {
          set({ error: null });
          return true;
        }
        return await get().login(phone, pass);
      } else {
        set({
          error: res.error || (res.errors ? Object.values(res.errors).flat().join(", ") : "Registration failed"),
        });
        return false;
      }
    } catch (err: any) {
      set({ error: err?.message || "Registration failed." });
      return false;
    } finally {
      set({ isLoading: false });
    }
  },

  async logout() {
    try {
      await api.auth.logout();
    } finally {
      set({
        user: null,
        isAuthenticated: false,
        isLoading: false,
        error: null,
      });
    }
  },

  async deleteAccount() {
    set({ isLoading: true });
    try {
      const res = await api.auth.deleteAccount();
      if (res.success) {
        set({
          user: null,
          isAuthenticated: false,
          error: null,
        });
        return true;
      } else {
        set({
          error: res.error || "Failed to delete account.",
        });
        return false;
      }
    } catch (err: any) {
      set({ error: err?.message || "Failed to delete account." });
      return false;
    } finally {
      set({ isLoading: false });
    }
  },

  async restoreSession() {
    set({ isLoading: true });
    try {
      const refreshToken = await getStoredRefreshToken();
      if (!refreshToken) {
        set({ user: null, isAuthenticated: false, isLoading: false });
        return false;
      }

      // Profile call triggers automatic silent refresh if access token in memory is empty
      const res = await api.auth.me();
      const restoredUser = res.success && res.data ? normalizeCustomerUser(res.data) : null;
      if (restoredUser && restoredUser.id) {
        set({
          user: restoredUser,
          isAuthenticated: true,
          isLoading: false,
        });
        syncDevicePushToken().catch(() => {});
        return true;
      } else {
        await clearTokens();
        set({ user: null, isAuthenticated: false, isLoading: false });
        return false;
      }
    } catch {
      await clearTokens();
      set({ user: null, isAuthenticated: false, isLoading: false });
      return false;
    }
  },
}));

setOnUnauthorizedHandler(() => {
  useAuthStore.setState({
    user: null,
    isAuthenticated: false,
    isLoading: false,
  });
});
