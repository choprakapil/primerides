import { DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef, useState } from "react";
import { Animated, Image, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useAuthStore } from "../src/stores/authStore";
import { useCmsStore } from "../src/stores/cmsStore";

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
  const restoreSession = useAuthStore((state) => state.restoreSession);
  const loadCms = useCmsStore((state) => state.loadCms);
  const [showBrandSplash, setShowBrandSplash] = useState(true);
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
          <Stack.Screen
            name="account/register"
            options={{
              presentation: "modal",
              headerShown: false,
            }}
          />
          <Stack.Screen name="account/documents" options={{ headerShown: false }} />
          <Stack.Screen name="account/payments" options={{ headerShown: false }} />
          <Stack.Screen name="account/edit-profile" options={{ headerShown: false }} />
        </Stack>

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
});
