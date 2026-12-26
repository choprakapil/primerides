import React, { useEffect, useRef } from "react";
import { Animated, Pressable, StyleProp, StyleSheet, View, ViewStyle } from "react-native";

interface ScalePressableProps {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function ScalePressable({
  children,
  onPress,
  disabled,
  scaleTo = 0.975,
  style,
  accessibilityLabel,
}: ScalePressableProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (val: number) => {
    Animated.spring(scale, {
      toValue: val,
      friction: 8,
      tension: 180,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => animateTo(scaleTo)}
      onPressOut={() => animateTo(1)}
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

export function PulsingDot({ color = "#c59b27", size = 9 }: { color?: string; size?: number }) {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.35, duration: 750, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        transform: [{ scale: pulse }],
      }}
    />
  );
}

export function ShimmerBlock({
  width = "100%",
  height = 16,
  borderRadius = 10,
  style,
}: {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.9, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        {
          width: width as any,
          height,
          borderRadius,
          backgroundColor: "#e2e8f0",
          opacity,
        },
        style,
      ]}
    />
  );
}

export function FleetSkeletonList() {
  return (
    <View style={{ gap: 16 }}>
      {[1, 2].map((key) => (
        <View key={key} style={skeletonStyles.card}>
          <ShimmerBlock height={190} borderRadius={0} />
          <View style={{ padding: 15, gap: 10 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <View style={{ gap: 6, flex: 1 }}>
                <ShimmerBlock width="38%" height={11} borderRadius={6} />
                <ShimmerBlock width="68%" height={18} borderRadius={8} />
              </View>
              <ShimmerBlock width={78} height={36} borderRadius={10} />
            </View>
            <ShimmerBlock height={34} borderRadius={10} />
            <ShimmerBlock height={44} borderRadius={12} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function RidesSkeletonList() {
  return (
    <View style={{ padding: 16, gap: 14 }}>
      {[1, 2, 3].map((key) => (
        <View key={key} style={skeletonStyles.rideCard}>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <ShimmerBlock width={76} height={60} borderRadius={12} />
            <View style={{ flex: 1, gap: 7 }}>
              <ShimmerBlock width="55%" height={12} borderRadius={6} />
              <ShimmerBlock width="80%" height={16} borderRadius={8} />
              <ShimmerBlock width="45%" height={11} borderRadius={6} />
            </View>
          </View>
          <ShimmerBlock height={38} borderRadius={12} />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <ShimmerBlock width="60%" height={36} borderRadius={10} />
            <ShimmerBlock width="36%" height={36} borderRadius={10} />
          </View>
        </View>
      ))}
    </View>
  );
}

const skeletonStyles = StyleSheet.create({
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  rideCard: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    gap: 12,
  },
});
