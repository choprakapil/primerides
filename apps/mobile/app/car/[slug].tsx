import React, { useEffect, useState, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
  TextInput,
  Switch,
  Modal,
  Linking,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api, API_BASE_URL } from "../../src/services/api";
import { useAuthStore } from "../../src/stores/authStore";
import { useCmsStore, openWhatsappChat } from "../../src/stores/cmsStore";
import { Car, RentalPlan } from "../../src/types";
import { safeBack } from "../../src/utils/navigation";
import {
  Users,
  Fuel,
  Gauge,
  ShieldCheck,
  Calendar,
  MapPin,
  CheckCircle,
  AlertTriangle,
  Sparkles,
  Zap,
  CreditCard,
  ChevronLeft,
  MessageCircle,
  FileText,
  X,
  Check,
} from "lucide-react-native";
import { formatIstDate } from "../../src/utils/dates";

const HOURS_24 = Array.from({ length: 24 }, (_, h) => h);

function formatHour12(hour24: number) {
  const period = hour24 >= 12 ? "PM" : "AM";
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${h12}:00 ${period}`;
}

export default function CarDetailScreen() {
  const { slug, planId, mode } = useLocalSearchParams<{
    slug: string;
    planId?: string;
    mode?: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuthStore();

  const [car, setCar] = useState<Car | null>(null);
  const [activeImage, setActiveImage] = useState<string>("");
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingSuccessCode, setBookingSuccessCode] = useState<string | null>(null);
  const [bookingSuccessId, setBookingSuccessId] = useState<number | null>(null);
  const [bookingSuccessAmount, setBookingSuccessAmount] = useState<number | null>(null);
  const [conflictError, setConflictError] = useState<string | null>(null);

  // Commercial Terms & Live Site Config from CMS Store
  const {
    whatsappDigits,
    gstRatePercentage: cmsGst,
    defaultChauffeurRatePerDay: cmsChauffeur,
    commercialTerms,
    promotions,
    selectedPromoCode,
  } = useCmsStore();

  const [showTermsModal, setShowTermsModal] = useState(false);
  const termsTitle = commercialTerms.title || "Key Commercial Terms";
  const termsPoints = commercialTerms.points;

  // Booking Form State
  const [chauffeurRatePerDay, setChauffeurRatePerDay] = useState(cmsChauffeur || 1500);
  const gstRatePct = cmsGst || 18;
  const [withChauffeur, setWithChauffeur] = useState(false);
  const [pickupDayOffset, setPickupDayOffset] = useState(1);
  const [pickupHour, setPickupHour] = useState(10);
  const [customDurationDays, setCustomDurationDays] = useState<number | null>(null);
  const [monthlyCount, setMonthlyCount] = useState(1);
  const [couponCode, setCouponCode] = useState(selectedPromoCode || "");
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [appliedCouponCode, setAppliedCouponCode] = useState<string | null>(null);
  const [pickupLocation, setPickupLocation] = useState("");
  const [dropLocation, setDropLocation] = useState("");
  const [isDoorstepDelivery, setIsDoorstepDelivery] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<{ id: string; label: string; address: string }[]>([]);

  useEffect(() => {
    if (!isAuthenticated) return;
    api.customer
      .getPreferences()
      .then((res) => {
        if (res.success && Array.isArray(res.data?.savedAddresses)) {
          setSavedAddresses(res.data.savedAddresses);
        }
      })
      .catch(() => {});
  }, [isAuthenticated]);

  useEffect(() => {
    if (cmsChauffeur && !car?.chauffeur_rate_per_day) {
      setChauffeurRatePerDay(cmsChauffeur);
    }
  }, [cmsChauffeur, car?.chauffeur_rate_per_day]);

  useEffect(() => {
    if (!slug) return;
    setIsLoading(true);
    api.fleet.getCarBySlug(slug).then((res) => {
      if (res.success && res.data) {
        setCar(res.data);
        setActiveImage(res.data.primary_image || "");
        if (res.data.chauffeur_rate_per_day != null) {
          setChauffeurRatePerDay(Number(res.data.chauffeur_rate_per_day));
        }
        if (res.data.rental_mode === "chauffeur") {
          setWithChauffeur(true);
        }
        if (res.data.rental_plans && res.data.rental_plans.length > 0) {
          const requestedId = planId ? Number(planId) : null;
          const byId = requestedId
            ? res.data.rental_plans.find((p) => p.id === requestedId)
            : null;
          const byMode =
            mode === "monthly"
              ? res.data.rental_plans.find(
                  (p) =>
                    String(p.plan_type || "").toLowerCase().includes("month") ||
                    String(p.name || "").toLowerCase().includes("month") ||
                    Number(p.duration_days || 0) >= 28
                )
              : null;
          setSelectedPlanId((byId || byMode || res.data.rental_plans[0]).id);
        }
        if (res.data.location) {
          setPickupLocation(`${res.data.location.name} Hub`);
          setDropLocation(`${res.data.location.name} Hub`);
        }
      }
      setIsLoading(false);
    });
  }, [slug]);

  const galleryList = useMemo(() => {
    if (!car) return [];
    const list = [car.primary_image, ...(Array.isArray(car.gallery_images) ? car.gallery_images : [])].filter(
      Boolean
    );
    return Array.from(new Set(list));
  }, [car]);

  const selectedPlan: RentalPlan | undefined = useMemo(() => {
    if (!car || !car.rental_plans) return undefined;
    return car.rental_plans.find((p) => p.id === selectedPlanId) || car.rental_plans[0];
  }, [car, selectedPlanId]);

  const isSelectedMonthly = useMemo(() => {
    if (!selectedPlan) return false;
    const pt = String(selectedPlan.plan_type || "").toLowerCase();
    const nm = String(selectedPlan.name || "").toLowerCase();
    return pt.includes("month") || nm.includes("month") || Number(selectedPlan.duration_days || 0) >= 28;
  }, [selectedPlan]);

  const effectiveDurationDays = useMemo(() => {
    if (isSelectedMonthly) {
      return Math.max(1, monthlyCount) * 30;
    }
    const minPlanDays = selectedPlan?.duration_days || 1;
    if (customDurationDays && customDurationDays >= minPlanDays) return customDurationDays;
    return minPlanDays;
  }, [selectedPlan, isSelectedMonthly, monthlyCount, customDurationDays]);

  const { startDate, endDate, startFormatted, endFormatted } = useMemo(() => {
    const start = new Date();
    start.setDate(start.getDate() + pickupDayOffset);
    start.setHours(pickupHour, 0, 0, 0);
    const end = new Date(start.getTime() + 86400000 * effectiveDurationDays);
    return {
      startDate: start.toISOString(),
      endDate: end.toISOString(),
      startFormatted: `${formatIstDate(start, { month: "short", day: "numeric" })} • ${formatHour12(pickupHour)}`,
      endFormatted: `${formatIstDate(end, { month: "short", day: "numeric" })} • ${formatHour12(pickupHour)}`,
    };
  }, [effectiveDurationDays, pickupDayOffset, pickupHour]);

  const priceEstimate = useMemo(() => {
    if (!selectedPlan) return { base: 0, chauffeur: 0, gst: 0, deposit: 0, discount: 0, total: 0, freeKm: 0 };
    const units = isSelectedMonthly ? Math.max(1, monthlyCount) : 1;
    const base = Math.round(Number(selectedPlan.price) * units);
    const chauffeur = withChauffeur ? chauffeurRatePerDay * effectiveDurationDays : 0;
    const taxable = Math.max(0, base + chauffeur - couponDiscount);
    const gst = Math.round((taxable * gstRatePct) / 100);
    const deposit = Number(selectedPlan.security_deposit || 5000);
    const total = taxable + gst + deposit;
    const freeKm = Number(selectedPlan.free_km || 0) * units;
    return { base, chauffeur, gst, deposit, discount: couponDiscount, total, freeKm };
  }, [
    selectedPlan,
    isSelectedMonthly,
    monthlyCount,
    effectiveDurationDays,
    withChauffeur,
    chauffeurRatePerDay,
    couponDiscount,
    gstRatePct,
  ]);

  const handleApplyCoupon = async () => {
    const clean = couponCode.trim().toUpperCase();
    if (!clean) return;
    const res = await api.coupons.validate({
      code: clean,
      amount: priceEstimate.base + priceEstimate.chauffeur,
    });
    if (res.success && res.data) {
      setAppliedCouponCode(res.data.code);
      setCouponDiscount(Number(res.data.discountAmount || 0));
      Alert.alert("Promo Applied", `Saved ₹${Number(res.data.discountAmount || 0).toLocaleString("en-IN")} with ${res.data.code}!`);
    } else {
      setAppliedCouponCode(null);
      setCouponDiscount(0);
      Alert.alert("Invalid Code", res.error || "Coupon could not be applied.");
    }
  };

  const handleBookingSubmit = async () => {
    setConflictError(null);

    if (!isAuthenticated) {
      Alert.alert(
        "Sign In Required",
        "Sign in with Mobile OTP in seconds to reserve this vehicle.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Sign In", onPress: () => router.push("/account/login" as any) },
        ]
      );
      return;
    }

    if (!car || !selectedPlan) return;

    setIsSubmitting(true);
    try {
      const res = await api.bookings.createBooking({
        carId: car.id,
        rentalPlanId: selectedPlan.id,
        locationId: car.location_id || undefined,
        startDate,
        endDate,
        pickupLocation: isDoorstepDelivery
          ? `Doorstep Delivery: ${pickupLocation || car.location?.name || "Customer Address"}`
          : pickupLocation || car.location?.name || "Pickup Hub",
        dropLocation: isDoorstepDelivery
          ? `Doorstep Return: ${dropLocation || pickupLocation || car.location?.name || "Customer Address"}`
          : dropLocation || car.location?.name || "Pickup Hub",
        withChauffeur,
        couponCode: appliedCouponCode || undefined,
      });

      if (res.success && res.data) {
        setBookingSuccessCode(res.data.booking_code);
        setBookingSuccessId(res.data.id);
        setBookingSuccessAmount(Number(res.data.total_amount));
      } else {
        const errorMsg = res.error || "Reservation request could not be completed.";
        if (errorMsg.toLowerCase().includes("conflict") || errorMsg.toLowerCase().includes("already reserved")) {
          setConflictError(errorMsg);
        } else {
          Alert.alert("Booking Error", errorMsg);
        }
      }
    } catch (err: any) {
      Alert.alert("Submission Error", err.message || "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const resolveImageUrl = (path?: string) => {
    if (!path) return "https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800&auto=format&fit=crop";
    if (path.startsWith("http://") || path.startsWith("https://")) return path;
    return `${API_BASE_URL}${path}`;
  };

  if (isLoading || !car) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.navBar}>
          <TouchableOpacity onPress={() => safeBack(router)} style={styles.navBackBtn}>
            <ChevronLeft size={20} color="#090e1a" />
            <Text style={styles.navBackText}>Fleet</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#c59b27" />
          <Text style={styles.loadingText}>Loading vehicle details...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Sticky Top Back & Concierge Header */}
      <View style={[styles.navBar, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => safeBack(router)} style={styles.navBackBtn}>
          <ChevronLeft size={20} color="#090e1a" />
          <Text style={styles.navBackText}>Fleet</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle} numberOfLines={1}>
          {car.brand} {car.name}
        </Text>
        <TouchableOpacity
          style={styles.navWaBtn}
          onPress={() =>
            openWhatsappChat(
              whatsappDigits,
              `Hi PrimeRides, I want to book ${car.brand} ${car.name}.`
            )
          }
        >
          <MessageCircle size={15} color="#ffffff" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) + 20 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Vehicle Image */}
        <View style={styles.imageContainer}>
          <Image
            source={{ uri: resolveImageUrl(activeImage || car.primary_image) }}
            style={styles.heroImage}
            resizeMode="cover"
          />
          {car.badge ? (
            <View style={styles.badge}>
              <Sparkles size={11} color="#090e1a" style={{ marginRight: 4 }} />
              <Text style={styles.badgeText}>{car.badge}</Text>
            </View>
          ) : null}
          {car.location ? (
            <View style={styles.locationTag}>
              <MapPin size={11} color="#e2b444" style={{ marginRight: 4 }} />
              <Text style={styles.locationTagText}>{car.location.name}</Text>
            </View>
          ) : null}
        </View>

        {/* Multi-image Strip if gallery exists */}
        {galleryList.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.thumbRow}
          >
            {galleryList.map((imgPath, idx) => {
              const selected = (activeImage || car.primary_image) === imgPath;
              return (
                <TouchableOpacity
                  key={`${imgPath}-${idx}`}
                  onPress={() => setActiveImage(imgPath)}
                  style={[styles.thumbWrap, selected && styles.thumbWrapActive]}
                >
                  <Image
                    source={{ uri: resolveImageUrl(imgPath) }}
                    style={styles.thumbImg}
                    resizeMode="cover"
                  />
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        <View style={styles.content}>
          {/* Title & Location */}
          <View style={styles.header}>
            <Text style={styles.brandText}>{car.brand.toUpperCase()}</Text>
            <Text style={styles.titleText}>{car.name}</Text>
            {car.location ? (
              <View style={styles.cityLocationRow}>
                <MapPin size={13} color="#9a7514" />
                <Text style={styles.cityLocationText}>
                  {car.location.name} ({car.location.city})
                </Text>
              </View>
            ) : null}
          </View>

          {/* Specs Grid */}
          <View style={styles.specsGrid}>
            <View style={styles.specBox}>
              <Users size={16} color="#9a7514" />
              <Text style={styles.specValue}>{car.seats} Pax</Text>
              <Text style={styles.specLabel}>Seats</Text>
            </View>
            <View style={styles.specBox}>
              <Gauge size={16} color="#9a7514" />
              <Text style={styles.specValue}>{car.transmission}</Text>
              <Text style={styles.specLabel}>Gearbox</Text>
            </View>
            <View style={styles.specBox}>
              <Fuel size={16} color="#9a7514" />
              <Text style={styles.specValue}>{car.fuel_type}</Text>
              <Text style={styles.specLabel}>Fuel</Text>
            </View>
            <View style={styles.specBox}>
              <ShieldCheck size={16} color="#16a34a" />
              <Text style={styles.specValue}>
                ₹{Number(selectedPlan?.security_deposit || 5000).toLocaleString("en-IN")}
              </Text>
              <Text style={styles.specLabel}>Deposit</Text>
            </View>
          </View>

          {/* Vehicle Description & Features from DB */}
          {(car.description || (Array.isArray(car.features) && car.features.length > 0)) ? (
            <View style={styles.featuresCard}>
              {car.description ? (
                <Text style={styles.carDescText}>{car.description}</Text>
              ) : null}
              {Array.isArray(car.features) && car.features.length > 0 ? (
                <View style={styles.featuresWrap}>
                  {car.features.map((feat, idx) => (
                    <View key={`${feat}-${idx}`} style={styles.featureChip}>
                      <Check size={11} color="#16a34a" />
                      <Text style={styles.featureChipText}>{feat}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}

          {bookingSuccessCode ? (
            <View style={styles.successCard}>
              <CheckCircle size={40} color="#16a34a" style={{ marginBottom: 8 }} />
              <Text style={styles.successTitle}>Reservation Created!</Text>
              <Text style={styles.successSub}>
                Pending payment — complete your advance or full payment to confirm{" "}
                <Text style={styles.codeHighlight}>{bookingSuccessCode}</Text>.
              </Text>

              {bookingSuccessAmount ? (
                <View style={styles.payableSummaryBox}>
                  <Text style={styles.payableSummaryLabel}>Rental Payable Total</Text>
                  <Text style={styles.payableSummaryVal}>
                    ₹{bookingSuccessAmount.toLocaleString("en-IN")}
                  </Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={styles.instantPayBtn}
                onPress={() =>
                  router.push({
                    pathname: "/account/payments",
                    params: {
                      bookingId: bookingSuccessId ? String(bookingSuccessId) : bookingSuccessCode,
                      autoPay: "true",
                    },
                  } as any)
                }
              >
                <CreditCard size={18} color="#090e1a" style={{ marginRight: 8 }} />
                <Text style={styles.instantPayBtnText}>Proceed to Payment (Razorpay / UPI) →</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.viewBookingsSecondaryBtn}
                onPress={() => router.replace("/(tabs)/bookings" as any)}
              >
                <Text style={styles.viewBookingsSecondaryText}>View in My Rides</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.bookingCard}>
              <Text style={styles.bookingCardTitle}>Choose Rental Plan</Text>

              {conflictError ? (
                <View style={styles.conflictBanner}>
                  <AlertTriangle size={16} color="#dc2626" style={{ marginRight: 6 }} />
                  <Text style={styles.conflictText}>{conflictError}</Text>
                </View>
              ) : null}

              {/* Rental Plans */}
              <View style={styles.plansContainer}>
                {car.rental_plans?.map((plan) => {
                  const isSelected = selectedPlan?.id === plan.id;
                  return (
                    <TouchableOpacity
                      key={plan.id}
                      style={[styles.planOptionCard, isSelected && styles.planOptionCardActive]}
                      onPress={() => setSelectedPlanId(plan.id)}
                      activeOpacity={0.85}
                    >
                      <View style={styles.planHeaderRow}>
                        <View style={styles.planNameBox}>
                          <Zap
                            size={13}
                            color={isSelected ? "#090e1a" : "#9a7514"}
                            style={{ marginRight: 4 }}
                          />
                          <Text style={[styles.planNameText, isSelected && styles.planNameTextActive]}>
                            {plan.name}
                          </Text>
                        </View>
                        <Text style={[styles.planPriceText, isSelected && styles.planPriceTextActive]}>
                          ₹{Number(plan.price).toLocaleString("en-IN")}
                        </Text>
                      </View>
                      <View style={styles.planMetaRow}>
                        <Text style={styles.planMetaText}>
                          {plan.free_km.toLocaleString("en-IN")} Free KM • ₹{Number(plan.extra_km_rate)}/extra km
                        </Text>
                        <Text style={styles.planDurationText}>
                          {plan.duration_days} {plan.duration_days === 1 ? "day" : "days"}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Pickup Day, 12h Hour & Duration */}
              <View style={{ marginBottom: 14, gap: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <Text style={styles.inputLabel}>Pickup Date</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <TouchableOpacity
                      onPress={() => setPickupDayOffset((d) => Math.max(0, d - 1))}
                      disabled={pickupDayOffset <= 0}
                      style={[styles.miniStepBtn, pickupDayOffset <= 0 && { opacity: 0.4 }]}
                    >
                      <Text style={styles.miniStepTxt}>−</Text>
                    </TouchableOpacity>
                    <Text style={{ color: "#090e1a", fontSize: 12, fontWeight: "800" }}>
                      {pickupDayOffset === 0 ? "Today" : `+${pickupDayOffset}d`}
                    </Text>
                    <TouchableOpacity
                      onPress={() => setPickupDayOffset((d) => Math.min(90, d + 1))}
                      style={styles.miniStepBtn}
                    >
                      <Text style={styles.miniStepTxt}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {[
                    { label: "Today", offset: 0 },
                    { label: "Tomorrow", offset: 1 },
                    { label: "+3 Days", offset: 3 },
                    { label: "+7 Days", offset: 7 },
                  ].map((dOpt) => (
                    <TouchableOpacity
                      key={dOpt.offset}
                      onPress={() => setPickupDayOffset(dOpt.offset)}
                      style={[styles.chipBtn, pickupDayOffset === dOpt.offset && styles.chipBtnActive]}
                    >
                      <Text
                        style={[
                          styles.chipBtnText,
                          pickupDayOffset === dOpt.offset && styles.chipBtnTextActive,
                        ]}
                      >
                        {dOpt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.inputLabel}>Pickup Hour (12h AM/PM)</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6 }}
                >
                  {HOURS_24.map((hr) => (
                    <TouchableOpacity
                      key={hr}
                      onPress={() => setPickupHour(hr)}
                      style={[styles.hourChip, pickupHour === hr && styles.hourChipActive]}
                    >
                      <Text style={[styles.hourChipText, pickupHour === hr && styles.hourChipTextActive]}>
                        {formatHour12(hr)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                {isSelectedMonthly ? (
                  <View style={styles.monthlyBox}>
                    <View>
                      <Text style={styles.monthlyTitle}>Monthly Duration</Text>
                      <Text style={styles.monthlySub}>
                        {priceEstimate.freeKm.toLocaleString("en-IN")} KM included • {monthlyCount * 30} days
                      </Text>
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <TouchableOpacity
                        onPress={() => setMonthlyCount((m) => Math.max(1, m - 1))}
                        disabled={monthlyCount <= 1}
                        style={[styles.stepperBtn, monthlyCount <= 1 && { opacity: 0.4 }]}
                      >
                        <Text style={styles.stepperBtnText}>−</Text>
                      </TouchableOpacity>
                      <Text style={styles.stepperVal}>
                        {monthlyCount} {monthlyCount === 1 ? "Mo" : "Mos"}
                      </Text>
                      <TouchableOpacity
                        onPress={() => setMonthlyCount((m) => Math.min(60, m + 1))}
                        disabled={monthlyCount >= 60}
                        style={styles.stepperBtn}
                      >
                        <Text style={styles.stepperBtnText}>+</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                      <Text style={styles.inputLabel}>Trip Duration (Days)</Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <TouchableOpacity
                          onPress={() =>
                            setCustomDurationDays(Math.max(selectedPlan?.duration_days || 1, effectiveDurationDays - 1))
                          }
                          disabled={effectiveDurationDays <= (selectedPlan?.duration_days || 1)}
                          style={[
                            styles.miniStepBtn,
                            effectiveDurationDays <= (selectedPlan?.duration_days || 1) && { opacity: 0.4 },
                          ]}
                        >
                          <Text style={styles.miniStepTxt}>−</Text>
                        </TouchableOpacity>
                        <Text style={{ color: "#090e1a", fontSize: 12, fontWeight: "800" }}>
                          {effectiveDurationDays} {effectiveDurationDays === 1 ? "Day" : "Days"}
                        </Text>
                        <TouchableOpacity
                          onPress={() => setCustomDurationDays(Math.min(29, effectiveDurationDays + 1))}
                          style={styles.miniStepBtn}
                        >
                          <Text style={styles.miniStepTxt}>+</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      {[1, 2, 3, 5, 7].map((days) => (
                        <TouchableOpacity
                          key={days}
                          onPress={() => setCustomDurationDays(days)}
                          style={[
                            styles.chipBtn,
                            effectiveDurationDays === days && styles.chipBtnActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipBtnText,
                              effectiveDurationDays === days && styles.chipBtnTextActive,
                            ]}
                          >
                            {days} {days === 1 ? "Day" : "Days"}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}
              </View>

              {/* Selected Trip Window */}
              <View style={styles.datesSummaryCard}>
                <Calendar size={14} color="#9a7514" style={{ marginRight: 8 }} />
                <Text style={styles.datesSummaryText}>
                  <Text style={{ fontWeight: "800", color: "#090e1a" }}>
                    {startFormatted} → {endFormatted}
                  </Text>
                </Text>
              </View>

              {/* Chauffeur Option */}
              {car.rental_mode !== "self_drive" && (
                <View style={styles.chauffeurRow}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={styles.formLabel}>Professional Chauffeur</Text>
                    <Text style={styles.formSub}>
                      Uniformed driver (+₹{chauffeurRatePerDay.toLocaleString("en-IN")}/day)
                    </Text>
                  </View>
                  <Switch
                    value={car.rental_mode === "chauffeur" ? true : withChauffeur}
                    disabled={car.rental_mode === "chauffeur"}
                    onValueChange={setWithChauffeur}
                    trackColor={{ false: "#cbd5e1", true: "#e2b444" }}
                    thumbColor={withChauffeur ? "#090e1a" : "#ffffff"}
                  />
                </View>
              )}

              {/* Promo Code */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Promo Code (Optional)</Text>
                {promotions.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6, marginBottom: 8 }}
                  >
                    {promotions.map((p) => (
                      <TouchableOpacity
                        key={p.id}
                        onPress={() => setCouponCode(p.code)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 999,
                          backgroundColor: "#fffbeb",
                          borderWidth: 1,
                          borderColor: "rgba(197, 155, 39, 0.45)",
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: "800", color: "#856404" }}>
                          {p.code} •{" "}
                          {p.discountType === "percentage"
                            ? `${p.discountValue}% OFF`
                            : `₹${p.discountValue} OFF`}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <TextInput
                    style={[styles.textInput, { flex: 1 }]}
                    value={couponCode}
                    onChangeText={(t) => setCouponCode(t.toUpperCase())}
                    placeholder="e.g. WELCOME10"
                    placeholderTextColor="#94a3b8"
                    autoCapitalize="characters"
                  />
                  <TouchableOpacity onPress={handleApplyCoupon} style={styles.applyCouponBtn}>
                    <Text style={styles.applyCouponText}>Apply</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Delivery Mode Switch */}
              <View style={styles.chauffeurRow}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.formLabel}>Doorstep / Airport Delivery</Text>
                  <Text style={styles.formSub}>
                    {isDoorstepDelivery ? "Deliver directly to your address below" : "Self pick-up at PrimeRides Hub"}
                  </Text>
                </View>
                <Switch
                  value={isDoorstepDelivery}
                  onValueChange={setIsDoorstepDelivery}
                  trackColor={{ false: "#cbd5e1", true: "#e2b444" }}
                  thumbColor={isDoorstepDelivery ? "#090e1a" : "#ffffff"}
                />
              </View>

              {isDoorstepDelivery && savedAddresses.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6, marginBottom: 10 }}
                >
                  {savedAddresses.map((addr) => (
                    <TouchableOpacity
                      key={addr.id}
                      onPress={() => {
                        setPickupLocation(addr.address);
                        setDropLocation(addr.address);
                      }}
                      style={{
                        paddingHorizontal: 11,
                        paddingVertical: 6,
                        borderRadius: 999,
                        backgroundColor: "#fffbeb",
                        borderWidth: 1,
                        borderColor: "rgba(197, 155, 39, 0.45)",
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "800", color: "#856404" }}>
                        {addr.label}: {addr.address.slice(0, 24)}
                        {addr.address.length > 24 ? "..." : ""}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              {/* Pickup & Drop */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Pickup Location / Delivery Point</Text>
                <TextInput
                  style={styles.textInput}
                  value={pickupLocation}
                  onChangeText={setPickupLocation}
                  placeholder="Enter hub or doorstep address"
                  placeholderTextColor="#94a3b8"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Drop Location</Text>
                <TextInput
                  style={styles.textInput}
                  value={dropLocation}
                  onChangeText={setDropLocation}
                  placeholder="Enter return hub or address"
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* Price Breakdown */}
              <View style={styles.breakdownCard}>
                <View style={styles.breakdownRow}>
                  <Text style={styles.breakdownText}>
                    {selectedPlan?.name || "Rental Plan"} ({priceEstimate.freeKm.toLocaleString("en-IN")} KM)
                  </Text>
                  <Text style={styles.breakdownVal}>₹{priceEstimate.base.toLocaleString("en-IN")}</Text>
                </View>
                {withChauffeur ? (
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownText}>
                      Chauffeur ({effectiveDurationDays} days)
                    </Text>
                    <Text style={styles.breakdownVal}>
                      ₹{priceEstimate.chauffeur.toLocaleString("en-IN")}
                    </Text>
                  </View>
                ) : null}
                {priceEstimate.discount > 0 ? (
                  <View style={styles.breakdownRow}>
                    <Text style={[styles.breakdownText, { color: "#16a34a" }]}>
                      Discount ({appliedCouponCode})
                    </Text>
                    <Text style={[styles.breakdownVal, { color: "#16a34a" }]}>
                      -₹{priceEstimate.discount.toLocaleString("en-IN")}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.breakdownRow}>
                  <Text style={styles.breakdownText}>GST ({gstRatePct}%)</Text>
                  <Text style={styles.breakdownVal}>+₹{priceEstimate.gst.toLocaleString("en-IN")}</Text>
                </View>
                <View style={styles.breakdownRow}>
                  <Text style={styles.breakdownText}>Refundable Deposit</Text>
                  <Text style={styles.breakdownVal}>
                    ₹{priceEstimate.deposit.toLocaleString("en-IN")}
                  </Text>
                </View>
                <View style={[styles.breakdownRow, styles.totalRow]}>
                  <Text style={styles.totalLabel}>Payable Total</Text>
                  <Text style={styles.totalVal}>₹{priceEstimate.total.toLocaleString("en-IN")}</Text>
                </View>
              </View>

              {/* Key Commercial Terms Link */}
              <TouchableOpacity
                style={styles.termsTriggerBtn}
                onPress={() => setShowTermsModal(true)}
              >
                <FileText size={14} color="#9a7514" />
                <Text style={styles.termsTriggerText}>Read {termsTitle}</Text>
              </TouchableOpacity>

              {/* Submit Button */}
              <TouchableOpacity
                style={[styles.submitButton, isSubmitting && { opacity: 0.7 }]}
                onPress={handleBookingSubmit}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <ActivityIndicator color="#090e1a" />
                ) : (
                  <Text style={styles.submitButtonText}>
                    {isAuthenticated ? "Confirm & Reserve Vehicle →" : "Sign In to Book →"}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Key Commercial Terms Modal */}
      <Modal visible={showTermsModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>{termsTitle}</Text>
              <TouchableOpacity onPress={() => setShowTermsModal(false)}>
                <X size={20} color="#64748b" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 300 }}>
              {termsPoints.map((pt, i) => (
                <View key={i} style={styles.termBulletRow}>
                  <Text style={styles.termBulletDot}>•</Text>
                  <Text style={styles.termBulletText}>{pt}</Text>
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setShowTermsModal(false)}
            >
              <Text style={styles.modalCloseBtnText}>Got It</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  centerContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { color: "#64748b", fontSize: 13, marginTop: 10, fontWeight: "600" },
  navBar: {
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    paddingHorizontal: 14,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  navBackBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  navBackText: { color: "#090e1a", fontSize: 13, fontWeight: "700" },
  navTitle: { flex: 1, textAlign: "center", color: "#090e1a", fontSize: 15, fontWeight: "800" },
  navWaBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#16a34a",
    alignItems: "center",
    justifyContent: "center",
  },
  imageContainer: { height: 235, width: "100%", backgroundColor: "#e2e8f0", position: "relative" },
  heroImage: { width: "100%", height: "100%" },
  badge: {
    position: "absolute",
    top: 12,
    left: 12,
    backgroundColor: "#e2b444",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
  },
  badgeText: { color: "#090e1a", fontSize: 10.5, fontWeight: "800" },
  locationTag: {
    position: "absolute",
    bottom: 12,
    left: 12,
    backgroundColor: "rgba(9, 14, 26, 0.88)",
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
  },
  locationTagText: { color: "#ffffff", fontSize: 11, fontWeight: "700" },
  thumbRow: { paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  thumbWrap: {
    width: 64,
    height: 46,
    borderRadius: 10,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "transparent",
  },
  thumbWrapActive: { borderColor: "#c59b27" },
  thumbImg: { width: "100%", height: "100%" },
  content: { padding: 16 },
  header: { marginBottom: 14 },
  brandText: { color: "#9a7514", fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  titleText: { color: "#090e1a", fontSize: 22, fontWeight: "800", marginTop: 2 },
  cityLocationRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4 },
  cityLocationText: { color: "#64748b", fontSize: 12.5, fontWeight: "600" },
  specsGrid: { flexDirection: "row", gap: 8, marginBottom: 18 },
  specBox: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderRadius: 14,
    paddingVertical: 11,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  specValue: { color: "#090e1a", fontSize: 12, fontWeight: "800", marginTop: 5 },
  specLabel: { color: "#64748b", fontSize: 10, fontWeight: "600", marginTop: 1 },
  featuresCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 16,
    gap: 10,
  },
  carDescText: { color: "#475569", fontSize: 12.5, lineHeight: 19 },
  featuresWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  featureChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#f0fdf4",
    borderWidth: 1,
    borderColor: "#bbf7d0",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  featureChipText: { color: "#166534", fontSize: 11, fontWeight: "700" },
  bookingCard: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  bookingCardTitle: { color: "#090e1a", fontSize: 16, fontWeight: "800", marginBottom: 12 },
  conflictBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  conflictText: { color: "#b91c1c", fontSize: 12, flex: 1, fontWeight: "600" },
  plansContainer: { gap: 8, marginBottom: 16 },
  planOptionCard: {
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 14,
    padding: 13,
  },
  planOptionCardActive: {
    backgroundColor: "#fffbeb",
    borderColor: "#c59b27",
    borderWidth: 1.5,
  },
  planHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  planNameBox: { flexDirection: "row", alignItems: "center" },
  planNameText: { color: "#090e1a", fontSize: 14, fontWeight: "800" },
  planNameTextActive: { color: "#090e1a" },
  planPriceText: { color: "#090e1a", fontSize: 15.5, fontWeight: "800" },
  planPriceTextActive: { color: "#9a7514" },
  planMetaRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
  planMetaText: { color: "#64748b", fontSize: 11.5, fontWeight: "600" },
  planDurationText: { color: "#64748b", fontSize: 11.5, fontWeight: "700" },
  inputLabel: { color: "#334155", fontSize: 12, fontWeight: "700", marginBottom: 4 },
  chipBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  chipBtnActive: { backgroundColor: "#090e1a", borderColor: "#090e1a" },
  chipBtnText: { color: "#475569", fontSize: 11.5, fontWeight: "700" },
  chipBtnTextActive: { color: "#ffffff" },
  hourChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  hourChipActive: { backgroundColor: "#e2b444", borderColor: "#c59b27" },
  hourChipText: { color: "#475569", fontSize: 11.5, fontWeight: "700" },
  hourChipTextActive: { color: "#090e1a", fontWeight: "800" },
  monthlyBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.45)",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  monthlyTitle: { color: "#090e1a", fontSize: 12.5, fontWeight: "800" },
  monthlySub: { color: "#64748b", fontSize: 11 },
  stepperBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#090e1a",
    alignItems: "center",
    justifyContent: "center",
  },
  stepperBtnText: { color: "#e2b444", fontSize: 16, fontWeight: "800" },
  stepperVal: { color: "#090e1a", fontSize: 13, fontWeight: "800", minWidth: 52, textAlign: "center" },
  miniStepBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#090e1a",
    alignItems: "center",
    justifyContent: "center",
  },
  miniStepTxt: { color: "#e2b444", fontSize: 14, fontWeight: "800" },
  datesSummaryCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.35)",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    marginBottom: 14,
  },
  datesSummaryText: { color: "#334155", fontSize: 12 },
  chauffeurRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  formLabel: { color: "#090e1a", fontSize: 13, fontWeight: "700" },
  formSub: { color: "#64748b", fontSize: 11, marginTop: 1 },
  inputGroup: { marginBottom: 12 },
  textInput: {
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#090e1a",
    fontSize: 13,
  },
  applyCouponBtn: {
    backgroundColor: "#090e1a",
    paddingHorizontal: 16,
    justifyContent: "center",
    borderRadius: 11,
  },
  applyCouponText: { color: "#e2b444", fontSize: 12.5, fontWeight: "800" },
  breakdownCard: {
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 14,
    padding: 13,
    gap: 7,
    marginBottom: 12,
  },
  breakdownRow: { flexDirection: "row", justifyContent: "space-between" },
  breakdownText: { color: "#475569", fontSize: 12.5, fontWeight: "500" },
  breakdownVal: { color: "#090e1a", fontSize: 12.5, fontWeight: "700" },
  totalRow: { borderTopWidth: 1, borderTopColor: "#e2e8f0", paddingTop: 8, marginTop: 3 },
  totalLabel: { color: "#090e1a", fontSize: 14.5, fontWeight: "800" },
  totalVal: { color: "#9a7514", fontSize: 16, fontWeight: "800" },
  termsTriggerBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    marginBottom: 10,
  },
  termsTriggerText: { color: "#9a7514", fontSize: 12.5, fontWeight: "700", textDecorationLine: "underline" },
  submitButton: {
    backgroundColor: "#e2b444",
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
  },
  submitButtonText: { color: "#090e1a", fontSize: 14.5, fontWeight: "800" },
  successCard: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 22,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#bbf7d0",
  },
  successTitle: { color: "#090e1a", fontSize: 19, fontWeight: "800" },
  successSub: { color: "#475569", fontSize: 13, textAlign: "center", marginTop: 6, lineHeight: 19 },
  codeHighlight: { color: "#9a7514", fontWeight: "800" },
  payableSummaryBox: {
    width: "100%",
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.35)",
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
    marginTop: 14,
  },
  payableSummaryLabel: { color: "#64748b", fontSize: 11, fontWeight: "700", textTransform: "uppercase" },
  payableSummaryVal: { color: "#090e1a", fontSize: 20, fontWeight: "800", marginTop: 2 },
  instantPayBtn: {
    width: "100%",
    marginTop: 14,
    backgroundColor: "#e2b444",
    paddingVertical: 13,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  instantPayBtnText: { color: "#090e1a", fontSize: 13.5, fontWeight: "800" },
  viewBookingsSecondaryBtn: { marginTop: 12, paddingVertical: 8 },
  viewBookingsSecondaryText: { color: "#475569", fontSize: 12.5, fontWeight: "700" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(9, 14, 26, 0.55)",
    justifyContent: "center",
    padding: 20,
  },
  modalBox: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 18,
  },
  modalHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  modalTitle: { color: "#090e1a", fontSize: 16, fontWeight: "800" },
  termBulletRow: { flexDirection: "row", gap: 8, marginBottom: 8 },
  termBulletDot: { color: "#c59b27", fontSize: 14, fontWeight: "800" },
  termBulletText: { color: "#334155", fontSize: 13, lineHeight: 19, flex: 1 },
  modalCloseBtn: {
    marginTop: 12,
    backgroundColor: "#090e1a",
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: "center",
  },
  modalCloseBtnText: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
});
