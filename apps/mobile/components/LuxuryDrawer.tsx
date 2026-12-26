import React, { useEffect, useRef } from "react";
import {
  Animated,
  Dimensions,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { API_BASE_URL } from "../src/services/api";
import { useAuthStore } from "../src/stores/authStore";
import { useCmsStore, openWhatsappChat } from "../src/stores/cmsStore";
import {
  X,
  CarFront,
  CalendarCheck2,
  CreditCard,
  ShieldCheck,
  Headphones,
  Crown,
  PhoneCall,
  MessageCircle,
  ChevronRight,
  Clock,
  Calendar,
  Pencil,
  UserRound,
  Bell,
} from "lucide-react-native";

const DRAWER_WIDTH = Math.min(315, Math.round(Dimensions.get("window").width * 0.82));

interface LuxuryDrawerProps {
  visible: boolean;
  onClose: () => void;
  onSelectPlanMode?: (mode: "all" | "daily" | "monthly") => void;
}

export default function LuxuryDrawer({
  visible,
  onClose,
  onSelectPlanMode,
}: LuxuryDrawerProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated } = useAuthStore();
  const { brandName, tagline, phoneRaw, whatsappDigits, weddingChauffeur } = useCmsStore();

  const slideX = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      slideX.setValue(-DRAWER_WIDTH);
      backdropOpacity.setValue(0);
      Animated.parallel([
        Animated.spring(slideX, {
          toValue: 0,
          tension: 75,
          friction: 11,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, slideX, backdropOpacity]);

  const closeWithAnim = (after?: () => void) => {
    Animated.parallel([
      Animated.timing(slideX, {
        toValue: -DRAWER_WIDTH,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onClose();
      if (after) after();
    });
  };

  const navigateTo = (href: string) => {
    closeWithAnim(() => router.push(href as any));
  };

  const menuItems = [
    {
      label: "All Luxury Fleet",
      sub: "Browse SUVs, Sedans & Hatchbacks",
      icon: CarFront,
      color: "#9a7514",
      bg: "#fffbeb",
      onPress: () =>
        closeWithAnim(() => {
          onSelectPlanMode?.("all");
        }),
    },
    {
      label: "Daily KM Plans",
      sub: "300 / 450 / 600 KM & Unlimited packages",
      icon: Clock,
      color: "#2563eb",
      bg: "#eff6ff",
      onPress: () =>
        closeWithAnim(() => {
          onSelectPlanMode?.("daily");
        }),
    },
    {
      label: "Monthly Subscriptions",
      sub: "1 to 60 months flexible plans",
      icon: Calendar,
      color: "#7c3aed",
      bg: "#f5f3ff",
      onPress: () =>
        closeWithAnim(() => {
          onSelectPlanMode?.("monthly");
        }),
    },
    {
      label: "My Rides & Invoices",
      sub: "Track active bookings, extend or cancel",
      icon: CalendarCheck2,
      color: "#059669",
      bg: "#ecfdf5",
      onPress: () => navigateTo("/(tabs)/bookings"),
    },
    {
      label: "Payments & Ledger",
      sub: "20% advance, Razorpay & refund status",
      icon: CreditCard,
      color: "#9a7514",
      bg: "#fffbeb",
      onPress: () => navigateTo(isAuthenticated ? "/account/payments" : "/account/login"),
    },
    {
      label: "KYC & Driving License",
      sub: "Instant upload for 15-min handover",
      icon: ShieldCheck,
      color: "#16a34a",
      bg: "#f0fdf4",
      onPress: () => navigateTo(isAuthenticated ? "/account/documents" : "/account/login"),
    },
    {
      label: "Notifications & Offers",
      sub: "Booking alerts, receipts & promo announcements",
      icon: Bell,
      color: "#c59b27",
      bg: "#fffbeb",
      onPress: () => navigateTo("/account/notifications"),
    },
    {
      label: "Hubs, FAQs & Policies",
      sub: "Quick FAQ answers, blogs & reviews",
      icon: Headphones,
      color: "#090e1a",
      bg: "#f1f5f9",
      onPress: () => navigateTo("/(tabs)/concierge"),
    },
  ];

  const avatarUri = user?.avatarUrl
    ? user.avatarUrl.startsWith("http")
      ? user.avatarUrl
      : `${API_BASE_URL}${user.avatarUrl}`
    : null;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={() => closeWithAnim()}>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable style={{ flex: 1 }} onPress={() => closeWithAnim()} />
        </Animated.View>

        <Animated.View
          style={[
            styles.drawerPanel,
            {
              width: DRAWER_WIDTH,
              paddingTop: insets.top + 14,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
              transform: [{ translateX: slideX }],
            },
          ]}
        >
          {/* Drawer Brand Header */}
          <View style={styles.brandHeader}>
            <View style={styles.brandRow}>
              <View style={styles.logoFrame}>
                <Image
                  source={require("../assets/images/pr-logo.png")}
                  style={styles.logoImg}
                  resizeMode="contain"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.brandTitle} numberOfLines={1}>
                  {brandName || "Prime Rides"}
                </Text>
                <Text style={styles.brandTag} numberOfLines={1}>
                  {tagline || "Luxury Mobility"}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={() => closeWithAnim()} style={styles.closeBtn}>
              <X size={18} color="#cbd5e1" />
            </TouchableOpacity>
          </View>

          {/* Member Card inside Drawer */}
          <TouchableOpacity
            style={styles.memberCard}
            activeOpacity={0.85}
            onPress={() =>
              navigateTo(isAuthenticated ? "/account/edit-profile" : "/account/login")
            }
          >
            <View style={styles.memberAvatar}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.memberAvatarImg} />
              ) : isAuthenticated && user ? (
                <Text style={styles.memberInitial}>
                  {String(user.fullName || "P").trim().charAt(0).toUpperCase() || "P"}
                </Text>
              ) : (
                <UserRound size={20} color="#e2b444" />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.memberName} numberOfLines={1}>
                {isAuthenticated && user ? user.fullName : "Sign In / Join"}
              </Text>
              <Text style={styles.memberSub} numberOfLines={1}>
                {isAuthenticated && user ? user.phone || "Edit Profile" : "Instant OTP login"}
              </Text>
            </View>
            <View style={styles.editBadge}>
              {isAuthenticated ? (
                <Pencil size={13} color="#090e1a" />
              ) : (
                <ChevronRight size={15} color="#090e1a" />
              )}
            </View>
          </TouchableOpacity>

          {/* Navigation Menu */}
          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
            <Text style={styles.menuSectionLabel}>QUICK NAVIGATION</Text>
            <View style={{ gap: 4 }}>
              {menuItems.map((item) => {
                const IconComp = item.icon;
                return (
                  <TouchableOpacity
                    key={item.label}
                    style={styles.navItem}
                    activeOpacity={0.75}
                    onPress={item.onPress}
                  >
                    <View style={[styles.navIconWrap, { backgroundColor: item.bg }]}>
                      <IconComp size={17} color={item.color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.navLabel}>{item.label}</Text>
                      <Text style={styles.navSub} numberOfLines={1}>
                        {item.sub}
                      </Text>
                    </View>
                    <ChevronRight size={15} color="#cbd5e1" />
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Wedding VIP Chauffeur Quick Link */}
            {weddingChauffeur?.enabled !== false && (
              <TouchableOpacity
                style={styles.vipCard}
                onPress={() =>
                  closeWithAnim(() =>
                    openWhatsappChat(
                      weddingChauffeur?.whatsappNumber || whatsappDigits,
                      weddingChauffeur?.whatsappMessage ||
                        "Hi PrimeRides, I want to inquire about Wedding & VIP Chauffeur cars."
                    )
                  )
                }
              >
                <Crown size={16} color="#e2b444" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.vipTitle}>Wedding &amp; VIP Chauffeur</Text>
                  <Text style={styles.vipSub}>Reserve decorated luxury cars with chauffeur</Text>
                </View>
                <ChevronRight size={15} color="#e2b444" />
              </TouchableOpacity>
            )}
          </ScrollView>

          {/* Footer 24/7 Support Strip */}
          <View style={styles.drawerFooter}>
            <TouchableOpacity
              style={styles.callBtn}
              onPress={() =>
                closeWithAnim(() => Linking.openURL(`tel:${phoneRaw}`).catch(() => {}))
              }
            >
              <PhoneCall size={14} color="#090e1a" />
              <Text style={styles.callBtnText}>Call Desk</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.waBtn}
              onPress={() =>
                closeWithAnim(() =>
                  openWhatsappChat(whatsappDigits, "Hi PrimeRides Concierge, I need assistance.")
                )
              }
            >
              <MessageCircle size={14} color="#ffffff" />
              <Text style={styles.waBtnText}>WhatsApp</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: "row" },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(9, 14, 26, 0.52)",
  },
  drawerPanel: {
    backgroundColor: "#ffffff",
    height: "100%",
    shadowColor: "#090e1a",
    shadowOffset: { width: 8, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 18,
    paddingHorizontal: 14,
  },
  brandHeader: {
    backgroundColor: "#090e1a",
    borderRadius: 18,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  logoFrame: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#152136",
    borderWidth: 1.5,
    borderColor: "#c59b27",
    alignItems: "center",
    justifyContent: "center",
  },
  logoImg: { width: 26, height: 26 },
  brandTitle: { color: "#ffffff", fontSize: 15, fontWeight: "800" },
  brandTag: { color: "#e2b444", fontSize: 10, fontWeight: "700" },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  memberCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.4)",
    borderRadius: 16,
    padding: 11,
    marginBottom: 14,
  },
  memberAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#090e1a",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  memberAvatarImg: { width: 42, height: 42 },
  memberInitial: { color: "#e2b444", fontSize: 17, fontWeight: "800" },
  memberName: { color: "#090e1a", fontSize: 13.5, fontWeight: "800" },
  memberSub: { color: "#64748b", fontSize: 11, fontWeight: "600", marginTop: 1 },
  editBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#e2b444",
    alignItems: "center",
    justifyContent: "center",
  },
  menuSectionLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#94a3b8",
    letterSpacing: 1,
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 12,
  },
  navIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  navLabel: { color: "#090e1a", fontSize: 13.5, fontWeight: "700" },
  navSub: { color: "#64748b", fontSize: 11, marginTop: 1 },
  vipCard: {
    marginTop: 12,
    backgroundColor: "#090e1a",
    borderRadius: 14,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.4)",
  },
  vipTitle: { color: "#ffffff", fontSize: 12.5, fontWeight: "800" },
  vipSub: { color: "#cbd5e1", fontSize: 10.5, marginTop: 1 },
  drawerFooter: {
    flexDirection: "row",
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
  },
  callBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#e2b444",
    paddingVertical: 11,
    borderRadius: 12,
  },
  callBtnText: { color: "#090e1a", fontSize: 12.5, fontWeight: "800" },
  waBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#16a34a",
    paddingVertical: 11,
    borderRadius: 12,
  },
  waBtnText: { color: "#ffffff", fontSize: 12.5, fontWeight: "800" },
});
