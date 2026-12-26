import React, { useEffect, useRef, useState } from "react";
import { Animated, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CarFront, CalendarCheck2, Headphones, CircleUserRound } from "lucide-react-native";
import MobileTopHeader from "../../components/MobileTopHeader";
import LuxuryDrawer from "../../components/LuxuryDrawer";

const TAB_CONFIG: Record<string, { label: string; icon: React.ComponentType<any> }> = {
  index: { label: "Fleet", icon: CarFront },
  bookings: { label: "My Rides", icon: CalendarCheck2 },
  concierge: { label: "Help", icon: Headphones },
  profile: { label: "Account", icon: CircleUserRound },
};

function TabDockItem({
  routeName,
  focused,
  onPress,
  onLongPress,
}: {
  routeName: string;
  focused: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const cfg = TAB_CONFIG[routeName] || { label: routeName, icon: CarFront };
  const IconComp = cfg.icon;
  const scaleAnim = useRef(new Animated.Value(focused ? 1 : 0.96)).current;
  const pillOpacity = useRef(new Animated.Value(focused ? 1 : 0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: focused ? 1.04 : 0.96,
        friction: 7,
        tension: 120,
        useNativeDriver: true,
      }),
      Animated.timing(pillOpacity, {
        toValue: focused ? 1 : 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();
  }, [focused, scaleAnim, pillOpacity]);

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={focused ? { selected: true } : {}}
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.8}
      style={styles.tabTouch}
    >
      <Animated.View style={[styles.tabInner, { transform: [{ scale: scaleAnim }] }]}>
        <Animated.View
          pointerEvents="none"
          style={[styles.activeGlowPill, { opacity: pillOpacity }]}
        />
        <IconComp
          size={20}
          strokeWidth={focused ? 2.4 : 1.9}
          color={focused ? "#e2b444" : "#94a3b8"}
        />
        <Text
          numberOfLines={1}
          style={[styles.tabLabel, focused ? styles.tabLabelActive : styles.tabLabelIdle]}
        >
          {cfg.label}
        </Text>
      </Animated.View>
    </TouchableOpacity>
  );
}

interface TabBarLikeProps {
  state: { index: number; routes: Array<{ key: string; name: string; params?: any }> };
  emitter?: { emit: (opts: { type: any; target?: string; canPreventDefault?: boolean }) => any };
  navigateToTab?: (routeKey: string) => void;
  navigation?: {
    emit: (e: { type: string; target?: string; canPreventDefault?: boolean }) => { defaultPrevented?: boolean };
    navigate: (name: string, params?: any) => void;
  };
}

function LuxuryTabBar({ state, emitter, navigateToTab, navigation }: TabBarLikeProps) {
  const insets = useSafeAreaInsets();
  const bottomMargin = Math.max(insets.bottom, Platform.OS === "android" ? 10 : 12);

  return (
    <View pointerEvents="box-none" style={[styles.dockWrapper, { bottom: bottomMargin }]}>
      <View style={styles.dock}>
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;

          const onPress = () => {
            const event = emitter
              ? emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true })
              : navigation?.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
            if (!isFocused && !event?.defaultPrevented) {
              if (navigateToTab) {
                navigateToTab(route.key);
              } else {
                navigation?.navigate(route.name, route.params);
              }
            }
          };

          const onLongPress = () => {
            if (emitter) {
              emitter.emit({ type: "tabLongPress", target: route.key });
            } else {
              navigation?.emit({ type: "tabLongPress", target: route.key });
            }
          };

          return (
            <TabDockItem
              key={route.key}
              routeName={route.name}
              focused={isFocused}
              onPress={onPress}
              onLongPress={onLongPress}
            />
          );
        })}
      </View>
    </View>
  );
}

export default function TabLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <View style={{ flex: 1, backgroundColor: "#f8fafc" }}>
      <MobileTopHeader onOpenDrawer={() => setDrawerOpen(true)} />
      <View style={{ flex: 1 }}>
        <Tabs
          tabBar={(props) => <LuxuryTabBar {...props} />}
          screenOptions={{ headerShown: false }}
        >
          <Tabs.Screen name="index" options={{ title: "Fleet" }} />
          <Tabs.Screen name="bookings" options={{ title: "My Rides" }} />
          <Tabs.Screen name="concierge" options={{ title: "Help" }} />
          <Tabs.Screen name="profile" options={{ title: "Account" }} />
        </Tabs>
      </View>
      <LuxuryDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  dockWrapper: {
    position: "absolute",
    left: 14,
    right: 14,
    alignItems: "center",
  },
  dock: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#090e1a",
    borderRadius: 26,
    paddingHorizontal: 6,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.32)",
    shadowColor: "#090e1a",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 22,
    elevation: 14,
  },
  tabTouch: {
    flex: 1,
    alignItems: "center",
  },
  tabInner: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 7,
    borderRadius: 20,
    position: "relative",
    overflow: "hidden",
  },
  activeGlowPill: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(226, 180, 68, 0.16)",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(226, 180, 68, 0.28)",
  },
  tabLabel: {
    fontSize: 10.5,
    marginTop: 3,
    letterSpacing: 0.15,
  },
  tabLabelActive: {
    color: "#e2b444",
    fontWeight: "800",
  },
  tabLabelIdle: {
    color: "#94a3b8",
    fontWeight: "600",
  },
});
