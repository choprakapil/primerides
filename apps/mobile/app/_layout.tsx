import { DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { Stack, useRouter } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import Constants from "expo-constants";
import { useEffect, useRef, useState } from "react";
import { Animated, Image, Linking, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useAuthStore } from "../src/stores/authStore";
import { useCmsStore } from "../src/stores/cmsStore";

function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export { ErrorBoundary } from "expo-router";

SplashScreen.preventAutoHideAsync().catch(() => {});

const luxuryLightTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: "#c59b27",
    background: "#f8fafc",
    card: "#ffffff",
    text: "#0f172a",
    border: "#e2e8f0",
  },
};

export default function RootLayout() {
  const router = useRouter();
  const restoreSession = useAuthStore((state) => state.restoreSession);
  const loadCms = useCmsStore((state) => state.loadCms);
  const mobileApp = useCmsStore((state) => state.mobileApp);
  const [showBrandSplash, setShowBrandSplash] = useState(true);
  const [dismissedUpdatePrompt, setDismissedUpdatePrompt] = useState(false);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const startTime = Date.now();
    Promise.all([restoreSession(), loadCms()]).finally(() => {
      SplashScreen.hideAsync().catch(() => {});
      const elapsed = Date.now() - startTime;
      const delay = Math.max(0, 650 - elapsed);
      setTimeout(() => {
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 280,
          useNativeDriver: true,
        }).start(() => setShowBrandSplash(false));
      }, delay);
    });
  }, [restoreSession, loadCms, fadeAnim]);

  // Tap-to-navigate listener for incoming & cold-start OS push notifications
  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    import("expo-notifications")
      .then(async (Notifications) => {
        const lastResponse = await Notifications.getLastNotificationResponseAsync().catch(() => null);
        const initialRoute = lastResponse?.notification?.request?.content?.data?.route;
        if (typeof initialRoute === "string" && initialRoute.startsWith("/")) {
          router.push(initialRoute as any);
        }

        sub = Notifications.addNotificationResponseReceivedListener((response) => {
          const route = response?.notification?.request?.content?.data?.route;
          if (typeof route === "string" && route.startsWith("/")) {
            router.push(route as any);
          }
        });
      })
      .catch(() => {});
    return () => {
      sub?.remove?.();
    };
  }, [router]);

  const currentVersion = Constants.expoConfig?.version || "1.0.0";
  const needsForceUpdate = Boolean(
    mobileApp?.minSupportedVersion && compareSemver(currentVersion, mobileApp.minSupportedVersion) < 0
  );
  const hasOptionalUpdate = Boolean(
    mobileApp?.forceUpdate &&
      mobileApp?.latestVersion &&
      compareSemver(currentVersion, mobileApp.latestVersion) < 0
  );
  const showMaintenance = Boolean(mobileApp?.maintenanceMode);
  const storeUrl =
    Platform.OS === "ios"
      ? mobileApp?.iosStoreUrl || ""
      : mobileApp?.androidStoreUrl || "";

  return (
    <SafeAreaProvider>
      <ThemeProvider value={luxuryLightTheme}>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: "#f8fafc" },
            animation: "slide_from_right",
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="car/[slug]" options={{ headerShown: false }} />
          <Stack.Screen
            name="account/login"
            options={{
              presentation: "modal",
              headerShown: false,
            }}
          />
          <Stack.Screen name="account/documents" options={{ headerShown: false }} />
          <Stack.Screen name="account/payments" options={{ headerShown: false }} />
          <Stack.Screen name="account/edit-profile" options={{ headerShown: false }} />
          <Stack.Screen name="account/notifications" options={{ headerShown: false }} />
        </Stack>

        {( !showBrandSplash && (showMaintenance || (needsForceUpdate && Boolean(storeUrl)) || (hasOptionalUpdate && !dismissedUpdatePrompt))) && (
          <Modal
            visible
            transparent
            animationType="fade"
            onRequestClose={() => {
              if (!showMaintenance && !needsForceUpdate) {
                setDismissedUpdatePrompt(true);
              }
            }}
          >
            <View style={styles.gateOverlay}>
              <View style={styles.gateCard}>
                <Image
                  source={require("../assets/images/pr-logo.png")}
                  style={{ width: 54, height: 54, marginBottom: 12 }}
                  resizeMode="contain"
                />
                <Text style={styles.gateTitle}>
                  {showMaintenance ? "Scheduled Maintenance" : "Update Available"}
                </Text>
                <Text style={styles.gateSub}>
                  {showMaintenance
                    ? mobileApp?.maintenanceMessage ||
                      "We are upgrading PrimeRides servers. Please check back shortly."
                    : `A newer version (${mobileApp?.latestVersion || "latest"}) of PrimeRides is available for the best booking experience.`}
                </Text>
                {!showMaintenance && storeUrl ? (
                  <TouchableOpacity
                    style={styles.gateBtn}
                    onPress={() => Linking.openURL(storeUrl).catch(() => {})}
                  >
                    <Text style={styles.gateBtnText}>Update App Now</Text>
                  </TouchableOpacity>
                ) : null}
                {!showMaintenance && (!needsForceUpdate || !storeUrl) && (
                  <TouchableOpacity
                    style={styles.gateSkip}
                    onPress={() => setDismissedUpdatePrompt(true)}
                  >
                    <Text style={styles.gateSkipText}>Later</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </Modal>
        )}

        {showBrandSplash && (
          <Animated.View style={[styles.brandSplash, { opacity: fadeAnim }]} pointerEvents="none">
            <View style={styles.splashCrestWrap}>
              <Image
                source={require("../assets/images/pr-logo.png")}
                style={styles.splashLogo}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.splashTitle}>Prime Rides</Text>
            <Text style={styles.splashTagline}>LUXURY SELF-DRIVE &amp; CHAUFFEUR MOBILITY</Text>
            <View style={styles.splashGoldBar} />
          </Animated.View>
        )}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  brandSplash: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "#f8fafc",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 9999,
    paddingHorizontal: 24,
  },
  splashCrestWrap: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: "#090e1a",
    borderWidth: 2,
    borderColor: "#c59b27",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#090e1a",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 8,
    marginBottom: 20,
  },
  splashLogo: {
    width: 82,
    height: 82,
  },
  splashTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: "#090e1a",
    letterSpacing: -0.4,
  },
  splashTagline: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#9a7514",
    letterSpacing: 1.6,
    marginTop: 6,
    textAlign: "center",
  },
  splashGoldBar: {
    width: 44,
    height: 3,
    borderRadius: 2,
    backgroundColor: "#c59b27",
    marginTop: 18,
  },
  gateOverlay: {
    flex: 1,
    backgroundColor: "rgba(9, 14, 26, 0.72)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  gateCard: {
    width: "100%",
    backgroundColor: "#ffffff",
    borderRadius: 22,
    padding: 22,
    alignItems: "center",
  },
  gateTitle: { color: "#090e1a", fontSize: 18, fontWeight: "800" },
  gateSub: { color: "#64748b", fontSize: 13, textAlign: "center", marginTop: 8, lineHeight: 19 },
  gateBtn: {
    marginTop: 16,
    width: "100%",
    backgroundColor: "#e2b444",
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  gateBtnText: { color: "#090e1a", fontSize: 13.5, fontWeight: "800" },
  gateSkip: { marginTop: 10, paddingVertical: 6 },
  gateSkipText: { color: "#64748b", fontSize: 12.5, fontWeight: "700" },
});
