import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import {
  Animated,
  View,
  Text,
  FlatList,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  TextInput,
  ScrollView,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { api, API_BASE_URL } from "../../src/services/api";
import { useAuthStore } from "../../src/stores/authStore";
import { useCmsStore, openWhatsappChat } from "../../src/stores/cmsStore";
import { Car as CarType, Category, Location as LocationType } from "../../src/types";
import LuxuryDrawer from "../../components/LuxuryDrawer";
import {
  Users,
  Fuel,
  Gauge,
  Sparkles,
  Search,
  MapPin,
  MessageCircle,
  ArrowRight,
  ShieldCheck,
  Clock,
  Calendar,
  X,
  SlidersHorizontal,
  Tag,
  Crown,
  Menu,
  CircleUserRound,
  Bell,
} from "lucide-react-native";

export default function FleetBrowseScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated } = useAuthStore();

  const [cars, setCars] = useState<CarType[]>([]);
  const [locations, setLocations] = useState<LocationType[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<number | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [planFilter, setPlanFilter] = useState<"all" | "daily" | "monthly">("all");
  const [transFilter, setTransFilter] = useState<"all" | "Automatic" | "Manual">("all");
  const [fuelFilter, setFuelFilter] = useState<"all" | "Petrol" | "Diesel" | "Hybrid" | "CNG">("all");
  const [sortBy, setSortBy] = useState<"default" | "price_asc" | "price_desc">("default");
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const heroFade = useRef(new Animated.Value(0)).current;
  const heroShift = useRef(new Animated.Value(10)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(heroFade, { toValue: 1, duration: 380, useNativeDriver: true }),
      Animated.timing(heroShift, { toValue: 0, duration: 380, useNativeDriver: true }),
    ]).start();
  }, [heroFade, heroShift]);

  const {
    whatsappDigits,
    promotions,
    weddingChauffeur,
    unreadNotifCount,
    setUnreadNotifCount,
    loadCms,
  } = useCmsStore();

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

  const loadMetadata = useCallback(async () => {
    try {
      const [locRes, catRes] = await Promise.all([
        api.locations.getLocations(),
        api.categories.getCategories(),
        loadCms(),
      ]);
      if (locRes.success && locRes.data) setLocations(locRes.data);
      if (catRes.success && catRes.data) setCategories(catRes.data);
    } catch {
      // Graceful fallback
    }
  }, [loadCms]);

  const fetchCars = useCallback(async () => {
    try {
      const res = await api.fleet.getCars({
        location_id: selectedLocationId || undefined,
        categoryId: selectedCategoryId || undefined,
      });
      if (res.success && res.data) {
        setCars(res.data);
      }
    } catch {
      // Keep previous list on transient network glitch
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [selectedLocationId, selectedCategoryId]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    setIsLoading(true);
    fetchCars();
  }, [fetchCars]);

  const onRefresh = () => {
    setRefreshing(true);
    loadCms();
    fetchCars();
  };

  const getStartingPrice = useCallback(
    (c: CarType) => {
      const p = c.rental_plans?.[0];
      return Number(p ? p.price : c.price_per_day) || 0;
    },
    []
  );

  const filteredCars = useMemo(() => {
    const matched = cars.filter((c) => {
      if (planFilter === "monthly") {
        const hasMonthly = c.rental_plans?.some(
          (p) =>
            String(p.plan_type || "").toLowerCase().includes("month") ||
            String(p.name || "").toLowerCase().includes("month") ||
            Number(p.duration_days || 0) >= 28
        );
        if (!hasMonthly) return false;
      } else if (planFilter === "daily") {
        const hasDaily = c.rental_plans?.some((p) => Number(p.duration_days || 1) < 28);
        if (c.rental_plans && c.rental_plans.length > 0 && !hasDaily) return false;
      }

      if (transFilter !== "all" && c.transmission.toLowerCase() !== transFilter.toLowerCase()) {
        return false;
      }
      if (fuelFilter !== "all" && !c.fuel_type.toLowerCase().includes(fuelFilter.toLowerCase())) {
        return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.brand.toLowerCase().includes(q) ||
        (c.category?.name && c.category.name.toLowerCase().includes(q)) ||
        (c.location?.name && c.location.name.toLowerCase().includes(q)) ||
        (c.location?.city && c.location.city.toLowerCase().includes(q))
      );
    });

    if (sortBy === "price_asc") {
      return [...matched].sort((a, b) => getStartingPrice(a) - getStartingPrice(b));
    }
    if (sortBy === "price_desc") {
      return [...matched].sort((a, b) => getStartingPrice(b) - getStartingPrice(a));
    }
    return matched;
  }, [cars, searchQuery, planFilter, transFilter, fuelFilter, sortBy, getStartingPrice]);

  const resolveImageUrl = (path: string) => {
    if (!path) return "https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800&auto=format&fit=crop";
    if (path.startsWith("http://") || path.startsWith("https://")) return path;
    return `${API_BASE_URL}${path}`;
  };

  const openWhatsApp = (carName?: string) => {
    const msg = carName
      ? `Hi PrimeRides Concierge, I'm interested in booking ${carName}.`
      : "Hi PrimeRides Concierge, I want to book a luxury self-drive car.";
    openWhatsappChat(whatsappDigits, msg);
  };

  const renderCarCard = ({ item }: { item: CarType }) => {
    const preferredPlan =
      planFilter === "monthly"
        ? item.rental_plans?.find(
            (p) =>
              String(p.plan_type || "").toLowerCase().includes("month") ||
              String(p.name || "").toLowerCase().includes("month") ||
              Number(p.duration_days || 0) >= 28
          ) || item.rental_plans?.[0]
        : item.rental_plans?.[0];

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.9}
        onPress={() => router.push(`/car/${item.slug}` as any)}
      >
        <View style={styles.imageContainer}>
          <Image
            source={{ uri: resolveImageUrl(item.primary_image) }}
            style={styles.carImage}
            resizeMode="cover"
          />
          {item.badge ? (
            <View style={styles.badge}>
              <Sparkles size={10} color="#090e1a" style={{ marginRight: 4 }} />
              <Text style={styles.badgeText}>{item.badge}</Text>
            </View>
          ) : null}
          {item.location ? (
            <View style={styles.locationTag}>
              <MapPin size={10} color="#c59b27" style={{ marginRight: 4 }} />
              <Text style={styles.locationTagText}>{item.location.name}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.cardContent}>
          <View style={styles.titleRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.brandText}>
                {item.brand.toUpperCase()}
                {item.category?.name ? ` • ${item.category.name.toUpperCase()}` : ""}
              </Text>
              <Text style={styles.carName}>{item.name}</Text>
            </View>
            <View style={styles.priceContainer}>
              <Text style={styles.priceLabel}>
                {planFilter === "monthly" ? "Monthly Plan" : "Starting Plan"}
              </Text>
              <Text style={styles.priceValue}>
                ₹
                {Number(preferredPlan ? preferredPlan.price : item.price_per_day).toLocaleString("en-IN")}
              </Text>
              {preferredPlan ? (
                <Text style={styles.planSub}>
                  {preferredPlan.free_km.toLocaleString("en-IN")} KM included
                </Text>
              ) : null}
            </View>
          </View>

          <View style={styles.specsRow}>
            <View style={styles.specItem}>
              <Users size={13} color="#64748b" />
              <Text style={styles.specText}>{item.seats} Seats</Text>
            </View>
            <View style={styles.specItem}>
              <Gauge size={13} color="#64748b" />
              <Text style={styles.specText}>{item.transmission}</Text>
            </View>
            <View style={styles.specItem}>
              <Fuel size={13} color="#64748b" />
              <Text style={styles.specText}>{item.fuel_type}</Text>
            </View>
          </View>

          <View style={styles.cardActionsRow}>
            <TouchableOpacity
              style={styles.bookButton}
              activeOpacity={0.85}
              onPress={() => router.push(`/car/${item.slug}` as any)}
            >
              <Text style={styles.bookButtonText}>View Plans &amp; Book</Text>
              <ArrowRight size={15} color="#090e1a" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.waMiniBtn}
              activeOpacity={0.85}
              onPress={() => openWhatsApp(`${item.brand} ${item.name}`)}
              accessibilityLabel={`WhatsApp inquiry for ${item.name}`}
            >
              <MessageCircle size={18} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const avatarUri = user?.avatarUrl
    ? user.avatarUrl.startsWith("http")
      ? user.avatarUrl
      : `${API_BASE_URL}${user.avatarUrl}`
    : null;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Top Official Brand Navbar with Drawer Trigger & Profile Icon */}
      <View style={styles.topHeader}>
        <View style={styles.brandLockup}>
          <TouchableOpacity
            style={styles.menuBtn}
            onPress={() => setDrawerOpen(true)}
            activeOpacity={0.8}
            accessibilityLabel="Open navigation menu"
          >
            <Menu size={19} color="#090e1a" />
          </TouchableOpacity>
          <View style={styles.logoFrame}>
            <Image
              source={require("../../assets/images/pr-logo.png")}
              style={styles.logoImg}
              resizeMode="contain"
            />
          </View>
          <View>
            <Text style={styles.headerBrandName}>Prime Rides</Text>
            <Text style={styles.headerSub}>Delhi NCR &amp; Lucknow</Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.bellIconBtn}
            onPress={() => router.push("/account/notifications" as any)}
            activeOpacity={0.85}
            accessibilityLabel="Notifications"
          >
            <Bell size={18} color="#090e1a" />
            {unreadNotifCount > 0 ? <View style={styles.bellUnreadDot} /> : null}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.headerWaPill}
            onPress={() => openWhatsApp()}
            activeOpacity={0.85}
          >
            <MessageCircle size={14} color="#ffffff" />
            <Text style={styles.headerWaText}>WhatsApp</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.profileIconBtn}
            onPress={() =>
              router.push(isAuthenticated ? "/(tabs)/profile" : ("/account/login" as any))
            }
            activeOpacity={0.85}
            accessibilityLabel={isAuthenticated ? "Open My Account" : "Sign In"}
          >
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.profileIconImg} />
            ) : (
              <CircleUserRound size={22} color={isAuthenticated ? "#e2b444" : "#ffffff"} />
            )}
            {isAuthenticated ? <View style={styles.profileOnlineDot} /> : null}
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={filteredCars}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderCarCard}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#c59b27"
          />
        }
        ListHeaderComponent={
          <View style={styles.listHeaderWrap}>
            {/* Hero Highlight Card with Light Entrance Animation */}
            <Animated.View
              style={[
                styles.heroCard,
                { opacity: heroFade, transform: [{ translateY: heroShift }] },
              ]}
            >
              <View style={styles.heroTopPill}>
                <ShieldCheck size={12} color="#e2b444" />
                <Text style={styles.heroTopPillText}>VERIFIED LUXURY SELF-DRIVE FLEET</Text>
              </View>
              <Text style={styles.heroTitle}>
                Self Drive Car Rental in{" "}
                <Text style={{ color: "#e2b444" }}>Delhi NCR &amp; Lucknow</Text>
              </Text>
              <Text style={styles.heroSub}>
                Unlimited KMs available • Zero hidden charges • 24/7 doorstep &amp; IGI Airport delivery.
              </Text>

              {/* Plan Mode Switcher */}
              <View style={styles.modeSwitchRow}>
                {[
                  { key: "all", label: "All Plans", icon: Sparkles },
                  { key: "daily", label: "Daily KM", icon: Clock },
                  { key: "monthly", label: "Monthly", icon: Calendar },
                ].map((tab) => {
                  const active = planFilter === tab.key;
                  const IconComp = tab.icon;
                  return (
                    <TouchableOpacity
                      key={tab.key}
                      style={[styles.modePill, active && styles.modePillActive]}
                      onPress={() => setPlanFilter(tab.key as any)}
                    >
                      <IconComp size={13} color={active ? "#090e1a" : "#cbd5e1"} />
                      <Text style={[styles.modePillText, active && styles.modePillTextActive]}>
                        {tab.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </Animated.View>

            {/* Search Input */}
            <View style={styles.searchContainer}>
              <Search size={17} color="#64748b" style={{ marginRight: 10 }} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search Fortuner, Creta, Innova, Thar..."
                placeholderTextColor="#94a3b8"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery ? (
                <TouchableOpacity onPress={() => setSearchQuery("")}>
                  <X size={16} color="#94a3b8" />
                </TouchableOpacity>
              ) : null}
            </View>

            {/* City Hub Filter Pills */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterPillsRow}
            >
              <TouchableOpacity
                style={[styles.filterPill, selectedLocationId === null && styles.filterPillActive]}
                onPress={() => setSelectedLocationId(null)}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    selectedLocationId === null && styles.filterPillTextActive,
                  ]}
                >
                  All Cities
                </Text>
              </TouchableOpacity>
              {locations.map((loc) => (
                <TouchableOpacity
                  key={loc.id}
                  style={[
                    styles.filterPill,
                    selectedLocationId === loc.id && styles.filterPillActive,
                  ]}
                  onPress={() => setSelectedLocationId(loc.id)}
                >
                  <MapPin
                    size={12}
                    color={selectedLocationId === loc.id ? "#ffffff" : "#9a7514"}
                    style={{ marginRight: 5 }}
                  />
                  <Text
                    style={[
                      styles.filterPillText,
                      selectedLocationId === loc.id && styles.filterPillTextActive,
                    ]}
                  >
                    {loc.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Category Filter Pills */}
            {categories.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={[styles.filterPillsRow, { paddingTop: 2 }]}
              >
                <TouchableOpacity
                  style={[styles.catPill, selectedCategoryId === null && styles.catPillActive]}
                  onPress={() => setSelectedCategoryId(null)}
                >
                  <Text
                    style={[
                      styles.catPillText,
                      selectedCategoryId === null && styles.catPillTextActive,
                    ]}
                  >
                    All Segments
                  </Text>
                </TouchableOpacity>
                {categories.map((cat) => (
                  <TouchableOpacity
                    key={cat.id}
                    style={[
                      styles.catPill,
                      selectedCategoryId === cat.id && styles.catPillActive,
                    ]}
                    onPress={() => setSelectedCategoryId(cat.id)}
                  >
                    <Text
                      style={[
                        styles.catPillText,
                        selectedCategoryId === cat.id && styles.catPillTextActive,
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            {/* Exclusive Offers Banner from Admin Coupons */}
            {promotions.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.promoRow}
              >
                {promotions.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    style={styles.promoCard}
                    activeOpacity={0.85}
                    onPress={() =>
                      Alert.alert(
                        `Promo Code: ${p.code}`,
                        `${p.description || "Special rental discount"}\n\nTap any vehicle below and enter "${p.code}" in Promo Code during booking.`
                      )
                    }
                  >
                    <View style={styles.promoCodeBadge}>
                      <Tag size={11} color="#090e1a" />
                      <Text style={styles.promoCodeText}>{p.code}</Text>
                    </View>
                    <Text style={styles.promoDesc} numberOfLines={1}>
                      {p.discountType === "percentage"
                        ? `Save ${p.discountValue}%`
                        : `Flat ₹${p.discountValue} OFF`}{" "}
                      {p.minBookingAmount > 0 ? `on ₹${p.minBookingAmount}+` : ""}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            {/* Sort & Quick Spec Filters */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[styles.filterPillsRow, { paddingTop: 2 }]}
            >
              <TouchableOpacity
                style={[styles.sortChip, sortBy !== "default" && styles.sortChipActive]}
                onPress={() =>
                  setSortBy((s) =>
                    s === "default" ? "price_asc" : s === "price_asc" ? "price_desc" : "default"
                  )
                }
              >
                <SlidersHorizontal size={12} color={sortBy !== "default" ? "#090e1a" : "#475569"} />
                <Text style={[styles.sortChipText, sortBy !== "default" && { color: "#090e1a" }]}>
                  {sortBy === "price_asc"
                    ? "Price: Low → High"
                    : sortBy === "price_desc"
                      ? "Price: High → Low"
                      : "Sort: Price"}
                </Text>
              </TouchableOpacity>

              {(["Automatic", "Manual"] as const).map((tr) => (
                <TouchableOpacity
                  key={tr}
                  style={[styles.sortChip, transFilter === tr && styles.sortChipActive]}
                  onPress={() => setTransFilter((prev) => (prev === tr ? "all" : tr))}
                >
                  <Text style={[styles.sortChipText, transFilter === tr && { color: "#090e1a" }]}>
                    {tr}
                  </Text>
                </TouchableOpacity>
              ))}

              {(["Petrol", "Diesel", "Hybrid", "CNG"] as const).map((fl) => (
                <TouchableOpacity
                  key={fl}
                  style={[styles.sortChip, fuelFilter === fl && styles.sortChipActive]}
                  onPress={() => setFuelFilter((prev) => (prev === fl ? "all" : fl))}
                >
                  <Text style={[styles.sortChipText, fuelFilter === fl && { color: "#090e1a" }]}>
                    {fl}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Admin-Managed Wedding & VIP Chauffeur Strip */}
            {weddingChauffeur?.enabled !== false && weddingChauffeur?.title && (
              <TouchableOpacity
                style={styles.weddingBanner}
                activeOpacity={0.9}
                onPress={() =>
                  openWhatsappChat(
                    weddingChauffeur.whatsappNumber || whatsappDigits,
                    weddingChauffeur.whatsappMessage ||
                      "Hi PrimeRides, I would like to inquire about Wedding / VIP Chauffeur cars."
                  )
                }
              >
                <View style={styles.weddingIcon}>
                  <Crown size={18} color="#e2b444" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.weddingEyebrow}>
                    {weddingChauffeur.eyebrow || "WEDDING & VIP CHAUFFEUR"}
                  </Text>
                  <Text style={styles.weddingTitle} numberOfLines={1}>
                    {weddingChauffeur.title}
                  </Text>
                  {weddingChauffeur.subtitle ? (
                    <Text style={styles.weddingSub} numberOfLines={1}>
                      {weddingChauffeur.subtitle}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.weddingWaPill}>
                  <MessageCircle size={13} color="#ffffff" />
                  <Text style={styles.weddingWaText}>
                    {weddingChauffeur.ctaText || "Inquire"}
                  </Text>
                </View>
              </TouchableOpacity>
            )}

            <View style={styles.sectionCountRow}>
              <Text style={styles.sectionCountTitle}>Available Luxury Fleet</Text>
              <Text style={styles.sectionCountBadge}>
                {filteredCars.length} {filteredCars.length === 1 ? "Vehicle" : "Vehicles"}
              </Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.centerContainer}>
              <ActivityIndicator size="large" color="#c59b27" />
              <Text style={styles.loadingText}>Loading curated vehicles...</Text>
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No matching vehicles found</Text>
              <Text style={styles.emptySub}>
                Try clearing your city, category, or search filters.
              </Text>
              <TouchableOpacity
                style={styles.resetFiltersBtn}
                onPress={() => {
                  setSearchQuery("");
                  setSelectedLocationId(null);
                  setSelectedCategoryId(null);
                  setPlanFilter("all");
                }}
              >
                <Text style={styles.resetFiltersText}>Show All Vehicles</Text>
              </TouchableOpacity>
            </View>
          )
        }
      />

      <LuxuryDrawer
        visible={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onSelectPlanMode={(mode) => setPlanFilter(mode)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  topHeader: {
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    paddingHorizontal: 16,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandLockup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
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
  bellUnreadDot: {
    position: "absolute",
    top: 7,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#c59b27",
  },
  headerWaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#16a34a",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  headerWaText: {
    color: "#ffffff",
    fontSize: 11.5,
    fontWeight: "700",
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
    right: -1,
    bottom: -1,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: "#22c55e",
    borderWidth: 2,
    borderColor: "#ffffff",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 112,
  },
  listHeaderWrap: {
    paddingTop: 14,
  },
  heroCard: {
    backgroundColor: "#090e1a",
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.35)",
    shadowColor: "#090e1a",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 6,
  },
  heroTopPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    backgroundColor: "rgba(197, 155, 39, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.35)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 10,
  },
  heroTopPillText: {
    color: "#e2b444",
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  heroTitle: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "800",
    lineHeight: 26,
  },
  heroSub: {
    color: "#cbd5e1",
    fontSize: 12,
    lineHeight: 17,
    marginTop: 6,
    marginBottom: 14,
  },
  modeSwitchRow: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: "rgba(255,255,255,0.08)",
    padding: 4,
    borderRadius: 12,
  },
  modePill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 8,
    borderRadius: 9,
  },
  modePillActive: {
    backgroundColor: "#e2b444",
  },
  modePillText: {
    color: "#cbd5e1",
    fontSize: 11.5,
    fontWeight: "700",
  },
  modePillTextActive: {
    color: "#090e1a",
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 10,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    color: "#0f172a",
    fontSize: 13.5,
    fontWeight: "500",
  },
  filterPillsRow: {
    gap: 8,
    paddingVertical: 5,
  },
  filterPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  filterPillActive: {
    backgroundColor: "#090e1a",
    borderColor: "#090e1a",
  },
  filterPillText: {
    color: "#334155",
    fontSize: 12,
    fontWeight: "700",
  },
  filterPillTextActive: {
    color: "#ffffff",
  },
  catPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.35)",
  },
  catPillActive: {
    backgroundColor: "#c59b27",
    borderColor: "#c59b27",
  },
  catPillText: {
    color: "#856404",
    fontSize: 11.5,
    fontWeight: "700",
  },
  catPillTextActive: {
    color: "#090e1a",
  },
  sectionCountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    marginBottom: 10,
  },
  sectionCountTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#090e1a",
  },
  sectionCountBadge: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#9a7514",
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.35)",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    marginBottom: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 4,
  },
  imageContainer: {
    height: 195,
    width: "100%",
    backgroundColor: "#f1f5f9",
    position: "relative",
  },
  carImage: {
    width: "100%",
    height: "100%",
  },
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
  badgeText: {
    color: "#090e1a",
    fontSize: 10.5,
    fontWeight: "800",
  },
  locationTag: {
    position: "absolute",
    bottom: 10,
    left: 12,
    backgroundColor: "rgba(9, 14, 26, 0.86)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
  },
  locationTagText: {
    color: "#ffffff",
    fontSize: 10.5,
    fontWeight: "700",
  },
  cardContent: {
    padding: 16,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  brandText: {
    color: "#9a7514",
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  carName: {
    color: "#090e1a",
    fontSize: 17.5,
    fontWeight: "800",
    marginTop: 2,
  },
  priceContainer: {
    alignItems: "flex-end",
  },
  priceLabel: {
    color: "#64748b",
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  priceValue: {
    color: "#090e1a",
    fontSize: 18,
    fontWeight: "800",
    marginTop: 1,
  },
  planSub: {
    color: "#16a34a",
    fontSize: 10.5,
    fontWeight: "700",
    marginTop: 1,
  },
  specsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  specItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingVertical: 7,
    borderRadius: 10,
  },
  specText: {
    color: "#334155",
    fontSize: 11.5,
    fontWeight: "700",
  },
  cardActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  bookButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#e2b444",
    paddingVertical: 12,
    borderRadius: 12,
  },
  bookButtonText: {
    color: "#090e1a",
    fontSize: 13.5,
    fontWeight: "800",
  },
  waMiniBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#16a34a",
    alignItems: "center",
    justifyContent: "center",
  },
  centerContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
  },
  loadingText: {
    color: "#64748b",
    fontSize: 12.5,
    fontWeight: "600",
    marginTop: 10,
  },
  emptyCard: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginTop: 10,
  },
  emptyTitle: {
    color: "#090e1a",
    fontSize: 15,
    fontWeight: "800",
  },
  emptySub: {
    color: "#64748b",
    fontSize: 12.5,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 14,
  },
  resetFiltersBtn: {
    backgroundColor: "#090e1a",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  resetFiltersText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "700",
  },
  promoRow: {
    gap: 8,
    paddingVertical: 6,
  },
  promoCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.45)",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  promoCodeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#e2b444",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  promoCodeText: {
    color: "#090e1a",
    fontSize: 11,
    fontWeight: "800",
  },
  promoDesc: {
    color: "#090e1a",
    fontSize: 11.5,
    fontWeight: "700",
  },
  sortChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  sortChipActive: {
    backgroundColor: "#e2b444",
    borderColor: "#c59b27",
  },
  sortChipText: {
    color: "#475569",
    fontSize: 11.5,
    fontWeight: "700",
  },
  weddingBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#090e1a",
    borderRadius: 16,
    padding: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.4)",
  },
  weddingIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(197, 155, 39, 0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  weddingEyebrow: {
    color: "#e2b444",
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.7,
  },
  weddingTitle: {
    color: "#ffffff",
    fontSize: 13.5,
    fontWeight: "800",
  },
  weddingSub: {
    color: "#cbd5e1",
    fontSize: 11,
  },
  weddingWaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#16a34a",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  weddingWaText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "700",
  },
});
