import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
  Modal,
  TextInput,
  RefreshControl,
  AppState,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { api, API_BASE_URL } from "../../src/services/api";
import { useAuthStore } from "../../src/stores/authStore";
import { UnpaidBookingRecord, PaymentLedgerData } from "../../src/types";
import { safeBack } from "../../src/utils/navigation";
import {
  CreditCard,
  Receipt,
  ShieldCheck,
  Clock,
  AlertTriangle,
  ChevronLeft,
  QrCode,
  Banknote,
  X,
  Lock,
} from "lucide-react-native";
import { formatIstDate } from "../../src/utils/dates";

export default function MobilePaymentsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ bookingId?: string; autoPay?: string }>();
  const { isAuthenticated, isLoading: authLoading } = useAuthStore();
  const [data, setData] = useState<PaymentLedgerData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [selectedBooking, setSelectedBooking] = useState<UnpaidBookingRecord | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"gateway" | "upi" | "handover_cod">("gateway");
  const [paymentOption, setPaymentOption] = useState<"advance" | "full">("advance");
  const [minAdvancePct, setMinAdvancePct] = useState<number>(20);
  const [utrNumber, setUtrNumber] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const hasHandledAutoPayRef = useRef(false);

  const fetchPayments = async () => {
    try {
      const [res, settingsRes] = await Promise.all([
        api.payments.getMyPayments(),
        api.cms.getSettings(),
      ]);
      if (res.success && res.data) {
        setData(res.data);
      }
      const pct = settingsRes?.data?.bookingPayment?.minAdvancePercentage;
      if (typeof pct === "number" && pct > 0 && pct < 100) {
        setMinAdvancePct(pct);
      }
    } catch {
      // Ignore transient errors
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.replace("/account/login" as any);
      return;
    }
    fetchPayments();
  }, [authLoading, isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      if (isAuthenticated) fetchPayments();
    }, [isAuthenticated])
  );

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && isAuthenticated) {
        fetchPayments();
      }
    });
    return () => sub.remove();
  }, [isAuthenticated]);

  useEffect(() => {
    hasHandledAutoPayRef.current = false;
  }, [params.bookingId, params.autoPay]);

  useEffect(() => {
    if (selectedBooking) {
      setPaymentOption("advance");
      setUtrNumber("");
    }
  }, [selectedBooking?.id]);

  useEffect(() => {
    if (hasHandledAutoPayRef.current) return;
    const bookings = data?.unpaidBookings;
    if (bookings && bookings.length > 0) {
      if (params.bookingId) {
        const found = bookings.find(
          (b: UnpaidBookingRecord) =>
            String(b.id) === String(params.bookingId) || b.booking_code === params.bookingId
        );
        if (found) {
          hasHandledAutoPayRef.current = true;
          setSelectedBooking(found);
          return;
        }
      }
      if (params.autoPay === "true") {
        hasHandledAutoPayRef.current = true;
        setSelectedBooking(bookings[0]);
      }
    }
  }, [data, params.bookingId, params.autoPay]);

  const computePayable = (booking: UnpaidBookingRecord | null) => {
    if (!booking) return { remainingAmt: 0, advanceAmt: 0, payableNow: 0, hasPartial: false };
    const totalAmt = Number(booking.total_amount || 0);
    const paidAmt = Number(booking.totalPaid || 0);
    const remainingAmt = Math.max(0, totalAmt - paidAmt);
    const advanceAmt = Math.max(1, Math.min(remainingAmt, Math.round((totalAmt * minAdvancePct) / 100)));
    const effectiveOption = paidAmt > 0 ? "full" : paymentOption;
    const payableNow = effectiveOption === "advance" ? advanceAmt : remainingAmt;
    return { remainingAmt, advanceAmt, payableNow, hasPartial: paidAmt > 0, effectiveOption };
  };

  const handleExecutePayment = async () => {
    if (!selectedBooking) return;
    if (paymentMethod === "upi" && utrNumber.trim().length < 8) {
      Alert.alert("UTR Required", "Please enter a valid UPI transaction reference (min 8 chars).");
      return;
    }

    const { payableNow, effectiveOption } = computePayable(selectedBooking);

    setIsSubmitting(true);
    try {
      if (paymentMethod === "gateway") {
        const orderRes = await api.payments.createRazorpayOrder({
          bookingId: selectedBooking.id,
          paymentOption: effectiveOption || "advance",
        });
        if (!orderRes.success || !orderRes.data) {
          Alert.alert("Payment Error", orderRes.error || "Unable to initialize Razorpay order.");
          return;
        }
        if (!orderRes.data.isMock) {
          const checkoutUrl = orderRes.data.checkoutUrl
            ? `${API_BASE_URL}${orderRes.data.checkoutUrl}`
            : `${API_BASE_URL}/account/payments?bookingId=${selectedBooking.id}&checkout=1`;
          const browserRes = await WebBrowser.openAuthSessionAsync(checkoutUrl, "primerides://");
          if (browserRes.type === "cancel" || browserRes.type === "dismiss") {
            Alert.alert(
              "Checkout Closed",
              "Checking latest payment status. If you completed the payment, it will reflect shortly."
            );
          }
          setSelectedBooking(null);
          fetchPayments();
          return;
        }
        const simRes = await api.payments.submitPayment({
          bookingId: selectedBooking.id,
          paymentMethod: "gateway",
          paymentOption: effectiveOption || "advance",
          transactionRef: orderRes.data.orderId,
          amount: payableNow,
          notes: `Mobile Sandbox Payment (${effectiveOption})`,
        });
        if (simRes.success) {
          Alert.alert(
            "Payment Captured",
            simRes.message || "Sandbox payment captured successfully!",
            [{ text: "OK", onPress: () => setSelectedBooking(null) }]
          );
          fetchPayments();
        } else {
          Alert.alert("Payment Failed", simRes.error || "Unable to complete transaction.");
        }
        return;
      }

      const res = await api.payments.submitPayment({
        bookingId: selectedBooking.id,
        paymentMethod,
        paymentOption: effectiveOption || "advance",
        transactionRef: paymentMethod === "upi" ? utrNumber.trim() : undefined,
        amount: payableNow,
        notes: `Mobile App Payment via ${paymentMethod.toUpperCase()}`,
      });

      if (res.success) {
        Alert.alert(
          paymentMethod === "upi" ? "UTR Submitted" : "Handover Payment Scheduled",
          res.message || "Payment recorded. Our concierge team will verify and confirm shortly.",
          [{ text: "OK", onPress: () => setSelectedBooking(null) }]
        );
        fetchPayments();
      } else {
        Alert.alert("Payment Failed", res.error || "Unable to complete transaction.");
      }
    } catch (err: any) {
      Alert.alert("Error", err.message || "Network error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const payments = data?.payments || [];
  const unpaidBookings = data?.unpaidBookings || [];
  const stats = data?.stats || {
    totalCaptured: 0,
    totalAuthorized: 0,
    totalRefunded: 0,
    totalTransactions: 0,
  };
  const modalAmounts = computePayable(selectedBooking);

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => safeBack(router, "/(tabs)/bookings")}
        >
          <ChevronLeft size={20} color="#090e1a" />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Payments &amp; Ledger</Text>
        <View style={{ width: 64 }} />
      </View>

      {isLoading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#c59b27" />
          <Text style={styles.loadingText}>Loading payment ledger...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + 20 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                setIsRefreshing(true);
                fetchPayments();
              }}
              tintColor="#c59b27"
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {/* Stats */}
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <View style={styles.statHeader}>
                <Text style={styles.statLabel}>Settled</Text>
                <CreditCard size={13} color="#16a34a" />
              </View>
              <Text style={styles.statValue}>₹{stats.totalCaptured.toLocaleString("en-IN")}</Text>
            </View>
            <View style={styles.statCard}>
              <View style={styles.statHeader}>
                <Text style={styles.statLabel}>Deposits</Text>
                <Clock size={13} color="#2563eb" />
              </View>
              <Text style={styles.statValue}>₹{stats.totalAuthorized.toLocaleString("en-IN")}</Text>
            </View>
            <View style={styles.statCard}>
              <View style={styles.statHeader}>
                <Text style={styles.statLabel}>Refunded</Text>
                <ShieldCheck size={13} color="#9333ea" />
              </View>
              <Text style={styles.statValue}>₹{stats.totalRefunded.toLocaleString("en-IN")}</Text>
            </View>
          </View>

          {/* Pending Bookings */}
          {unpaidBookings.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <AlertTriangle size={16} color="#9a7514" />
                <Text style={styles.sectionTitle}>Pending Payment ({unpaidBookings.length})</Text>
              </View>

              {unpaidBookings.map((b) => {
                const totalAmt = Number(b.total_amount || 0);
                const paidAmt = Number(b.totalPaid || 0);
                const balanceDue = Math.max(0, totalAmt - paidAmt);
                const hasPartial = paidAmt > 0 && balanceDue > 0;
                return (
                <View key={b.id} style={styles.unpaidCard}>
                  <View style={styles.unpaidTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.carName}>{b.car_name || b.car?.name || "Luxury Vehicle"}</Text>
                      <Text style={styles.bookingCode}>
                        Ref: #{b.booking_code}
                        {hasPartial ? ` • Paid ₹${paidAmt.toLocaleString("en-IN")}` : ""}
                      </Text>
                    </View>
                    <View style={styles.amountBadge}>
                      <Text style={styles.amountText}>
                        ₹{balanceDue.toLocaleString("en-IN")}
                      </Text>
                    </View>
                  </View>

                    <View style={styles.dateRow}>
                    <Text style={styles.dateText}>
                      {formatIstDate(b.start_date, { month: "short", day: "numeric" })} →{" "}
                      {formatIstDate(b.end_date, { month: "short", day: "numeric" })}
                    </Text>
                    <Text style={styles.planName}>
                      {hasPartial ? "Balance Due" : b.rental_plan?.name || "Rental Plan"}
                    </Text>
                  </View>

                  {b.hasPendingUtrVerification ? (
                    <View
                      style={{
                        backgroundColor: "#fef3c7",
                        borderColor: "#f59e0b",
                        borderWidth: 1,
                        borderRadius: 10,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        marginBottom: 8,
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: "700", color: "#92400e" }}>
                        Pending Admin UTR Verification
                        {b.pendingUtrRef ? ` (${b.pendingUtrRef})` : ""}
                      </Text>
                    </View>
                  ) : null}

                  <TouchableOpacity
                    style={styles.payNowBtn}
                    onPress={() => {
                      setSelectedBooking(b);
                      setUtrNumber("");
                    }}
                  >
                    <CreditCard size={15} color="#090e1a" />
                    <Text style={styles.payNowBtnText}>
                      {hasPartial ? "Pay Remaining Balance →" : "Choose Payment Option →"}
                    </Text>
                  </TouchableOpacity>
                </View>
                );
              })}
            </View>
          )}

          {/* Transaction History */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Receipt size={16} color="#9a7514" />
              <Text style={styles.sectionTitle}>Transaction History ({payments.length})</Text>
            </View>

            {payments.length === 0 ? (
              <View style={styles.emptyCard}>
                <Receipt size={34} color="#cbd5e1" style={{ marginBottom: 8 }} />
                <Text style={styles.emptyTitle}>No Transactions Yet</Text>
                <Text style={styles.emptySubtitle}>
                  Your Razorpay payments, UPI settlements, and deposit refunds appear here.
                </Text>
              </View>
            ) : (
              payments.map((p) => {
                const isCaptured = p.status === "captured" || p.status === "successful";
                const isRefunded = p.status === "refunded";
                return (
                  <View key={p.id} style={styles.paymentCard}>
                    <View style={styles.paymentIconWrap}>
                      {p.payment_method === "upi" ? (
                        <QrCode size={16} color="#9a7514" />
                      ) : p.payment_method === "handover_cod" ? (
                        <Banknote size={16} color="#16a34a" />
                      ) : (
                        <CreditCard size={16} color="#2563eb" />
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.paymentCar}>
                        {p.booking?.car?.name || p.booking?.car_name || "Rental Package"}
                      </Text>
                      <Text style={styles.paymentMeta}>
                        #{p.transaction_ref || p.gateway_payment_id || `PAY_${p.id}`} •{" "}
                        {formatIstDate(p.created_at, { month: "short", day: "numeric", year: "numeric" })}
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={[styles.paymentAmount, isRefunded && { color: "#7e22ce" }]}>
                        {isRefunded ? "+" : ""}₹{Number(p.amount).toLocaleString("en-IN")}
                      </Text>
                      <View
                        style={[
                          styles.statusBadge,
                          isCaptured && styles.badgeSuccess,
                          isRefunded && styles.badgePurple,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeText,
                            isCaptured && { color: "#15803d" },
                            isRefunded && { color: "#7e22ce" },
                          ]}
                        >
                          {p.status.toUpperCase()}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </View>

          <View style={styles.securityBox}>
            <ShieldCheck size={18} color="#16a34a" />
            <View style={{ flex: 1 }}>
              <Text style={styles.securityTitle}>100% Refundable Security Deposits</Text>
              <Text style={styles.securityText}>
                Deposits are refunded back to your original payment method within 48 hours of return check-in.
              </Text>
            </View>
          </View>
        </ScrollView>
      )}

      {/* Checkout Modal */}
      <Modal
        visible={!!selectedBooking}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedBooking(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, 20) + 12 }]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Complete Payment</Text>
                <Text style={styles.modalSub}>
                  Booking #{selectedBooking?.booking_code} • Balance ₹
                  {modalAmounts.remainingAmt.toLocaleString("en-IN")}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedBooking(null)}>
                <X size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            {!modalAmounts.hasPartial && (
              <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
                {([
                  { key: "advance" as const, label: `${minAdvancePct}% Advance (₹${modalAmounts.advanceAmt.toLocaleString("en-IN")})` },
                  { key: "full" as const, label: `100% Full (₹${modalAmounts.remainingAmt.toLocaleString("en-IN")})` },
                ]).map((opt) => (
                  <TouchableOpacity
                    key={opt.key}
                    onPress={() => setPaymentOption(opt.key)}
                    style={[styles.optChip, paymentOption === opt.key && styles.optChipActive]}
                  >
                    <Text
                      style={[
                        styles.optChipText,
                        paymentOption === opt.key && styles.optChipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View style={{ gap: 8, marginBottom: 14 }}>
              {[
                {
                  id: "gateway" as const,
                  label: "Razorpay (UPI, Cards, NetBanking)",
                  hint: "256-bit SSL Checkout in secure browser",
                  icon: CreditCard,
                },
                {
                  id: "upi" as const,
                  label: "Direct UPI / UTR Reference",
                  hint: "Verified by PrimeRides accounts team",
                  icon: QrCode,
                },
                {
                  id: "handover_cod" as const,
                  label: "Pay at Handover (Cash / POS)",
                  hint: "Pay executive at car key delivery",
                  icon: Banknote,
                },
              ].map((m) => {
                const IconComp = m.icon;
                const active = paymentMethod === m.id;
                return (
                  <TouchableOpacity
                    key={m.id}
                    style={[styles.methodOption, active && styles.methodOptionActive]}
                    onPress={() => setPaymentMethod(m.id)}
                  >
                    <IconComp size={18} color={active ? "#9a7514" : "#64748b"} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.methodLabel}>{m.label}</Text>
                      <Text style={styles.methodHint}>{m.hint}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {paymentMethod === "upi" && (
              <View style={{ marginBottom: 14 }}>
                <Text style={styles.inputLabel}>Enter 12-Digit UPI UTR Reference *</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. 405912839201"
                  placeholderTextColor="#94a3b8"
                  value={utrNumber}
                  onChangeText={setUtrNumber}
                  keyboardType="numeric"
                />
              </View>
            )}

            <TouchableOpacity
              style={[styles.confirmBtn, isSubmitting && { opacity: 0.6 }]}
              onPress={handleExecutePayment}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#090e1a" />
              ) : (
                <>
                  <Lock size={15} color="#090e1a" />
                  <Text style={styles.confirmBtnText}>
                    {paymentMethod === "handover_cod"
                      ? "Schedule Handover Collection"
                      : `Pay ₹${modalAmounts.payableNow.toLocaleString("en-IN")}`}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  centerContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { color: "#64748b", fontSize: 13, marginTop: 10 },
  header: {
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
  headerTitle: { color: "#090e1a", fontSize: 16, fontWeight: "800" },
  scrollContent: { padding: 16 },
  statsRow: { flexDirection: "row", gap: 8, marginBottom: 18 },
  statCard: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  statHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  statLabel: { color: "#64748b", fontSize: 10.5, fontWeight: "700", textTransform: "uppercase" },
  statValue: { color: "#090e1a", fontSize: 15, fontWeight: "800", marginTop: 6 },
  section: { marginBottom: 18 },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 10 },
  sectionTitle: { color: "#090e1a", fontSize: 15, fontWeight: "800" },
  unpaidCard: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.45)",
    marginBottom: 10,
  },
  unpaidTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  carName: { color: "#090e1a", fontSize: 15.5, fontWeight: "800" },
  bookingCode: { color: "#9a7514", fontSize: 11.5, fontWeight: "700", marginTop: 2 },
  amountBadge: {
    backgroundColor: "#fffbeb",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  amountText: { color: "#090e1a", fontSize: 14, fontWeight: "800" },
  dateRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginVertical: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#f1f5f9",
  },
  dateText: { color: "#475569", fontSize: 12, fontWeight: "600" },
  planName: { color: "#64748b", fontSize: 12, fontWeight: "700" },
  payNowBtn: {
    backgroundColor: "#e2b444",
    paddingVertical: 11,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  payNowBtnText: { color: "#090e1a", fontSize: 13, fontWeight: "800" },
  emptyCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  emptyTitle: { color: "#090e1a", fontSize: 14.5, fontWeight: "800" },
  emptySubtitle: { color: "#64748b", fontSize: 12, textAlign: "center", marginTop: 4 },
  paymentCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 8,
  },
  paymentIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
  },
  paymentCar: { color: "#090e1a", fontSize: 13.5, fontWeight: "800" },
  paymentMeta: { color: "#64748b", fontSize: 11, marginTop: 2 },
  paymentAmount: { color: "#090e1a", fontSize: 14, fontWeight: "800" },
  statusBadge: {
    marginTop: 3,
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgeSuccess: { backgroundColor: "#f0fdf4" },
  badgePurple: { backgroundColor: "#f5f3ff" },
  statusBadgeText: { color: "#475569", fontSize: 9.5, fontWeight: "800" },
  securityBox: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: "#f0fdf4",
    borderWidth: 1,
    borderColor: "#bbf7d0",
    borderRadius: 14,
    padding: 14,
  },
  securityTitle: { color: "#15803d", fontSize: 13, fontWeight: "800" },
  securityText: { color: "#166534", fontSize: 11.5, marginTop: 2, lineHeight: 16 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(9, 14, 26, 0.55)", justifyContent: "flex-end" },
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
    marginBottom: 16,
  },
  modalTitle: { color: "#090e1a", fontSize: 17, fontWeight: "800" },
  modalSub: { color: "#64748b", fontSize: 12.5, marginTop: 2 },
  optChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  optChipActive: { backgroundColor: "#fffbeb", borderColor: "#c59b27" },
  optChipText: { color: "#475569", fontSize: 11.5, fontWeight: "700" },
  optChipTextActive: { color: "#856404", fontWeight: "800" },
  methodOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 13,
    borderRadius: 13,
  },
  methodOptionActive: { backgroundColor: "#fffbeb", borderColor: "#c59b27" },
  methodLabel: { color: "#090e1a", fontSize: 13.5, fontWeight: "800" },
  methodHint: { color: "#64748b", fontSize: 11, marginTop: 2 },
  inputLabel: { color: "#334155", fontSize: 12, fontWeight: "700", marginBottom: 6 },
  textInput: {
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#090e1a",
    fontSize: 13.5,
  },
  confirmBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#e2b444",
    paddingVertical: 14,
    borderRadius: 13,
  },
  confirmBtnText: { color: "#090e1a", fontSize: 14.5, fontWeight: "800" },
});
