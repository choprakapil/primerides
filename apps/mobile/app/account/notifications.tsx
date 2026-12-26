import React, { useCallback, useMemo, useState } from "react";
import {
  FlatList,
  RefreshControl,
  ScrollView,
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
import { RidesSkeletonList, ScalePressable } from "../../components/LuxuryMotion";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  CalendarCheck2,
  CreditCard,
  ShieldCheck,
  Sparkles,
  CheckCheck,
  Check,
  Tag,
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

type FilterTab = "all" | "unread" | "trips" | "offers";

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!ts || Number.isNaN(ts)) return "";
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffHr < 48) return "Yesterday";
  return formatIstDate(iso, { month: "short", day: "numeric" });
}

export default function MobileNotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuthStore();
  const setUnreadNotifCount = useCmsStore((s) => s.setUnreadNotifCount);

  const [items, setItems] = useState<NotifItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");

  const loadInbox = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const res = await api.customer.getNotifications();
      if (res.success && res.data) {
        const list = res.data.items || [];
        setItems(list);
        setUnreadNotifCount(list.filter((i) => !i.read).length);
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

  const unreadCount = useMemo(() => items.filter((i) => !i.read).length, [items]);

  const filteredItems = useMemo(() => {
    if (activeTab === "unread") return items.filter((i) => !i.read);
    if (activeTab === "trips")
      return items.filter((i) =>
        ["booking", "payment", "refund", "kyc", "status"].includes(i.category)
      );
    if (activeTab === "offers")
      return items.filter((i) => i.category === "promo" || i.category === "system");
    return items;
  }, [items, activeTab]);

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    setItems((prev) => prev.map((i) => ({ ...i, read: true })));
    setUnreadNotifCount(0);
    await api.customer.markNotificationsRead().catch(() => {});
  };

  const handlePressItem = (item: NotifItem) => {
    if (!item.read) {
      setItems((prev) => {
        const next = prev.map((n) => (n.id === item.id ? { ...n, read: true } : n));
        setUnreadNotifCount(next.filter((n) => !n.read).length);
        return next;
      });
      api.customer.markNotificationsRead(item.id).catch(() => {});
    }
    if (item.route && item.route.startsWith("/")) {
      router.push(item.route as any);
    }
  };

  const getCategoryMeta = (cat: string) => {
    switch (cat) {
      case "payment":
      case "refund":
        return {
          icon: CreditCard,
          bg: "#fffbeb",
          ring: "rgba(197, 155, 39, 0.55)",
          color: "#9a7514",
          tag: cat === "refund" ? "REFUND" : "PAYMENT",
        };
      case "kyc":
        return {
          icon: ShieldCheck,
          bg: "#ecfdf5",
          ring: "rgba(22, 163, 74, 0.45)",
          color: "#15803d",
          tag: "KYC",
        };
      case "promo":
        return {
          icon: Tag,
          bg: "#090e1a",
          ring: "#e2b444",
          color: "#e2b444",
          tag: "VIP OFFER",
        };
      case "system":
        return {
          icon: Sparkles,
          bg: "#eff6ff",
          ring: "rgba(37, 99, 235, 0.35)",
          color: "#1d4ed8",
          tag: "UPDATE",
        };
      default:
        return {
          icon: CalendarCheck2,
          bg: "#090e1a",
          ring: "rgba(197, 155, 39, 0.55)",
          color: "#e2b444",
          tag: "TRIP",
        };
    }
  };

  return (
    <View style={styles.container}>
      {/* Luxury Sub-Screen Header */}
      <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
        <ScalePressable onPress={() => safeBack(router)} style={styles.backBtn} scaleTo={0.93}>
          <ChevronLeft size={19} color="#090e1a" />
          <Text style={styles.backText}>Back</Text>
        </ScalePressable>

        <View style={styles.titleWrap}>
          <Text style={styles.topTitle}>Notifications</Text>
          {isAuthenticated ? (
            <Text style={styles.topSubtitle}>
              {unreadCount > 0 ? `${unreadCount} unread alert${unreadCount > 1 ? "s" : ""}` : "All caught up"}
            </Text>
          ) : null}
        </View>

        {isAuthenticated && unreadCount > 0 ? (
          <ScalePressable onPress={handleMarkAllRead} style={styles.readAllBtn} scaleTo={0.94}>
            <CheckCheck size={14} color="#856404" />
            <Text style={styles.readAllText}>Mark Read</Text>
          </ScalePressable>
        ) : (
          <View style={{ width: 76 }} />
        )}
      </View>

      {/* Filter Segment Tabs */}
      {isAuthenticated && items.length > 0 ? (
        <View style={styles.tabsStrip}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsScroll}>
            {([
              { id: "all", label: `All (${items.length})` },
              { id: "unread", label: `Unread (${unreadCount})` },
              { id: "trips", label: "Trips & KYC" },
              { id: "offers", label: "Offers" },
            ] as const).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  onPress={() => setActiveTab(tab.id)}
                  style={[styles.tabPill, active && styles.tabPillActive]}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {!isAuthenticated ? (
        <View style={styles.centerBox}>
          <View style={styles.emptyCircle}>
            <Bell size={28} color="#c59b27" />
          </View>
          <Text style={styles.emptyTitle}>Sign in to view alerts</Text>
          <Text style={styles.emptySub}>
            Receive instant booking confirmations, payment receipts, KYC approvals, and exclusive promo offers.
          </Text>
          <ScalePressable
            style={styles.signInBtn}
            onPress={() => router.push("/account/login" as any)}
          >
            <Text style={styles.signInBtnText}>Sign In with OTP</Text>
          </ScalePressable>
        </View>
      ) : loading ? (
        <RidesSkeletonList />
      ) : (
        <FlatList
          data={filteredItems}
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
            const isUnread = !item.read;
            return (
              <ScalePressable
                style={[styles.card, isUnread && styles.cardUnread]}
                onPress={() => handlePressItem(item)}
                scaleTo={0.98}
              >
                {isUnread ? <View style={styles.unreadRail} /> : null}

                <View
                  style={[
                    styles.iconWrap,
                    { backgroundColor: meta.bg, borderColor: meta.ring },
                  ]}
                >
                  <IconComp size={19} color={meta.color} />
                </View>

                <View style={{ flex: 1 }}>
                  <View style={styles.cardTopRow}>
                    <View style={styles.tagPill}>
                      <Text style={styles.tagPillText}>{meta.tag}</Text>
                    </View>
                    <View style={styles.statusMetaRow}>
                      {isUnread ? (
                        <View style={styles.newBadge}>
                          <View style={styles.newDot} />
                          <Text style={styles.newBadgeText}>NEW</Text>
                        </View>
                      ) : (
                        <View style={styles.readBadge}>
                          <Check size={10} color="#64748b" />
                          <Text style={styles.readBadgeText}>Read</Text>
                        </View>
                      )}
                      <Text style={styles.cardDate}>{formatRelativeTime(item.createdAt)}</Text>
                    </View>
                  </View>

                  <Text
                    style={[styles.cardTitle, !isUnread && styles.cardTitleRead]}
                    numberOfLines={2}
                  >
                    {item.title}
                  </Text>
                  <Text style={styles.cardBody}>{item.body}</Text>

                  {item.route ? (
                    <View style={styles.viewLinkRow}>
                      <Text style={styles.viewLinkText}>Open Details</Text>
                      <ChevronRight size={13} color="#9a7514" />
                    </View>
                  ) : null}
                </View>
              </ScalePressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.centerBox}>
              <View style={styles.emptyCircle}>
                <Bell size={28} color="#c59b27" />
              </View>
              <Text style={styles.emptyTitle}>
                {activeTab === "unread" ? "No Unread Notifications" : "All Caught Up"}
              </Text>
              <Text style={styles.emptySub}>
                Booking updates, payment receipts, KYC approvals, and exclusive VIP promos appear right here.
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
    paddingVertical: 7,
    borderRadius: 999,
    gap: 2,
  },
  backText: { color: "#090e1a", fontSize: 12.5, fontWeight: "700" },
  titleWrap: { alignItems: "center" },
  topTitle: { color: "#090e1a", fontSize: 16, fontWeight: "800", letterSpacing: -0.2 },
  topSubtitle: { color: "#9a7514", fontSize: 10.5, fontWeight: "700", marginTop: 1 },
  readAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.48)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  readAllText: { color: "#856404", fontSize: 11, fontWeight: "800" },
  tabsStrip: {
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    paddingVertical: 10,
  },
  tabsScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  tabPill: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  tabPillActive: {
    backgroundColor: "#090e1a",
    borderColor: "#090e1a",
  },
  tabText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#475569",
  },
  tabTextActive: {
    color: "#e2b444",
  },
  centerBox: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, marginTop: 40 },
  emptyCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#fffbeb",
    borderWidth: 1.5,
    borderColor: "rgba(197, 155, 39, 0.45)",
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
  card: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: "#ffffff",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 11,
    overflow: "hidden",
    position: "relative",
    shadowColor: "#090e1a",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  cardUnread: {
    borderColor: "#c59b27",
    borderWidth: 1.4,
    backgroundColor: "#fffdf5",
    shadowOpacity: 0.09,
  },
  unreadRail: {
    position: "absolute",
    left: 0,
    top: 10,
    bottom: 10,
    width: 3.5,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: "#c59b27",
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1.2,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 5,
  },
  tagPill: {
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  tagPillText: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#475569",
    letterSpacing: 0.5,
  },
  statusMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  newBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#090e1a",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  newDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#e2b444",
  },
  newBadgeText: {
    color: "#e2b444",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  readBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  readBadgeText: {
    color: "#64748b",
    fontSize: 10,
    fontWeight: "600",
  },
  cardDate: { color: "#94a3b8", fontSize: 10.5, fontWeight: "600" },
  cardTitle: { color: "#090e1a", fontSize: 14, fontWeight: "800", lineHeight: 19 },
  cardTitleRead: { color: "#334155", fontWeight: "700" },
  cardBody: { color: "#475569", fontSize: 12.5, lineHeight: 18, marginTop: 4 },
  viewLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginTop: 8,
  },
  viewLinkText: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#9a7514",
  },
});
