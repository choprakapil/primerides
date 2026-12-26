import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  ScrollView,
  Linking,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuthStore } from "../../src/stores/authStore";
import { useCmsStore, openWhatsappChat } from "../../src/stores/cmsStore";
import { api, API_BASE_URL } from "../../src/services/api";
import {
  Phone,
  Mail,
  ShieldCheck,
  LogOut,
  ChevronRight,
  CreditCard,
  FileText,
  Receipt,
  Trash2,
  MessageCircle,
  Bell,
  Pencil,
} from "lucide-react-native";

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated, logout, deleteAccount } = useAuthStore();
  const whatsappDigits = useCmsStore((s) => s.whatsappDigits);
  const [isDeleting, setIsDeleting] = useState(false);
  const [notifChannel, setNotifChannel] = useState<"whatsapp" | "sms" | "both">("both");
  const [savingChannel, setSavingChannel] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    api.customer
      .getPreferences()
      .then((res) => {
        if (res.success && res.data?.notificationChannel) {
          setNotifChannel(res.data.notificationChannel);
        }
      })
      .catch(() => {});
  }, [isAuthenticated]);

  const handleSelectChannel = async (next: "whatsapp" | "sms" | "both") => {
    setNotifChannel(next);
    setSavingChannel(true);
    const res = await api.customer.updatePreferences(next);
    setSavingChannel(false);
    if (!res.success) {
      Alert.alert("Update Failed", res.error || "Could not update notification preference.");
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace("/(tabs)" as any);
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      "Delete Account",
      "Are you sure you want to permanently delete your PrimeRides account? This revokes active sessions and removes your profile.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete My Account",
          style: "destructive",
          onPress: async () => {
            setIsDeleting(true);
            const success = await deleteAccount();
            setIsDeleting(false);
            if (success) {
              Alert.alert(
                "Account Deleted",
                "Your account has been removed.",
                [{ text: "OK", onPress: () => router.replace("/(tabs)" as any) }]
              );
            } else {
              Alert.alert("Error", "Could not delete account right now.");
            }
          },
        },
      ]
    );
  };

  const Header = (
    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      <View>
        <Text style={styles.headerEyebrow}>MEMBER PORTAL</Text>
        <Text style={styles.headerTitle}>My Account</Text>
      </View>
      <TouchableOpacity
        style={styles.waPill}
        onPress={() => openWhatsappChat(whatsappDigits, "Hi PrimeRides Support")}
      >
        <MessageCircle size={14} color="#ffffff" />
        <Text style={styles.waPillText}>Support</Text>
      </TouchableOpacity>
    </View>
  );

  if (!isAuthenticated || !user) {
    return (
      <View style={styles.container}>
        {Header}
        <View style={styles.centerContainer}>
          <View style={styles.guestLogoWrap}>
            <Image
              source={require("../../assets/images/pr-logo.png")}
              style={styles.guestLogoImg}
              resizeMode="contain"
            />
          </View>
          <Text style={styles.title}>Sign in to PrimeRides</Text>
          <Text style={styles.subTitle}>
            Instant mobile OTP sign in to manage trips, upload KYC documents, and pay via Razorpay / UPI.
          </Text>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => router.push("/account/login" as any)}
          >
            <Text style={styles.primaryBtnText}>Sign In / Create Account</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {Header}
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Member Card */}
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            {user.avatarUrl ? (
              <Image
                source={{
                  uri: user.avatarUrl.startsWith("http")
                    ? user.avatarUrl
                    : `${API_BASE_URL}${user.avatarUrl}`,
                }}
                style={{ width: 56, height: 56, borderRadius: 28 }}
              />
            ) : (
              <Text style={styles.avatarText}>
                {String(user.fullName || "P").trim().charAt(0).toUpperCase() || "P"}
              </Text>
            )}
          </View>
          <View style={styles.userInfo}>
            <Text style={styles.name}>{user.fullName || "PrimeRides Member"}</Text>
            <View style={styles.verifiedBadge}>
              <ShieldCheck size={13} color="#16a34a" />
              <Text style={styles.verifiedText}>Verified Prime Member</Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.editProfilePill}
            onPress={() => router.push("/account/edit-profile" as any)}
          >
            <Pencil size={12} color="#090e1a" />
            <Text style={styles.editProfilePillText}>Edit</Text>
          </TouchableOpacity>
        </View>

        {/* Quick Navigation */}
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.menuRow}
            onPress={() => router.push("/account/edit-profile" as any)}
          >
            <View style={[styles.menuIconWrap, { backgroundColor: "#fffbeb" }]}>
              <Pencil size={18} color="#9a7514" />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>Edit Profile &amp; Security</Text>
              <Text style={styles.menuSub}>Update name, email, photo &amp; password</Text>
            </View>
            <ChevronRight size={17} color="#94a3b8" />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.menuRow, styles.rowBorder]}
            onPress={() => router.push("/account/payments" as any)}
          >
            <View style={[styles.menuIconWrap, { backgroundColor: "#fffbeb" }]}>
              <CreditCard size={18} color="#9a7514" />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>Payments &amp; Ledger</Text>
              <Text style={styles.menuSub}>20% advance, full payments &amp; receipts</Text>
            </View>
            <ChevronRight size={17} color="#94a3b8" />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.menuRow, styles.rowBorder]}
            onPress={() => router.push("/account/documents" as any)}
          >
            <View style={[styles.menuIconWrap, { backgroundColor: "#f0fdf4" }]}>
              <FileText size={18} color="#16a34a" />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>Identity Documents &amp; KYC</Text>
              <Text style={styles.menuSub}>Driving License, Aadhaar &amp; verification</Text>
            </View>
            <ChevronRight size={17} color="#94a3b8" />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.menuRow, styles.rowBorder]}
            onPress={() => router.push("/(tabs)/bookings" as any)}
          >
            <View style={[styles.menuIconWrap, { backgroundColor: "#eff6ff" }]}>
              <Receipt size={18} color="#2563eb" />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>My Reservations</Text>
              <Text style={styles.menuSub}>Active bookings, extensions &amp; dates</Text>
            </View>
            <ChevronRight size={17} color="#94a3b8" />
          </TouchableOpacity>
        </View>

        {/* Preferred Alert Channel */}
        <View style={styles.card}>
          <View style={styles.channelHeaderRow}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Bell size={15} color="#9a7514" />
              <Text style={styles.menuTitle}>Alert &amp; OTP Delivery Channel</Text>
            </View>
            {savingChannel ? <ActivityIndicator size="small" color="#c59b27" /> : null}
          </View>
          <View style={styles.channelPills}>
            {([
              { id: "whatsapp", label: "WhatsApp" },
              { id: "sms", label: "SMS" },
              { id: "both", label: "Both" },
            ] as const).map((opt) => {
              const active = notifChannel === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  onPress={() => handleSelectChannel(opt.id)}
                  style={[styles.channelPill, active && styles.channelPillActive]}
                >
                  <Text style={[styles.channelPillText, active && styles.channelPillTextActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Contact Info */}
        <View style={styles.card}>
          <View style={styles.infoRow}>
            <Phone size={16} color="#9a7514" />
            <View style={styles.infoContent}>
              <Text style={styles.infoLabel}>Mobile Number</Text>
              <Text style={styles.infoValue}>{user.phone}</Text>
            </View>
          </View>

          {user.email ? (
            <View style={[styles.infoRow, styles.rowBorder]}>
              <Mail size={16} color="#9a7514" />
              <View style={styles.infoContent}>
                <Text style={styles.infoLabel}>Email Address</Text>
                <Text style={styles.infoValue}>{user.email}</Text>
              </View>
            </View>
          ) : null}
        </View>

        <View style={styles.actionButtons}>
          <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
            <LogOut size={16} color="#dc2626" style={{ marginRight: 8 }} />
            <Text style={styles.logoutBtnText}>Sign Out</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={handleDeleteAccount}
            disabled={isDeleting}
          >
            {isDeleting ? (
              <ActivityIndicator size="small" color="#64748b" />
            ) : (
              <>
                <Trash2 size={13} color="#64748b" style={{ marginRight: 6 }} />
                <Text style={styles.deleteBtnText}>Delete Account</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  header: {
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    paddingHorizontal: 18,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerEyebrow: {
    fontSize: 10,
    fontWeight: "800",
    color: "#9a7514",
    letterSpacing: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#090e1a",
  },
  waPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#16a34a",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  waPillText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "700",
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 112,
  },
  centerContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 26,
  },
  guestLogoWrap: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: "#090e1a",
    borderWidth: 2,
    borderColor: "#c59b27",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  guestLogoImg: {
    width: 58,
    height: 58,
  },
  title: {
    color: "#090e1a",
    fontSize: 19,
    fontWeight: "800",
  },
  subTitle: {
    color: "#64748b",
    fontSize: 13,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 22,
    maxWidth: 280,
    lineHeight: 19,
  },
  primaryBtn: {
    backgroundColor: "#e2b444",
    paddingHorizontal: 26,
    paddingVertical: 13,
    borderRadius: 12,
  },
  primaryBtnText: {
    color: "#090e1a",
    fontSize: 13.5,
    fontWeight: "800",
  },
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#090e1a",
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#e2b444",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  avatarText: {
    color: "#090e1a",
    fontSize: 22,
    fontWeight: "800",
  },
  userInfo: {
    flex: 1,
  },
  name: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "800",
  },
  verifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 4,
  },
  verifiedText: {
    color: "#4ade80",
    fontSize: 11.5,
    fontWeight: "700",
  },
  editProfilePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#e2b444",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  editProfilePillText: {
    color: "#090e1a",
    fontSize: 12,
    fontWeight: "800",
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 14,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
  },
  menuIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  menuContent: {
    flex: 1,
  },
  menuTitle: {
    color: "#090e1a",
    fontSize: 13.5,
    fontWeight: "700",
  },
  menuSub: {
    color: "#64748b",
    fontSize: 11,
    marginTop: 2,
  },
  channelHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 14,
    paddingBottom: 10,
  },
  channelPills: {
    flexDirection: "row",
    gap: 8,
    paddingBottom: 14,
  },
  channelPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    alignItems: "center",
  },
  channelPillActive: {
    backgroundColor: "#090e1a",
    borderColor: "#090e1a",
  },
  channelPillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  channelPillTextActive: {
    color: "#ffffff",
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
  },
  infoContent: {
    marginLeft: 12,
  },
  infoLabel: {
    color: "#64748b",
    fontSize: 10.5,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  infoValue: {
    color: "#090e1a",
    fontSize: 13.5,
    fontWeight: "700",
    marginTop: 2,
  },
  actionButtons: {
    gap: 10,
    marginTop: 4,
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
    paddingVertical: 13,
    borderRadius: 14,
  },
  logoutBtnText: {
    color: "#dc2626",
    fontSize: 13.5,
    fontWeight: "800",
  },
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
  },
  deleteBtnText: {
    color: "#64748b",
    fontSize: 12,
    fontWeight: "600",
  },
});
