import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import {
  Animated,
  View,
  Text,
  FlatList,
  Image,
  TouchableOpacity,
  RefreshControl,
  StyleSheet,
  TextInput,
  ScrollView,
  Modal,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { api, API_BASE_URL } from "../../src/services/api";
import { useCmsStore, openWhatsappChat } from "../../src/stores/cmsStore";
import { Car as CarType, Category, Location as LocationType, RentalPlan } from "../../src/types";
import { FleetSkeletonList, ScalePressable } from "../../components/LuxuryMotion";
import { buildIstDate, formatIstDate } from "../../src/utils/dates";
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
  Check,
  Heart,
} from "lucide-react-native";

const MODE_OPTIONS: Array<{ key: "all" | "daily" | "monthly"; label: string; icon: React.ComponentType<any> }> = [
  { key: "all", label: "All Plans", icon: Sparkles },
  { key: "daily", label: "Daily KM", icon: Clock },
  { key: "monthly", label: "Monthly", icon: Calendar },
];

export default function FleetBrowseScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [cars, setCars] = useState<CarType[]>([]);
  const [locations, setLocations] = useState<LocationType[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<number | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [planFilter, setPlanFilter] = useState<"all" | "daily" | "monthly">("all");
  const [transFilter, setTransFilter] = useState<"all" | "Automatic" | "Manual">("all");
  const [fuelFilter, setFuelFilter] = useState<"all" | "Petrol" | "Diesel" | "Hybrid" | "CNG">("all");
  const [sortBy, setSortBy] = useState<"default" | "price_asc" | "price_desc">("default");
  const [savedOnly, setSavedOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [dateSheetOpen, setDateSheetOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Micro-animations
  const heroFade = useRef(new Animated.Value(0)).current;
  const heroShift = useRef(new Animated.Value(12)).current;
  const [modeWidth, setModeWidth] = useState(0);
  const modeSlideX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(heroFade, { toValue: 1, duration: 420, useNativeDriver: true }),
      Animated.timing(heroShift, { toValue: 0, duration: 420, useNativeDriver: true }),
    ]).start();
  }, [heroFade, heroShift]);

  useEffect(() => {
    if (modeWidth <= 0) return;
    const idx = MODE_OPTIONS.findIndex((m) => m.key === planFilter);
    const pillWidth = (modeWidth - 8) / MODE_OPTIONS.length;
    Animated.spring(modeSlideX, {
      toValue: Math.max(0, idx) * pillWidth,
      friction: 9,
      tension: 150,
      useNativeDriver: true,
    }).start();
  }, [planFilter, modeWidth, modeSlideX]);

  const {
    whatsappDigits,
    promotions,
    weddingChauffeur,
    selectedPromoCode,
    setSelectedPromoCode,
    favoriteCarIds,
    toggleFavoriteCar,
    tripDateFilter,
    setTripDateFilter,
    loadCms,
  } = useCmsStore();

  const [draftOffset, setDraftOffset] = useState(tripDateFilter.pickupOffset);
  const [draftDays, setDraftDays] = useState(tripDateFilter.durationDays);

  const computedDateWindow = useMemo(() => {
    if (!tripDateFilter.enabled) return null;
    const start = buildIstDate(tripDateFilter.pickupOffset, 10);
    const end = new Date(start.getTime() + 86400000 * Math.max(1, tripDateFilter.durationDays));
    return {
      startIso: start.toISOString(),
      endIso: end.toISOString(),
      label: `${formatIstDate(start, { month: "short", day: "numeric" })} → ${formatIstDate(end, { month: "short", day: "numeric" })}`,
    };
  }, [tripDateFilter]);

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
        startDate: computedDateWindow?.startIso,
        endDate: computedDateWindow?.endIso,
      });
      if (res.success && res.data) {
        setCars(res.data);
        setFetchError(null);
      } else {
        setFetchError(res.error || "Unable to load fleet inventory.");
      }
    } catch {
      setFetchError("Unable to connect to PrimeRides server.");
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [selectedLocationId, selectedCategoryId, computedDateWindow?.startIso, computedDateWindow?.endIso]);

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

  const isMonthlyPlan = (p: RentalPlan) =>
    String(p.plan_type || "").toLowerCase().includes("month") ||
    String(p.name || "").toLowerCase().includes("month") ||
    Number(p.duration_days || 0) >= 28;

  const getStartingPrice = useCallback(
    (c: CarType) => {
      if (planFilter === "monthly") {
        const monthly = c.rental_plans?.find(isMonthlyPlan);
        if (monthly) return Number(monthly.price) || 0;
      }
      const p = c.rental_plans?.[0];
      return Number(p ? p.price : c.price_per_day) || 0;
    },
    [planFilter]
  );

  const filteredCars = useMemo(() => {
    const matched = cars.filter((c) => {
      if (planFilter === "monthly") {
        if (!c.rental_plans?.some(isMonthlyPlan)) return false;
      } else if (planFilter === "daily") {
        const hasDaily =
          !c.rental_plans?.length || c.rental_plans.some((p) => !isMonthlyPlan(p));
        if (!hasDaily) return false;
      }

      if (savedOnly && !favoriteCarIds.includes(c.id)) {
        return false;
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
  }, [cars, searchQuery, planFilter, transFilter, fuelFilter, sortBy, savedOnly, favoriteCarIds, getStartingPrice]);

  const activeAdvancedCount =
    (transFilter !== "all" ? 1 : 0) +
    (fuelFilter !== "all" ? 1 : 0) +
    (sortBy !== "default" ? 1 : 0);

  const resolveImageUrl = (path: string) => {
    if (!path)
      return "https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800&auto=format&fit=crop";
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
    const allPlans = Array.isArray(item.rental_plans) ? item.rental_plans : [];
    const dailyPlans = allPlans.filter((p) => !isMonthlyPlan(p));
    const monthlyPlans = allPlans.filter(isMonthlyPlan);

    const featuredPlan =
      planFilter === "monthly"
        ? monthlyPlans[0] || allPlans[0]
        : dailyPlans[0] || allPlans[0];

    const chipPlans: RentalPlan[] =
      planFilter === "monthly"
        ? monthlyPlans.slice(0, 2)
        : planFilter === "daily"
          ? dailyPlans.slice(0, 2)
          : [dailyPlans[0], monthlyPlans[0] || dailyPlans[1]].filter(Boolean) as RentalPlan[];

    return (
      <ScalePressable
        style={styles.card}
        scaleTo={0.985}
        onPress={() =>
          router.push({
            pathname: `/car/${item.slug}` as any,
            params: featuredPlan
              ? {
                  planId: String(featuredPlan.id),
                  mode: planFilter === "monthly" ? "monthly" : "daily",
                }
              : undefined,
          })
        }
      >
        {/* Hero Vehicle Image with Overlay Scrim */}
        <View style={styles.imageContainer}>
          <Image
            source={{ uri: resolveImageUrl(item.primary_image) }}
            style={styles.carImage}
            resizeMode="cover"
          />
          <View style={styles.imageBottomScrim} />

          {tripDateFilter.enabled && item.is_sold_out ? (
            <View style={[styles.badge, { backgroundColor: "#dc2626" }]}>
              <Text style={[styles.badgeText, { color: "#ffffff" }]}>SOLD OUT FOR DATES</Text>
            </View>
          ) : item.badge ? (
            <View style={styles.badge}>
              <Sparkles size={10} color="#090e1a" style={{ marginRight: 4 }} />
              <Text style={styles.badgeText}>{item.badge}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[
              styles.heartBtn,
              favoriteCarIds.includes(item.id) && styles.heartBtnActive,
            ]}
            onPress={() => toggleFavoriteCar(item.id)}
            activeOpacity={0.8}
            accessibilityLabel={favoriteCarIds.includes(item.id) ? "Remove from saved" : "Save car"}
          >
            <Heart
              size={16}
              color={favoriteCarIds.includes(item.id) ? "#ef4444" : "#ffffff"}
              fill={favoriteCarIds.includes(item.id) ? "#ef4444" : "transparent"}
            />
          </TouchableOpacity>

          {item.location ? (
            <View style={styles.locationTag}>
              <MapPin size={10} color="#e2b444" style={{ marginRight: 4 }} />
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
                {featuredPlan && isMonthlyPlan(featuredPlan) ? "MONTHLY PLAN" : "DAILY FROM"}
              </Text>
              <Text style={styles.priceValue}>
                ₹{Number(featuredPlan ? featuredPlan.price : item.price_per_day).toLocaleString("en-IN")}
              </Text>
              {featuredPlan ? (
                <Text style={styles.planSub}>
                  {featuredPlan.free_km.toLocaleString("en-IN")} KM included
                </Text>
              ) : null}
            </View>
          </View>

          {/* Compact Spec Strip */}
          <View style={styles.specsRow}>
            <View style={styles.specItem}>
              <Users size={13} color="#64748b" />
              <Text style={styles.specText}>{item.seats} Seats</Text>
            </View>
            <View style={styles.specDot} />
            <View style={styles.specItem}>
              <Gauge size={13} color="#64748b" />
              <Text style={styles.specText}>{item.transmission}</Text>
            </View>
            <View style={styles.specDot} />
            <View style={styles.specItem}>
              <Fuel size={13} color="#64748b" />
              <Text style={styles.specText}>{item.fuel_type}</Text>
            </View>
          </View>

          {/* Quick Daily KM / Monthly Plan Comparison Chips */}
          {chipPlans.length > 0 ? (
            <View style={styles.planChipsRow}>
              {chipPlans.map((pl) => {
                const monthly = isMonthlyPlan(pl);
                return (
                  <TouchableOpacity
                    key={pl.id}
                    style={[styles.planPreviewChip, monthly && styles.planPreviewChipMonthly]}
                    activeOpacity={0.85}
                    onPress={() =>
                      router.push({
                        pathname: `/car/${item.slug}` as any,
                        params: {
                          planId: String(pl.id),
                          mode: monthly ? "monthly" : "daily",
                        },
                      })
                    }
                  >
                    <Text
                      style={[
                        styles.planPreviewLabel,
                        monthly && { color: "#e2b444" },
                      ]}
                      numberOfLines={1}
                    >
                      {monthly ? "Monthly" : pl.name || `${pl.free_km} KM`}
                    </Text>
                    <Text
                      style={[
                        styles.planPreviewPrice,
                        monthly && { color: "#ffffff" },
                      ]}
                    >
                      ₹{Number(pl.price).toLocaleString("en-IN")}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}

          {/* Primary Actions */}
          <View style={styles.cardActionsRow}>
            <TouchableOpacity
              style={styles.bookButton}
              activeOpacity={0.88}
              onPress={() =>
                router.push({
                  pathname: `/car/${item.slug}` as any,
                  params: featuredPlan
                    ? {
                        planId: String(featuredPlan.id),
                        mode: planFilter === "monthly" ? "monthly" : "daily",
                      }
                    : undefined,
                })
              }
            >
              <Text style={styles.bookButtonText}>Book This Car</Text>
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
      </ScalePressable>
    );
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={isLoading ? [] : filteredCars}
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
            {/* Editorial Luxury Hero + Animated Plan Switcher */}
            <Animated.View
              style={[
                styles.heroCard,
                { opacity: heroFade, transform: [{ translateY: heroShift }] },
              ]}
            >
              <View style={styles.heroTopPill}>
                <ShieldCheck size={12} color="#e2b444" />
                <Text style={styles.heroTopPillText}>DELHI NCR &amp; LUCKNOW PRIVILEGE FLEET</Text>
              </View>
              <Text style={styles.heroTitle}>
                Luxury Self-Drive <Text style={{ color: "#e2b444" }}>Rentals</Text>
              </Text>
              <Text style={styles.heroSub}>
                Zero hidden fees • 24/7 IGI Airport &amp; Doorstep Delivery
              </Text>

              {/* Animated Sliding 3-Way Mode Switcher */}
              <View
                style={styles.modeSwitchRow}
                onLayout={(e) => setModeWidth(e.nativeEvent.layout.width)}
              >
                {modeWidth > 0 ? (
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.modeSlider,
                      {
                        width: (modeWidth - 8) / MODE_OPTIONS.length,
                        transform: [{ translateX: modeSlideX }],
                      },
                    ]}
                  />
                ) : null}
                {MODE_OPTIONS.map((tab) => {
                  const active = planFilter === tab.key;
                  const IconComp = tab.icon;
                  return (
                    <TouchableOpacity
                      key={tab.key}
                      style={styles.modePill}
                      activeOpacity={0.85}
                      onPress={() => setPlanFilter(tab.key)}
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

            {/* Unified Search + Filter Sheet Trigger */}
            <View style={styles.searchFilterRow}>
              <View style={styles.searchContainer}>
                <Search size={16} color="#64748b" style={{ marginRight: 9 }} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search Fortuner, Creta, Thar..."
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

              <ScalePressable
                style={[
                  styles.filterTriggerBtn,
                  tripDateFilter.enabled && styles.filterTriggerActive,
                ]}
                onPress={() => {
                  setDraftOffset(tripDateFilter.pickupOffset);
                  setDraftDays(tripDateFilter.durationDays);
                  setDateSheetOpen(true);
                }}
                scaleTo={0.94}
                accessibilityLabel="Filter by trip dates"
              >
                <Calendar size={17} color="#090e1a" />
                {tripDateFilter.enabled ? <View style={styles.dateActiveDot} /> : null}
              </ScalePressable>

              <ScalePressable
                style={[
                  styles.filterTriggerBtn,
                  activeAdvancedCount > 0 && styles.filterTriggerActive,
                ]}
                onPress={() => setFilterSheetOpen(true)}
                scaleTo={0.94}
                accessibilityLabel="Open vehicle filters"
              >
                <SlidersHorizontal
                  size={17}
                  color="#090e1a"
                />
                {activeAdvancedCount > 0 ? (
                  <View style={styles.filterCountBubble}>
                    <Text style={styles.filterCountBubbleText}>{activeAdvancedCount}</Text>
                  </View>
                ) : null}
              </ScalePressable>
            </View>

            {computedDateWindow ? (
              <View style={styles.activeDateBar}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                  <Calendar size={13} color="#856404" />
                  <Text style={styles.activeDateText}>
                    Available for <Text style={{ fontWeight: "800" }}>{computedDateWindow.label}</Text>
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() =>
                    setTripDateFilter({
                      ...tripDateFilter,
                      enabled: false,
                    })
                  }
                >
                  <Text style={styles.activeDateClear}>Clear</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {/* City Hub Selector */}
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
                  All Hubs
                </Text>
              </TouchableOpacity>
              {locations.map((loc) => {
                const active = selectedLocationId === loc.id;
                return (
                  <TouchableOpacity
                    key={loc.id}
                    style={[styles.filterPill, active && styles.filterPillActive]}
                    onPress={() => setSelectedLocationId(loc.id)}
                  >
                    <MapPin
                      size={12}
                      color={active ? "#e2b444" : "#9a7514"}
                      style={{ marginRight: 5 }}
                    />
                    <Text
                      style={[
                        styles.filterPillText,
                        active && styles.filterPillTextActive,
                      ]}
                    >
                      {loc.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Segment & Saved Pills */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[styles.filterPillsRow, { paddingTop: 2 }]}
            >
              <TouchableOpacity
                style={[styles.catPill, selectedCategoryId === null && !savedOnly && styles.catPillActive]}
                onPress={() => {
                  setSelectedCategoryId(null);
                  setSavedOnly(false);
                }}
              >
                <Text
                  style={[
                    styles.catPillText,
                    selectedCategoryId === null && !savedOnly && styles.catPillTextActive,
                  ]}
                >
                  All Segments
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.catPill,
                  savedOnly && { backgroundColor: "#090e1a", borderColor: "#090e1a" },
                ]}
                onPress={() => setSavedOnly((v) => !v)}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Heart
                    size={11}
                    color={savedOnly ? "#ef4444" : "#9a7514"}
                    fill={savedOnly || favoriteCarIds.length > 0 ? "#ef4444" : "transparent"}
                  />
                  <Text
                    style={[
                      styles.catPillText,
                      savedOnly && { color: "#ffffff" },
                    ]}
                  >
                    Saved{favoriteCarIds.length > 0 ? ` (${favoriteCarIds.length})` : ""}
                  </Text>
                </View>
              </TouchableOpacity>

              {categories.map((cat) => {
                const active = selectedCategoryId === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.catPill, active && styles.catPillActive]}
                    onPress={() => setSelectedCategoryId(cat.id)}
                  >
                    <Text
                      style={[
                        styles.catPillText,
                        active && styles.catPillTextActive,
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Ticket-Style Promo Coupons (One-Tap Pre-Apply) */}
            {promotions.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.promoRow}
              >
                {promotions.map((p) => {
                  const isSelected = selectedPromoCode === p.code;
                  return (
                    <ScalePressable
                      key={p.id}
                      style={[styles.promoTicket, isSelected && styles.promoTicketSelected]}
                      scaleTo={0.96}
                      onPress={() =>
                        setSelectedPromoCode(isSelected ? null : p.code)
                      }
                    >
                      <View style={styles.promoTopRow}>
                        <View style={styles.promoCodeBadge}>
                          <Tag size={10} color="#090e1a" />
                          <Text style={styles.promoCodeText}>{p.code}</Text>
                        </View>
                        <View
                          style={[
                            styles.promoActionPill,
                            isSelected && styles.promoActionPillSelected,
                          ]}
                        >
                          {isSelected ? <Check size={10} color="#090e1a" /> : null}
                          <Text
                            style={[
                              styles.promoActionText,
                              isSelected && { color: "#090e1a" },
                            ]}
                          >
                            {isSelected ? "SELECTED" : "TAP TO APPLY"}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.promoDesc} numberOfLines={1}>
                        {p.discountType === "percentage"
                          ? `Save ${p.discountValue}%`
                          : `Flat ₹${p.discountValue} OFF`}{" "}
                        {p.minBookingAmount > 0 ? `• Min ₹${p.minBookingAmount}` : ""}
                      </Text>
                    </ScalePressable>
                  );
                })}
              </ScrollView>
            )}

            {/* Section Header */}
            <View style={styles.sectionCountRow}>
              <Text style={styles.sectionCountTitle}>
                {planFilter === "monthly"
                  ? "Monthly Subscriptions"
                  : planFilter === "daily"
                    ? "Daily KM Fleet"
                    : "Available Luxury Fleet"}
              </Text>
              <Text style={styles.sectionCountBadge}>
                {filteredCars.length} {filteredCars.length === 1 ? "Vehicle" : "Vehicles"}
              </Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <FleetSkeletonList />
          ) : fetchError ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Connection Issue</Text>
              <Text style={styles.emptySub}>{fetchError}</Text>
              <TouchableOpacity
                style={styles.resetFiltersBtn}
                onPress={() => {
                  setIsLoading(true);
                  loadMetadata();
                  fetchCars();
                }}
              >
                <Text style={styles.resetFiltersText}>Retry Loading Fleet</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No matching vehicles found</Text>
              <Text style={styles.emptySub}>
                Try clearing your city, segment, or filter settings.
              </Text>
              <TouchableOpacity
                style={styles.resetFiltersBtn}
                onPress={() => {
                  setSearchQuery("");
                  setSelectedLocationId(null);
                  setSelectedCategoryId(null);
                  setPlanFilter("all");
                  setTransFilter("all");
                  setFuelFilter("all");
                  setSortBy("default");
                  setSavedOnly(false);
                  setTripDateFilter({ ...tripDateFilter, enabled: false });
                }}
              >
                <Text style={styles.resetFiltersText}>Show All Vehicles</Text>
              </TouchableOpacity>
            </View>
          )
        }
        ListFooterComponent={
          !isLoading && weddingChauffeur?.enabled !== false && weddingChauffeur?.title ? (
            <ScalePressable
              style={styles.weddingBanner}
              scaleTo={0.985}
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
            </ScalePressable>
          ) : undefined
        }
      />

      {/* Live Availability Trip Dates Modal */}
      <Modal
        visible={dateSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDateSheetOpen(false)}
      >
        <View style={styles.sheetBackdrop}>
          <View style={[styles.sheetCard, { paddingBottom: Math.max(insets.bottom, 18) + 8 }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Check Live Trip Availability</Text>
              <TouchableOpacity onPress={() => setDateSheetOpen(false)} style={styles.sheetClose}>
                <X size={18} color="#090e1a" />
              </TouchableOpacity>
            </View>

            <Text style={styles.sheetLabel}>SELECT PICK-UP DAY</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, marginBottom: 14 }}
            >
              {Array.from({ length: 10 }, (_, idx) => {
                const d = new Date();
                d.setDate(d.getDate() + idx);
                const active = draftOffset === idx;
                return (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => setDraftOffset(idx)}
                    style={[styles.dayCard, active && styles.dayCardActive]}
                  >
                    <Text style={[styles.dayCardTop, active && { color: "#e2b444" }]}>
                      {idx === 0 ? "TODAY" : idx === 1 ? "TOMORROW" : formatIstDate(d, { weekday: "short" }).toUpperCase()}
                    </Text>
                    <Text style={[styles.dayCardDate, active && { color: "#ffffff" }]}>
                      {formatIstDate(d, { day: "numeric", month: "short" })}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.sheetLabel}>DURATION (DAYS)</Text>
            <View style={styles.sheetOptionsRow}>
              {[1, 2, 3, 5, 7, 14, 30].map((d) => {
                const active = draftDays === d;
                return (
                  <TouchableOpacity
                    key={d}
                    onPress={() => setDraftDays(d)}
                    style={[styles.sheetPill, active && styles.sheetPillActive]}
                  >
                    <Text style={[styles.sheetPillText, active && styles.sheetPillTextActive]}>
                      {d === 30 ? "1 Month" : `${d} ${d === 1 ? "Day" : "Days"}`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.sheetFooter}>
              <TouchableOpacity
                style={styles.sheetClearBtn}
                onPress={() => {
                  setTripDateFilter({ enabled: false, pickupOffset: 1, durationDays: 2 });
                  setDateSheetOpen(false);
                }}
              >
                <Text style={styles.sheetClearText}>Any Dates</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.sheetApplyBtn}
                onPress={() => {
                  setTripDateFilter({
                    enabled: true,
                    pickupOffset: draftOffset,
                    durationDays: draftDays,
                  });
                  setDateSheetOpen(false);
                }}
              >
                <Text style={styles.sheetApplyText}>Check Available Cars</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Unified Filter Bottom Sheet */}
      <Modal
        visible={filterSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterSheetOpen(false)}
      >
        <View style={styles.sheetBackdrop}>
          <View style={[styles.sheetCard, { paddingBottom: Math.max(insets.bottom, 18) + 8 }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Refine Luxury Fleet</Text>
              <TouchableOpacity onPress={() => setFilterSheetOpen(false)} style={styles.sheetClose}>
                <X size={18} color="#090e1a" />
              </TouchableOpacity>
            </View>

            <Text style={styles.sheetLabel}>SORT BY PRICE</Text>
            <View style={styles.sheetOptionsRow}>
              {[
                { key: "default", label: "Recommended" },
                { key: "price_asc", label: "Low → High" },
                { key: "price_desc", label: "High → Low" },
              ].map((opt) => {
                const active = sortBy === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[styles.sheetPill, active && styles.sheetPillActive]}
                    onPress={() => setSortBy(opt.key as any)}
                  >
                    <Text style={[styles.sheetPillText, active && styles.sheetPillTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.sheetLabel}>TRANSMISSION</Text>
            <View style={styles.sheetOptionsRow}>
              {(["all", "Automatic", "Manual"] as const).map((tr) => {
                const active = transFilter === tr;
                return (
                  <TouchableOpacity
                    key={tr}
                    style={[styles.sheetPill, active && styles.sheetPillActive]}
                    onPress={() => setTransFilter(tr)}
                  >
                    <Text style={[styles.sheetPillText, active && styles.sheetPillTextActive]}>
                      {tr === "all" ? "Any Transmission" : tr}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.sheetLabel}>FUEL TYPE</Text>
            <View style={styles.sheetOptionsRow}>
              {(["all", "Petrol", "Diesel", "Hybrid", "CNG"] as const).map((fl) => {
                const active = fuelFilter === fl;
                return (
                  <TouchableOpacity
                    key={fl}
                    style={[styles.sheetPill, active && styles.sheetPillActive]}
                    onPress={() => setFuelFilter(fl)}
                  >
                    <Text style={[styles.sheetPillText, active && styles.sheetPillTextActive]}>
                      {fl === "all" ? "All Fuels" : fl}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.sheetFooter}>
              <TouchableOpacity
                style={styles.sheetClearBtn}
                onPress={() => {
                  setSortBy("default");
                  setTransFilter("all");
                  setFuelFilter("all");
                }}
              >
                <Text style={styles.sheetClearText}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.sheetApplyBtn}
                onPress={() => setFilterSheetOpen(false)}
              >
                <Text style={styles.sheetApplyText}>
                  Show {filteredCars.length} Vehicle{filteredCars.length === 1 ? "" : "s"}
                </Text>
              </TouchableOpacity>
            </View>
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
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 116,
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
    borderColor: "rgba(197, 155, 39, 0.38)",
    shadowColor: "#090e1a",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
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
    marginBottom: 8,
  },
  heroTopPillText: {
    color: "#e2b444",
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  heroTitle: {
    color: "#ffffff",
    fontSize: 21,
    fontWeight: "800",
    lineHeight: 27,
    letterSpacing: -0.3,
  },
  heroSub: {
    color: "#cbd5e1",
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
    marginBottom: 14,
  },
  modeSwitchRow: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.08)",
    padding: 4,
    borderRadius: 13,
    position: "relative",
  },
  modeSlider: {
    position: "absolute",
    top: 4,
    bottom: 4,
    left: 4,
    backgroundColor: "#e2b444",
    borderRadius: 10,
  },
  modePill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 9,
    borderRadius: 10,
    zIndex: 1,
  },
  modePillText: {
    color: "#cbd5e1",
    fontSize: 11.5,
    fontWeight: "700",
  },
  modePillTextActive: {
    color: "#090e1a",
    fontWeight: "800",
  },
  searchFilterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  searchContainer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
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
  filterTriggerBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  filterTriggerActive: {
    backgroundColor: "#fffbeb",
    borderColor: "#c59b27",
  },
  filterCountBubble: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#090e1a",
    borderWidth: 1.5,
    borderColor: "#e2b444",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  filterCountBubbleText: {
    color: "#e2b444",
    fontSize: 9.5,
    fontWeight: "800",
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
  promoRow: {
    gap: 10,
    paddingVertical: 8,
  },
  promoTicket: {
    backgroundColor: "#090e1a",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.45)",
    borderStyle: "dashed",
    borderRadius: 15,
    paddingHorizontal: 13,
    paddingVertical: 10,
    minWidth: 215,
  },
  promoTicketSelected: {
    borderColor: "#22c55e",
    backgroundColor: "#0f172a",
  },
  promoTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  promoCodeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#e2b444",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  promoCodeText: {
    color: "#090e1a",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  promoActionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(255,255,255,0.12)",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  promoActionPillSelected: {
    backgroundColor: "#4ade80",
  },
  promoActionText: {
    color: "#e2e8f0",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  promoDesc: {
    color: "#cbd5e1",
    fontSize: 11.5,
    fontWeight: "600",
    marginTop: 7,
  },
  sectionCountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    marginBottom: 10,
  },
  sectionCountTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#090e1a",
  },
  sectionCountBadge: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#856404",
    backgroundColor: "#fffbeb",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.35)",
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 22,
    marginBottom: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 14,
    elevation: 4,
  },
  imageContainer: {
    height: 196,
    width: "100%",
    backgroundColor: "#f1f5f9",
    position: "relative",
  },
  carImage: {
    width: "100%",
    height: "100%",
  },
  imageBottomScrim: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 54,
    backgroundColor: "rgba(9, 14, 26, 0.25)",
  },
  badge: {
    position: "absolute",
    top: 12,
    left: 12,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#e2b444",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    color: "#090e1a",
    fontSize: 10,
    fontWeight: "800",
  },
  heartBtn: {
    position: "absolute",
    top: 11,
    right: 11,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(9, 14, 26, 0.62)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.25)",
  },
  heartBtnActive: {
    backgroundColor: "#ffffff",
    borderColor: "#fecaca",
  },
  dateActiveDot: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#c59b27",
  },
  activeDateBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.45)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginBottom: 8,
  },
  activeDateText: {
    fontSize: 11.5,
    color: "#856404",
  },
  activeDateClear: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#090e1a",
    textDecorationLine: "underline",
  },
  dayCard: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 13,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    alignItems: "center",
    minWidth: 82,
  },
  dayCardActive: {
    backgroundColor: "#090e1a",
    borderColor: "#c59b27",
  },
  dayCardTop: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#64748b",
  },
  dayCardDate: {
    fontSize: 12.5,
    fontWeight: "800",
    color: "#090e1a",
    marginTop: 2,
  },
  locationTag: {
    position: "absolute",
    bottom: 11,
    left: 12,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(9, 14, 26, 0.85)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(226, 180, 68, 0.35)",
  },
  locationTagText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "700",
  },
  cardContent: {
    padding: 15,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 11,
  },
  brandText: {
    color: "#9a7514",
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  carName: {
    color: "#090e1a",
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  priceContainer: {
    alignItems: "flex-end",
  },
  priceLabel: {
    color: "#64748b",
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  priceValue: {
    color: "#090e1a",
    fontSize: 19,
    fontWeight: "800",
  },
  planSub: {
    color: "#64748b",
    fontSize: 10.5,
    fontWeight: "600",
  },
  specsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    paddingVertical: 8.5,
    paddingHorizontal: 12,
    marginBottom: 11,
  },
  specItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  specDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: "#cbd5e1",
  },
  specText: {
    color: "#334155",
    fontSize: 11.5,
    fontWeight: "700",
  },
  planChipsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  planPreviewChip: {
    flex: 1,
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.4)",
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  planPreviewChipMonthly: {
    backgroundColor: "#090e1a",
    borderColor: "#c59b27",
  },
  planPreviewLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#856404",
    flex: 1,
  },
  planPreviewPrice: {
    fontSize: 12,
    fontWeight: "800",
    color: "#090e1a",
    marginLeft: 6,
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
    paddingVertical: 12.5,
    borderRadius: 13,
  },
  bookButtonText: {
    color: "#090e1a",
    fontSize: 13.5,
    fontWeight: "800",
  },
  waMiniBtn: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: "#16a34a",
    alignItems: "center",
    justifyContent: "center",
  },
  weddingBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: "#090e1a",
    borderRadius: 18,
    padding: 15,
    marginTop: 4,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.4)",
  },
  weddingIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(197, 155, 39, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.45)",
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
    fontSize: 14,
    fontWeight: "800",
    marginTop: 2,
  },
  weddingSub: {
    color: "#cbd5e1",
    fontSize: 11.5,
    marginTop: 1,
  },
  weddingWaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#16a34a",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  weddingWaText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "800",
  },
  emptyCard: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    padding: 26,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginTop: 10,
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
    fontSize: 12.5,
    fontWeight: "700",
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(9, 14, 26, 0.54)",
    justifyContent: "flex-end",
  },
  sheetCard: {
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#090e1a",
  },
  sheetClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#f1f5f9",
    alignItems: "center",
    justifyContent: "center",
  },
  sheetLabel: {
    fontSize: 10.5,
    fontWeight: "800",
    color: "#64748b",
    letterSpacing: 0.7,
    marginBottom: 8,
    marginTop: 6,
  },
  sheetOptionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 10,
  },
  sheetPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  sheetPillActive: {
    backgroundColor: "#090e1a",
    borderColor: "#090e1a",
  },
  sheetPillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
  },
  sheetPillTextActive: {
    color: "#e2b444",
  },
  sheetFooter: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
  },
  sheetClearBtn: {
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 13,
    backgroundColor: "#f1f5f9",
    justifyContent: "center",
  },
  sheetClearText: {
    color: "#475569",
    fontSize: 13,
    fontWeight: "700",
  },
  sheetApplyBtn: {
    flex: 1,
    backgroundColor: "#e2b444",
    paddingVertical: 13,
    borderRadius: 13,
    alignItems: "center",
  },
  sheetApplyText: {
    color: "#090e1a",
    fontSize: 13.5,
    fontWeight: "800",
  },
});
