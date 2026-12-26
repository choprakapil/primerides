import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  Image,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Linking,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { api, API_BASE_URL } from "../../src/services/api";
import { useAuthStore } from "../../src/stores/authStore";
import { Booking } from "../../src/types";
import {
  CalendarCheck,
  Shield,
  Clock,
  MessageCircle,
  CalendarPlus,
  CreditCard,
  MapPin,
} from "lucide-react-native";
import { formatIstDate } from "../../src/utils/dates";

export default function BookingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuthStore();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [extendingId, setExtendingId] = useState<number | null>(null);

  const fetchBookings = useCallback(async () => {
    if (!isAuthenticated) {
      setIsLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const res = await api.bookings.getMyBookings();
      if (res.success && res.data) {
        setBookings(res.data);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      fetchBookings();
    }, [fetchBookings])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchBookings();
  };

  const handleExtendOneDay = (booking: Booking) => {
    const currentEnd = new Date(booking.end_date);
    const nextEnd = new Date(currentEnd.getTime() + 86400000);
    Alert.alert(
      "Extend Trip +1 Day",
      `Extend return date for ${booking.booking_code} to ${formatIstDate(nextEnd, { month: "short", day: "numeric", year: "numeric" })}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Extend Trip",
          onPress: async () => {
            setExtendingId(booking.id);
            const res = await api.bookings.extendBooking(
              booking.id,
              nextEnd.toISOString(),
              "Mobile App 1-Day Extension"
            );
            setExtendingId(null);
            if (res.success) {
              Alert.alert("Trip Extended", "Your return schedule has been updated.");
              fetchBookings();
            } else {
              Alert.alert("Cannot Extend", res.error || "Vehicle may not be available for extension.");
            }
          },
        },
      ]
    );
  };

  const resolveImageUrl = (path?: string) => {
    if (!path) return "https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=400&auto=format&fit=crop";
    if (path.startsWith("http://") || path.startsWith("https://")) return path;
    return `${API_BASE_URL}${path}`;
  };

  const getStatusStyle = (status: string) => {
    switch (status) {
      case "confirmed":
        return { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0" };
      case "active":
        return { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe" };
      case "completed":
        return { bg: "#f5f3ff", text: "#6d28d9", border: "#ddd6fe" };
      case "cancelled":
        return { bg: "#fef2f2", text: "#b91c1c", border: "#fecaca" };
      default:
        return { bg: "#fffbeb", text: "#b45309", border: "#fde68a" };
    }
  };

  const Header = (
    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      <View>
        <Text style={styles.headerEyebrow}>RESERVATIONS</Text>
        <Text style={styles.headerTitle}>My Rides &amp; Trips</Text>
      </View>
      <TouchableOpacity
        style={styles.ledgerChip}
        onPress={() => router.push("/account/payments" as any)}
      >
        <CreditCard size={14} color="#9a7514" />
        <Text style={styles.ledgerChipText}>Payments</Text>
      </TouchableOpacity>
    </View>
  );

  if (!isAuthenticated) {
    return (
      <View style={styles.container}>
        {Header}
        <View style={styles.centerContainer}>
          <View style={styles.emptyIconCircle}>
            <CalendarCheck size={34} color="#c59b27" />
          </View>
          <Text style={styles.guestTitle}>Sign in to view your rides</Text>
          <Text style={styles.guestSub}>
            Track reservations, extend trips, complete payments, and access receipts.
          </Text>
          <TouchableOpacity
            style={styles.signInBtn}
            onPress={() => router.push("/account/login" as any)}
          >
            <Text style={styles.signInBtnText}>Sign In with Mobile OTP</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const renderBookingCard = ({ item }: { item: Booking }) => {
    const statusStyle = getStatusStyle(item.status);
    const startDate = formatIstDate(item.start_date, { month: "short", day: "numeric" });
    const endDate = formatIstDate(item.end_date, { month: "short", day: "numeric" });
    const carImg = item.car?.primary_image;
    const isPendingPayment = item.status === "pending";
    const canExtend = item.status === "confirmed" || item.status === "active";

    return (
      <View style={styles.bookingCard}>
        <View style={styles.cardTopRow}>
          <Image
            source={{ uri: resolveImageUrl(carImg) }}
            style={styles.thumbImg}
            resizeMode="cover"
          />
          <View style={{ flex: 1 }}>
            <View style={styles.codeStatusRow}>
              <Text style={styles.bookingCode}>{item.booking_code}</Text>
              <View
                style={[
                  styles.statusChip,
                  {
                    backgroundColor: statusStyle.bg,
                    borderColor: statusStyle.border,
                  },
                ]}
              >
                <Text style={[styles.statusText, { color: statusStyle.text }]}>
                  {item.status.toUpperCase()}
                </Text>
              </View>
            </View>
            <Text style={styles.carName}>
              {item.car_name || item.car?.name || "PrimeRides Vehicle"}
            </Text>
            {item.pickup_location ? (
              <View style={styles.hubRow}>
                <MapPin size={11} color="#64748b" />
                <Text style={styles.hubText} numberOfLines={1}>
                  {item.pickup_location}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.cardDetails}>
          <View style={styles.detailRow}>
            <Clock size={13} color="#9a7514" />
            <Text style={styles.detailText}>
              {startDate} → {endDate}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Shield size={13} color="#16a34a" />
            <Text style={styles.detailText}>
              {item.with_chauffeur ? "Chauffeur Service Included" : "Self-Drive Rental"}
            </Text>
          </View>
        </View>

        <View style={styles.cardFooter}>
          <View>
            <Text style={styles.amountLabel}>Total Bill</Text>
            <Text style={styles.amountValue}>
              ₹{Number(item.total_amount || 0).toLocaleString("en-IN")}
            </Text>
          </View>

          <View style={styles.footerActions}>
            {isPendingPayment && (
              <TouchableOpacity
                style={styles.payNowBtn}
                onPress={() =>
                  router.push({
                    pathname: "/account/payments",
                    params: { bookingId: String(item.id), autoPay: "true" },
                  } as any)
                }
              >
                <Text style={styles.payNowBtnText}>Pay Now →</Text>
              </TouchableOpacity>
            )}

            {canExtend && (
              <TouchableOpacity
                style={styles.extendBtn}
                onPress={() => handleExtendOneDay(item)}
                disabled={extendingId === item.id}
              >
                <CalendarPlus size={13} color="#090e1a" />
                <Text style={styles.extendBtnText}>
                  {extendingId === item.id ? "Extending..." : "+1 Day"}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.waBtn}
              onPress={() => {
                const msg = `Hi PrimeRides Concierge, regarding my booking ${item.booking_code} (${item.car_name || item.car?.name || "Vehicle"}).`;
                Linking.openURL(
                  `https://api.whatsapp.com/send?phone=9198800003301&text=${encodeURIComponent(msg)}`
                ).catch(() => {});
              }}
            >
              <MessageCircle size={15} color="#16a34a" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {Header}
      {isLoading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#c59b27" />
          <Text style={styles.loadingText}>Loading your reservations...</Text>
        </View>
      ) : (
        <FlatList
          data={bookings}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderBookingCard}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#c59b27"
            />
          }
          ListEmptyComponent={
            <View style={styles.centerContainer}>
              <View style={styles.emptyIconCircle}>
                <CalendarCheck size={30} color="#c59b27" />
              </View>
              <Text style={styles.emptyTitle}>No Reservations Yet</Text>
              <Text style={styles.emptySub}>
                Explore our Delhi NCR &amp; Lucknow fleet to book your first trip.
              </Text>
              <TouchableOpacity
                style={styles.signInBtn}
                onPress={() => router.push("/(tabs)" as any)}
              >
                <Text style={styles.signInBtnText}>Browse Fleet</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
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
  ledgerChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.4)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  ledgerChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#856404",
  },
  listContent: {
    padding: 16,
    paddingBottom: 28,
  },
  centerContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.35)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  loadingText: {
    color: "#64748b",
    fontSize: 12.5,
    fontWeight: "600",
    marginTop: 10,
  },
  guestTitle: {
    color: "#090e1a",
    fontSize: 18,
    fontWeight: "800",
  },
  guestSub: {
    color: "#64748b",
    fontSize: 13,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 20,
    maxWidth: 270,
    lineHeight: 18,
  },
  signInBtn: {
    backgroundColor: "#e2b444",
    paddingHorizontal: 24,
    paddingVertical: 13,
    borderRadius: 12,
  },
  signInBtnText: {
    color: "#090e1a",
    fontSize: 13.5,
    fontWeight: "800",
  },
  emptyTitle: {
    color: "#090e1a",
    fontSize: 16,
    fontWeight: "800",
  },
  emptySub: {
    color: "#64748b",
    fontSize: 12.5,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 18,
    maxWidth: 260,
  },
  bookingCard: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 15,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  cardTopRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },
  thumbImg: {
    width: 78,
    height: 62,
    borderRadius: 12,
    backgroundColor: "#f1f5f9",
  },
  codeStatusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 6,
  },
  bookingCode: {
    color: "#9a7514",
    fontSize: 11,
    fontWeight: "800",
  },
  carName: {
    color: "#090e1a",
    fontSize: 15.5,
    fontWeight: "800",
    marginTop: 2,
  },
  hubRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 3,
  },
  hubText: {
    color: "#64748b",
    fontSize: 11.5,
    flex: 1,
  },
  statusChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusText: {
    fontSize: 9.5,
    fontWeight: "800",
  },
  cardDetails: {
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 11,
    borderRadius: 12,
    gap: 6,
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  detailText: {
    color: "#334155",
    fontSize: 12,
    fontWeight: "600",
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  amountLabel: {
    color: "#64748b",
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  amountValue: {
    color: "#090e1a",
    fontSize: 17,
    fontWeight: "800",
  },
  footerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  payNowBtn: {
    backgroundColor: "#e2b444",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  payNowBtnText: {
    color: "#090e1a",
    fontSize: 12,
    fontWeight: "800",
  },
  extendBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.4)",
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  extendBtnText: {
    color: "#090e1a",
    fontSize: 11.5,
    fontWeight: "700",
  },
  waBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#f0fdf4",
    borderWidth: 1,
    borderColor: "#bbf7d0",
    alignItems: "center",
    justifyContent: "center",
  },
});
