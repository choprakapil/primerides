import React, { useState, useCallback, useEffect, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Linking,
  Modal,
  ScrollView,
  Share,
} from "react-native";
import { RidesSkeletonList, ScalePressable } from "../../components/LuxuryMotion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { api, API_BASE_URL } from "../../src/services/api";
import { useAuthStore } from "../../src/stores/authStore";
import { useCmsStore, openWhatsappChat, openMapsDirections } from "../../src/stores/cmsStore";
import { Booking } from "../../src/types";
import {
  CalendarCheck,
  Shield,
  Clock,
  MessageCircle,
  CalendarPlus,
  CreditCard,
  MapPin,
  FileText,
  XCircle,
  X,
  PhoneCall,
  UserCheck,
  Navigation,
  Share2,
} from "lucide-react-native";
import { formatIstDate } from "../../src/utils/dates";

export default function BookingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuthStore();
  const whatsappDigits = useCmsStore((s) => s.whatsappDigits);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "pending" | "past">("all");
  const [extendingId, setExtendingId] = useState<number | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [invoiceLoadingId, setInvoiceLoadingId] = useState<number | null>(null);
  const [invoiceData, setInvoiceData] = useState<any | null>(null);

  const fetchBookings = useCallback(async () => {
    if (!isAuthenticated) {
      setBookings([]);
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

  useEffect(() => {
    if (isAuthenticated) {
      setIsLoading(true);
    }
    fetchBookings();
  }, [isAuthenticated, fetchBookings]);

  useFocusEffect(
    useCallback(() => {
      fetchBookings();
    }, [fetchBookings])
  );

  const filteredBookings = useMemo(() => {
    if (statusFilter === "active") {
      return bookings.filter((b) => b.status === "confirmed" || b.status === "active");
    }
    if (statusFilter === "pending") {
      return bookings.filter((b) => b.status === "pending");
    }
    if (statusFilter === "past") {
      return bookings.filter(
        (b) =>
          b.status === "completed" ||
          b.status === "cancelled" ||
          String(b.status) === "expired"
      );
    }
    return bookings;
  }, [bookings, statusFilter]);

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

  const handleCancelBooking = (booking: Booking) => {
    Alert.alert(
      "Cancel Reservation",
      `Are you sure you want to cancel booking ${booking.booking_code}? Refundable payments follow PrimeRides cancellation policy.`,
      [
        { text: "Keep Booking", style: "cancel" },
        {
          text: "Cancel Booking",
          style: "destructive",
          onPress: async () => {
            setCancellingId(booking.id);
            const res = await api.bookings.cancelBooking(
              booking.id,
              "Cancelled by customer via PrimeRides mobile app"
            );
            setCancellingId(null);
            if (res.success) {
              Alert.alert("Booking Cancelled", res.message || "Reservation cancelled.");
              fetchBookings();
            } else {
              Alert.alert("Cancellation Failed", res.error || "Unable to cancel booking.");
            }
          },
        },
      ]
    );
  };

  const handleOpenInvoice = async (booking: Booking) => {
    setInvoiceLoadingId(booking.id);
    const res = await api.bookings.getInvoiceJson(booking.id);
    setInvoiceLoadingId(null);
    if (res.success && res.data) {
      setInvoiceData(res.data);
    } else {
      Alert.alert("Invoice Unavailable", res.error || "Could not load tax invoice.");
    }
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

  if (!isAuthenticated) {
    return (
      <View style={styles.container}>
        <View style={styles.centerContainer}>
          <View style={styles.emptyIconCircle}>
            <CalendarCheck size={34} color="#c59b27" />
          </View>
          <Text style={styles.guestTitle}>Sign in to view your rides</Text>
          <Text style={styles.guestSub}>
            Track reservations, extend trips, complete payments, and access receipts.
          </Text>
          <ScalePressable
            style={styles.signInBtn}
            onPress={() => router.push("/account/login" as any)}
          >
            <Text style={styles.signInBtnText}>Sign In with Mobile OTP</Text>
          </ScalePressable>
        </View>
      </View>
    );
  }

  const handleShareBooking = async (item: Booking) => {
    const startLabel = formatIstDate(item.start_date, { month: "short", day: "numeric" });
    const endLabel = formatIstDate(item.end_date, { month: "short", day: "numeric" });
    await Share.share({
      message: `PrimeRides Reservation ${item.booking_code}\nCar: ${item.car_name || item.car?.name || "Vehicle"}\nDates: ${startLabel} → ${endLabel}\nStatus: ${item.status.toUpperCase()}\nPickup: ${item.pickup_location || "PrimeRides Hub"}`,
    }).catch(() => {});
  };

  const renderBookingCard = ({ item }: { item: Booking }) => {
    const statusStyle = getStatusStyle(item.status);
    const startDate = formatIstDate(item.start_date, { month: "short", day: "numeric" });
    const endDate = formatIstDate(item.end_date, { month: "short", day: "numeric" });
    const carImg = item.car?.primary_image;
    const isPendingPayment = item.status === "pending";
    const canExtend = item.status === "confirmed" || item.status === "active";
    const canCancel = item.status === "pending" || item.status === "confirmed";

    const totalBill = Number(item.total_amount || 0);
    const paymentsList: any[] = Array.isArray((item as any).payments) ? (item as any).payments : [];
    const paidAmount = paymentsList.reduce((acc, p) => {
      if (p.status === "captured" || p.status === "settled" || p.status === "successful") return acc + Number(p.amount || 0);
      if (p.status === "refunded") return acc - Number(p.amount || 0);
      return acc;
    }, 0);
    const clampedPaid = Math.max(0, Math.round(paidAmount));
    const balanceDue = Math.max(0, Math.round(totalBill - clampedPaid));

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

        {/* Live 4-Step Ride Tracker */}
        {item.status !== "cancelled" && String(item.status) !== "expired" ? (
          <View style={styles.timelineRow}>
            {[
              { label: "Booked", done: true },
              {
                label: "Confirmed",
                done: ["confirmed", "active", "completed"].includes(item.status),
              },
              { label: "On Trip", done: ["active", "completed"].includes(item.status) },
              { label: "Completed", done: item.status === "completed" },
            ].map((step, idx, arr) => (
              <React.Fragment key={step.label}>
                <View style={styles.timelineStep}>
                  <View
                    style={[
                      styles.timelineDot,
                      step.done ? styles.timelineDotDone : styles.timelineDotPending,
                    ]}
                  />
                  <Text
                    style={[
                      styles.timelineLabel,
                      step.done ? styles.timelineLabelDone : null,
                    ]}
                  >
                    {step.label}
                  </Text>
                </View>
                {idx < arr.length - 1 ? (
                  <View
                    style={[
                      styles.timelineLine,
                      arr[idx + 1].done ? styles.timelineLineDone : null,
                    ]}
                  />
                ) : null}
              </React.Fragment>
            ))}
          </View>
        ) : null}

        <View style={styles.progressSection}>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${totalBill > 0 ? Math.min(100, Math.round((clampedPaid / totalBill) * 100)) : 0}%`,
                  backgroundColor: balanceDue === 0 && totalBill > 0 ? "#16a34a" : "#c59b27",
                },
              ]}
            />
          </View>
          <View style={styles.cardFooter}>
            <View>
              <Text style={styles.amountLabel}>
                Total ₹{totalBill.toLocaleString("en-IN")}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                <Text style={styles.paidText}>
                  Paid ₹{clampedPaid.toLocaleString("en-IN")}
                </Text>
                <Text style={balanceDue > 0 ? styles.dueText : styles.settledText}>
                  {balanceDue > 0 ? `• Due ₹${balanceDue.toLocaleString("en-IN")}` : "• Paid Full"}
                </Text>
              </View>
            </View>

            <View style={styles.footerActions}>
              {isPendingPayment && (
                <ScalePressable
                  style={styles.payNowBtn}
                  onPress={() =>
                    router.push({
                      pathname: "/account/payments",
                      params: { bookingId: String(item.id), autoPay: "true" },
                    } as any)
                  }
                >
                  <Text style={styles.payNowBtnText}>Pay Now →</Text>
                </ScalePressable>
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
                  openWhatsappChat(whatsappDigits, msg);
                }}
              >
                <MessageCircle size={15} color="#16a34a" />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Secondary Action Bar: Invoice, Directions, Share, Cancel */}
        <View style={styles.secondaryRow}>
          <TouchableOpacity
            style={styles.secondaryChip}
            onPress={() => handleOpenInvoice(item)}
            disabled={invoiceLoadingId === item.id}
          >
            <FileText size={13} color="#090e1a" />
            <Text style={styles.secondaryChipText}>
              {invoiceLoadingId === item.id ? "Loading..." : "Invoice"}
            </Text>
          </TouchableOpacity>

          {item.pickup_location ? (
            <TouchableOpacity
              style={styles.secondaryChip}
              onPress={() => openMapsDirections(item.pickup_location!)}
            >
              <Navigation size={13} color="#9a7514" />
              <Text style={styles.secondaryChipText}>Directions</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={styles.secondaryChip}
            onPress={() => handleShareBooking(item)}
          >
            <Share2 size={13} color="#090e1a" />
            <Text style={styles.secondaryChipText}>Share</Text>
          </TouchableOpacity>

          {canCancel ? (
            <TouchableOpacity
              style={[styles.secondaryChip, styles.cancelChip]}
              onPress={() => handleCancelBooking(item)}
              disabled={cancellingId === item.id}
            >
              <XCircle size={13} color="#dc2626" />
              <Text style={styles.cancelChipText}>
                {cancellingId === item.id ? "Cancelling..." : "Cancel"}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {isLoading ? (
        <RidesSkeletonList />
      ) : (
        <FlatList
          data={filteredBookings}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderBookingCard}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View>
              <View style={styles.sectionTitleRow}>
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

              {bookings.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterChipsRow}
                >
                  {([
                    { id: "all", label: `All (${bookings.length})` },
                    { id: "active", label: "Active & Confirmed" },
                    { id: "pending", label: "Pending Payment" },
                    { id: "past", label: "Past Trips" },
                  ] as const).map((f) => {
                    const active = statusFilter === f.id;
                    return (
                      <TouchableOpacity
                        key={f.id}
                        style={[styles.filterChip, active && styles.filterChipActive]}
                        onPress={() => setStatusFilter(f.id)}
                      >
                        <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                          {f.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              ) : null}
            </View>
          }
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
              <Text style={styles.emptyTitle}>
                {bookings.length > 0 && statusFilter !== "all"
                  ? "No Rides in This Filter"
                  : "No Reservations Yet"}
              </Text>
              <Text style={styles.emptySub}>
                {bookings.length > 0 && statusFilter !== "all"
                  ? "Switch back to All rides to view your complete booking history."
                  : "Explore our Delhi NCR & Lucknow fleet to book your first trip."}
              </Text>
              <TouchableOpacity
                style={styles.signInBtn}
                onPress={() =>
                  bookings.length > 0 && statusFilter !== "all"
                    ? setStatusFilter("all")
                    : router.push("/(tabs)" as any)
                }
              >
                <Text style={styles.signInBtnText}>
                  {bookings.length > 0 && statusFilter !== "all" ? "Show All Rides" : "Browse Fleet"}
                </Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* GST Tax Invoice Modal */}
      <Modal visible={!!invoiceData} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, 20) + 12 }]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>GST Tax Invoice</Text>
                <Text style={styles.modalSub}>
                  {invoiceData?.invoiceNumber || invoiceData?.bookingCode || "PrimeRides Invoice"}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setInvoiceData(null)}>
                <X size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            {invoiceData ? (() => {
              const fin = invoiceData.financials || {};
              const carTitle = invoiceData.rental?.carName || invoiceData.carName || "PrimeRides Vehicle";
              const custName = invoiceData.customer?.name || invoiceData.customerName || "Customer";
              const gstinVal = invoiceData.supplier?.gstin || invoiceData.gstin;
              const taxableVal = Number(fin.taxableAmount ?? invoiceData.baseAmount ?? 0);
              const chauffeurVal = Number(fin.chauffeurFee ?? invoiceData.chauffeurFee ?? 0);
              const discountVal = Number(fin.discountAmount ?? invoiceData.discountAmount ?? 0);
              const gstVal = Number(fin.totalGst ?? invoiceData.gstAmount ?? 0);
              const depositVal = Number(fin.securityDeposit ?? invoiceData.securityDeposit ?? 0);
              const extraChargesList: any[] = Array.isArray(fin.extraCharges) ? fin.extraCharges : [];
              const grandTotalVal = Number(fin.grandTotal ?? invoiceData.totalAmount ?? 0);
              const totalPaidVal = Number(fin.totalPaid ?? invoiceData.payment?.totalPaid ?? 0);
              const balanceDueVal = Number(fin.balanceDue ?? invoiceData.payment?.balanceDue ?? Math.max(0, grandTotalVal - totalPaidVal));

              return (
                <ScrollView style={{ maxHeight: 400 }}>
                  <View style={styles.invBox}>
                    <Text style={styles.invHead}>{carTitle}</Text>
                    <Text style={styles.invMeta}>
                      Booking: {invoiceData.bookingCode} • {custName}
                    </Text>
                    {gstinVal ? (
                      <Text style={styles.invMeta}>GSTIN: {gstinVal}</Text>
                    ) : null}
                  </View>

                  <View style={styles.invRow}>
                    <Text style={styles.invLbl}>Net Taxable Rental</Text>
                    <Text style={styles.invVal}>₹{taxableVal.toLocaleString("en-IN")}</Text>
                  </View>
                  {chauffeurVal > 0 ? (
                    <View style={styles.invRow}>
                      <Text style={styles.invLbl}>Chauffeur Included</Text>
                      <Text style={styles.invVal}>₹{chauffeurVal.toLocaleString("en-IN")}</Text>
                    </View>
                  ) : null}
                  {discountVal > 0 ? (
                    <View style={styles.invRow}>
                      <Text style={[styles.invLbl, { color: "#16a34a" }]}>
                        Promo Discount{fin.couponCode ? ` (${fin.couponCode})` : ""}
                      </Text>
                      <Text style={[styles.invVal, { color: "#16a34a" }]}>
                        -₹{discountVal.toLocaleString("en-IN")}
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.invRow}>
                    <Text style={styles.invLbl}>GST Tax ({fin.gstRate ?? 18}%)</Text>
                    <Text style={styles.invVal}>₹{gstVal.toLocaleString("en-IN")}</Text>
                  </View>
                  <View style={styles.invRow}>
                    <Text style={styles.invLbl}>Refundable Deposit</Text>
                    <Text style={styles.invVal}>₹{depositVal.toLocaleString("en-IN")}</Text>
                  </View>
                  {extraChargesList.map((chg, idx) => (
                    <View key={chg.id || idx} style={styles.invRow}>
                      <Text style={[styles.invLbl, { color: "#b45309", flex: 1, paddingRight: 8 }]}>
                        Extra Charge ({chg.title || chg.category})
                      </Text>
                      <Text style={[styles.invVal, { color: "#b45309" }]}>
                        +₹{Number(chg.totalCharge || 0).toLocaleString("en-IN")}
                      </Text>
                    </View>
                  ))}
                  <View style={[styles.invRow, { borderTopWidth: 1, borderTopColor: "#e2e8f0", paddingTop: 10, marginTop: 6 }]}>
                    <Text style={[styles.invLbl, { fontWeight: "800", color: "#090e1a" }]}>Total Invoice</Text>
                    <Text style={[styles.invVal, { fontWeight: "800", color: "#9a7514", fontSize: 16 }]}>
                      ₹{grandTotalVal.toLocaleString("en-IN")}
                    </Text>
                  </View>
                  <View style={styles.invRow}>
                    <Text style={[styles.invLbl, { color: "#15803d" }]}>Total Paid</Text>
                    <Text style={[styles.invVal, { color: "#15803d" }]}>
                      ₹{totalPaidVal.toLocaleString("en-IN")}
                    </Text>
                  </View>
                  <View style={styles.invRow}>
                    <Text style={[styles.invLbl, { color: balanceDueVal > 0 ? "#b45309" : "#15803d" }]}>Balance Due</Text>
                    <Text style={[styles.invVal, { color: balanceDueVal > 0 ? "#b45309" : "#15803d" }]}>
                      ₹{balanceDueVal.toLocaleString("en-IN")}
                    </Text>
                  </View>
                </ScrollView>
              );
            })() : null}

            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setInvoiceData(null)}
            >
              <Text style={styles.modalCloseBtnText}>Close Invoice</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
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
    paddingBottom: 112,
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
  filterChipsRow: {
    gap: 8,
    marginBottom: 14,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 6.5,
    borderRadius: 999,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  filterChipActive: {
    backgroundColor: "#090e1a",
    borderColor: "#090e1a",
  },
  filterChipText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#475569",
  },
  filterChipTextActive: {
    color: "#e2b444",
  },
  progressSection: {
    gap: 10,
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: "#f1f5f9",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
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
  paidText: {
    color: "#16a34a",
    fontSize: 12.5,
    fontWeight: "800",
  },
  dueText: {
    color: "#b45309",
    fontSize: 12.5,
    fontWeight: "800",
  },
  settledText: {
    color: "#047857",
    fontSize: 12,
    fontWeight: "700",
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
  secondaryRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
  },
  timelineRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    paddingHorizontal: 2,
  },
  timelineStep: {
    alignItems: "center",
    gap: 4,
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  timelineDotDone: {
    backgroundColor: "#c59b27",
    borderWidth: 2,
    borderColor: "#fef3c7",
  },
  timelineDotPending: {
    backgroundColor: "#cbd5e1",
  },
  timelineLabel: {
    fontSize: 9.5,
    fontWeight: "600",
    color: "#94a3b8",
  },
  timelineLabelDone: {
    color: "#090e1a",
    fontWeight: "800",
  },
  timelineLine: {
    flex: 1,
    height: 2,
    backgroundColor: "#e2e8f0",
    marginBottom: 14,
  },
  timelineLineDone: {
    backgroundColor: "#c59b27",
  },
  secondaryChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  secondaryChipText: {
    color: "#090e1a",
    fontSize: 11.5,
    fontWeight: "700",
  },
  cancelChip: {
    backgroundColor: "#fef2f2",
    borderColor: "#fecaca",
  },
  cancelChipText: {
    color: "#dc2626",
    fontSize: 11.5,
    fontWeight: "700",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(9, 14, 26, 0.56)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  modalTitle: {
    color: "#090e1a",
    fontSize: 17,
    fontWeight: "800",
  },
  modalSub: {
    color: "#64748b",
    fontSize: 12,
    marginTop: 2,
  },
  invBox: {
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.35)",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  invHead: {
    color: "#090e1a",
    fontSize: 14.5,
    fontWeight: "800",
  },
  invMeta: {
    color: "#475569",
    fontSize: 12,
    marginTop: 2,
  },
  invRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 5,
  },
  invLbl: {
    color: "#475569",
    fontSize: 13,
    fontWeight: "600",
  },
  invVal: {
    color: "#090e1a",
    fontSize: 13,
    fontWeight: "700",
  },
  modalCloseBtn: {
    marginTop: 14,
    backgroundColor: "#090e1a",
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  modalCloseBtnText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },
  driverStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#ecfdf5",
    borderWidth: 1,
    borderColor: "#a7f3d0",
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginTop: 10,
  },
  driverText: {
    color: "#065f46",
    fontSize: 12,
  },
  driverCallPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#047857",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  driverCallText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "700",
  },
});
