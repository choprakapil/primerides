import React, { useEffect } from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Bell, CircleUserRound, Menu } from "lucide-react-native";
import { api, API_BASE_URL } from "../src/services/api";
import { useAuthStore } from "../src/stores/authStore";
import { useCmsStore } from "../src/stores/cmsStore";
import { PulsingDot, ScalePressable } from "./LuxuryMotion";

interface MobileTopHeaderProps {
  onOpenDrawer: () => void;
}

export default function MobileTopHeader({ onOpenDrawer }: MobileTopHeaderProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated } = useAuthStore();
  const { brandName, tagline, unreadNotifCount, setUnreadNotifCount } = useCmsStore();

  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadNotifCount(0);
      return;
    }
    api.customer
      .getNotifications()
      .then((res) => {
        if (res.success && res.data) {
          setUnreadNotifCount(res.data.unreadCount || 0);
        }
      })
      .catch(() => {});
  }, [isAuthenticated, setUnreadNotifCount]);

  const avatarUri = user?.avatarUrl
    ? user.avatarUrl.startsWith("http")
      ? user.avatarUrl
      : `${API_BASE_URL}${user.avatarUrl}`
    : null;

  return (
    <View style={[styles.topHeader, { paddingTop: insets.top + 8 }]}>
      <View style={styles.brandLockup}>
        <TouchableOpacity
          style={styles.menuBtn}
          onPress={onOpenDrawer}
          activeOpacity={0.8}
          accessibilityLabel="Open navigation menu"
        >
          <Menu size={19} color="#090e1a" />
        </TouchableOpacity>
        <View style={styles.logoFrame}>
          <Image
            source={require("../assets/images/pr-logo.png")}
            style={styles.logoImg}
            resizeMode="contain"
          />
        </View>
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.headerBrandName} numberOfLines={1}>
            {brandName || "Prime Rides"}
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {tagline || "Delhi NCR & Lucknow"}
          </Text>
        </View>
      </View>

      <View style={styles.headerActions}>
        <ScalePressable
          style={styles.bellIconBtn}
          onPress={() => router.push("/account/notifications" as any)}
          accessibilityLabel="Notifications"
          scaleTo={0.92}
        >
          <Bell size={18} color="#090e1a" />
          {unreadNotifCount > 0 ? (
            <View style={styles.bellBadge}>
              <PulsingDot color="#c59b27" size={9} />
            </View>
          ) : null}
        </ScalePressable>

        <ScalePressable
          style={styles.profileIconBtn}
          onPress={() =>
            router.push(isAuthenticated ? "/account/edit-profile" : ("/account/login" as any))
          }
          accessibilityLabel={isAuthenticated ? "Edit Profile" : "Sign In"}
          scaleTo={0.92}
        >
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.profileIconImg} />
          ) : (
            <CircleUserRound size={22} color={isAuthenticated ? "#e2b444" : "#ffffff"} />
          )}
          {isAuthenticated ? <View style={styles.profileOnlineDot} /> : null}
        </ScalePressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topHeader: {
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    paddingHorizontal: 16,
    paddingBottom: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandLockup: {
    flex: 1,
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginRight: 8,
  },
  menuBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
  },
  logoFrame: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#090e1a",
    borderWidth: 1.5,
    borderColor: "#c59b27",
    alignItems: "center",
    justifyContent: "center",
    padding: 4,
  },
  logoImg: {
    width: 26,
    height: 26,
  },
  headerBrandName: {
    fontSize: 15.5,
    fontWeight: "800",
    color: "#090e1a",
    letterSpacing: -0.2,
  },
  headerSub: {
    fontSize: 10,
    fontWeight: "600",
    color: "#64748b",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  bellIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  bellBadge: {
    position: "absolute",
    top: 6,
    right: 7,
  },
  profileIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#090e1a",
    borderWidth: 1.5,
    borderColor: "#c59b27",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  profileIconImg: {
    width: 35,
    height: 35,
    borderRadius: 18,
  },
  profileOnlineDot: {
    position: "absolute",
    bottom: -1,
    right: -1,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#16a34a",
    borderWidth: 1.5,
    borderColor: "#ffffff",
  },
});
