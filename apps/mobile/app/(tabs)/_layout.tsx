import React from "react";
import { Platform } from "react-native";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Car, CalendarCheck, MessageSquareHeart, User } from "lucide-react-native";

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, Platform.OS === "android" ? 10 : 12);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "#9a7514",
        tabBarInactiveTintColor: "#64748b",
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "700",
          marginTop: 2,
        },
        tabBarStyle: {
          backgroundColor: "#ffffff",
          borderTopColor: "#e2e8f0",
          borderTopWidth: 1,
          height: 58 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 8,
          shadowColor: "#0f172a",
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.05,
          shadowRadius: 12,
          elevation: 10,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Fleet",
          tabBarIcon: ({ color, size }) => (
            <Car color={typeof color === "string" ? color : "#64748b"} size={size || 21} />
          ),
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: "My Rides",
          tabBarIcon: ({ color, size }) => (
            <CalendarCheck color={typeof color === "string" ? color : "#64748b"} size={size || 21} />
          ),
        }}
      />
      <Tabs.Screen
        name="concierge"
        options={{
          title: "Hubs & FAQs",
          tabBarIcon: ({ color, size }) => (
            <MessageSquareHeart color={typeof color === "string" ? color : "#64748b"} size={size || 21} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Account",
          tabBarIcon: ({ color, size }) => (
            <User color={typeof color === "string" ? color : "#64748b"} size={size || 21} />
          ),
        }}
      />
    </Tabs>
  );
}
