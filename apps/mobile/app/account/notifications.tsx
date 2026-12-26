import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { api } from "../../src/services/api";
import { useAuthStore } from "../../src/stores/authStore";
import { useCmsStore } from "../../src/stores/cmsStore";
import { safeBack } from "../../src/utils/navigation";
import { formatIstDate } from "../../src/utils/dates";
import {
  Bell,
  ChevronLeft,
  CalendarCheck2,
  CreditCard,
  ShieldCheck,
  Sparkles,
  CheckCheck,
} from "lucide-react-native";

interface NotifItem {
  id: string;
  title: string;
  body: string;
  category: string;
  route?: string;
  createdAt: string;
  read?: boolean;
}

export default function MobileNotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuthStore();
  const setUnreadNotifCount = useCmsStore((s) => s.setUnreadNotifCount);

  const [items, setItems] = useState<NotifItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadInbox = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const res = await api.customer.getNotifications();
      if (res.success && res.data) {
        setItems(res.data.items || []);
        setUnreadNotifCount(res.data.unreadCount || 0);
      }
    } catch {
      // Graceful fallback
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAuthenticated, setUnreadNotifCount]);

  useFocusEffect(
    useCallback(() => {
      loadInbox();
    }, [loadInbox])
  );

  const handleMarkAllRead = async () => {
    await api.customer.markNotificationsRead();
    setItems((prev) => prev.map((i) => ({ ...i, read: true })));
    setUnreadNotifCount(0);
  };

  const getCategoryMeta = (cat: string) => {
    switch (cat) {
      case "payment":
      case "refund":
        return { icon: CreditCard, bg: "#fffbeb", color: "#9a7514" };
      case "kyc":
        return { icon: ShieldCheck, bg: "#f0fdf4", color: "#16a34a" };
      case "promo":
        return { icon: Sparkles, bg: "#eff6ff", color: "#2563eb" };
      default:
        return { icon: CalendarCheck2, bg: "#f1f5f9", color: "#090e1a" };
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={() => safeBack(router)} style={styles.backBtn}>
          <ChevronLeft size={20} color="#090e1a" />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
        <Text style={styles.topTitle}>Notifications</Text>
        {isAuthenticated && items.length > 0 ? (
          <TouchableOpacity onPress={handleMarkAllRead} style={styles.readAllBtn}>
            <CheckCheck size={14} color="#9a7514" />
            <Text style={styles.readAllText}>Read All</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 72 }} />
        )}
      </View>

      {!isAuthenticated ? (
        <View style={styles.centerBox}>
          <View style={styles.emptyCircle}>
            <Bell size={28} color="#c59b27" />
          </View>
          <Text style={styles.emptyTitle}>Sign in to view alerts</Text>
          <Text style={styles.emptySub}>
            Receive instant booking confirmations, payment receipts, KYC approvals, and exclusive promo offers.
          </Text>
          <TouchableOpacity
            style={styles.signInBtn}
            onPress={() => router.push("/account/login" as any)}
          >
            <Text style={styles.signInBtnText}>Sign In with OTP</Text>
          </TouchableOpacity>
        </View>
      ) : loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#c59b27" />
          <Text style={styles.loadingText}>Loading notifications...</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{
            padding: 16,
            paddingBottom: Math.max(insets.bottom, 24) + 20,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadInbox();
              }}
              tintColor="#c59b27"
            />
          }
          renderItem={({ item }) => {
            const meta = getCategoryMeta(item.category);
            const IconComp = meta.icon;
            return (
              <TouchableOpacity
                style={[styles.card, !item.read && styles.cardUnread]}
                activeOpacity={0.85}
                onPress={() => {
                  if (item.route) {
                    router.push(item.route as any);
                  }
                }}
              >
                <View style={[styles.iconWrap, { backgroundColor: meta.bg }]}>
                  <IconComp size={18} color={meta.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.cardTop}>
                    <Text style={styles.cardTitle}>{item.title}</Text>
                    {!item.read ? <View style={styles.unreadDot} /> : null}
                  </View>
                  <Text style={styles.cardBody}>{item.body}</Text>
                  <Text style={styles.cardDate}>
                    {formatIstDate(item.createdAt, {
                      month: "short",
                      day: "numeric",
                    })}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <View style={styles.centerBox}>
              <View style={styles.emptyCircle}>
                <Bell size={28} color="#c59b27" />
              </View>
              <Text style={styles.emptyTitle}>All Caught Up</Text>
              <Text style={styles.emptySub}>
                Booking updates, payment receipts, KYC status, and VIP promos will appear right here.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  backText: { color: "#090e1a", fontSize: 13, fontWeight: "700" },
  topTitle: { color: "#090e1a", fontSize: 16, fontWeight: "800" },
  readAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.4)",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  readAllText: { color: "#856404", fontSize: 11, fontWeight: "800" },
  centerBox: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, marginTop: 40 },
  emptyCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.4)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: { color: "#090e1a", fontSize: 17, fontWeight: "800" },
  emptySub: { color: "#64748b", fontSize: 12.5, textAlign: "center", marginTop: 6, lineHeight: 18 },
  signInBtn: {
    marginTop: 18,
    backgroundColor: "#e2b444",
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  signInBtnText: { color: "#090e1a", fontSize: 13, fontWeight: "800" },
  loadingText: { color: "#64748b", fontSize: 12.5, marginTop: 10 },
  card: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 10,
  },
  cardUnread: {
    borderColor: "#c59b27",
    backgroundColor: "#fffdf5",
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  cardTitle: { color: "#090e1a", fontSize: 13.5, fontWeight: "800", flex: 1 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#c59b27" },
  cardBody: { color: "#475569", fontSize: 12.5, lineHeight: 18, marginTop: 3 },
  cardDate: { color: "#94a3b8", fontSize: 10.5, fontWeight: "600", marginTop: 6 },
});
