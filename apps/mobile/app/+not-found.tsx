import { Link, Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Page Not Found" }} />
      <View style={styles.container}>
        <Text style={styles.title}>This screen doesn&apos;t exist.</Text>
        <Link href="/(tabs)" style={styles.link}>
          <Text style={styles.linkText}>Return to PrimeRides Fleet →</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#f8fafc",
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    color: "#090e1a",
  },
  link: {
    marginTop: 16,
    backgroundColor: "#e2b444",
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  linkText: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#090e1a",
  },
});
