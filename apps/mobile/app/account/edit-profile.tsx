import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
  ScrollView,
  Image,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { api, API_BASE_URL } from "../../src/services/api";
import { useAuthStore } from "../../src/stores/authStore";
import { safeBack } from "../../src/utils/navigation";
import {
  ChevronLeft,
  Camera,
  Trash2,
  User,
  Mail,
  Phone,
  Lock,
  CheckCircle2,
  MapPin,
  Plus,
} from "lucide-react-native";

export default function EditProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, updateUser, isAuthenticated, isLoading: authLoading } = useAuthStore();

  const [fullName, setFullName] = useState(user?.fullName || "");
  const [email, setEmail] = useState(user?.email || "");

  useEffect(() => {
    if (user) {
      setFullName(user.fullName || "");
      setEmail(user.email || "");
    }
  }, [user?.id, user?.fullName, user?.email]);
  const [savingProfile, setSavingProfile] = useState(false);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  // Saved Delivery Addresses
  const [savedAddresses, setSavedAddresses] = useState<{ id: string; label: string; address: string }[]>([]);
  const [addressesLoaded, setAddressesLoaded] = useState(false);
  const [newAddrLabel, setNewAddrLabel] = useState("Home");
  const [newAddrText, setNewAddrText] = useState("");
  const [savingAddr, setSavingAddr] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.replace("/account/login" as any);
      return;
    }
    api.customer
      .getPreferences()
      .then((res) => {
        if (res.success && Array.isArray(res.data?.savedAddresses)) {
          setSavedAddresses(res.data.savedAddresses);
        }
      })
      .catch(() => {})
      .finally(() => setAddressesLoaded(true));
  }, [authLoading, isAuthenticated, router]);

  const handleAddSavedAddress = async () => {
    if (!addressesLoaded) return;
    if (newAddrText.trim().length < 5) {
      Alert.alert("Address Required", "Please enter a complete delivery address.");
      return;
    }
    setSavingAddr(true);
    const next = [
      ...savedAddresses,
      { id: `addr_${Date.now()}`, label: newAddrLabel.trim() || "Home", address: newAddrText.trim() },
    ];
    const res = await api.customer.saveAddresses(next);
    setSavingAddr(false);
    if (res.success && res.data?.savedAddresses) {
      setSavedAddresses(res.data.savedAddresses);
      setNewAddrText("");
    } else {
      Alert.alert("Save Failed", res.error || "Could not save address.");
    }
  };

  const handleRemoveSavedAddress = async (id: string) => {
    if (!addressesLoaded) return;
    const prev = savedAddresses;
    const next = savedAddresses.filter((a) => a.id !== id);
    setSavedAddresses(next);
    const res = await api.customer.saveAddresses(next);
    if (!res.success) {
      setSavedAddresses(prev);
      Alert.alert("Error", res.error || "Could not delete address.");
    }
  };

  const resolveAvatarUrl = (url?: string | null) => {
    if (!url) return null;
    if (url.startsWith("http://") || url.startsWith("https://")) return url;
    return `${API_BASE_URL}${url}`;
  };

  const avatarUri = resolveAvatarUrl(user?.avatarUrl);

  const handleSaveProfile = async () => {
    if (fullName.trim().length < 2) {
      Alert.alert("Required", "Full name must be at least 2 characters.");
      return;
    }
    setSavingProfile(true);
    const res = await api.auth.updateProfile({
      fullName: fullName.trim(),
      email: email.trim() || null,
    });
    setSavingProfile(false);

    if (res.success && res.data?.customer) {
      updateUser({
        fullName: res.data.customer.fullName,
        email: res.data.customer.email,
      });
      Alert.alert("Saved", "Your profile details have been updated.");
    } else {
      Alert.alert("Update Failed", res.error || "Could not update profile.");
    }
  };

  const handlePickAvatar = async (source: "camera" | "library") => {
    try {
      let result: ImagePicker.ImagePickerResult;
      if (source === "camera") {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== "granted") {
          Alert.alert("Permission Required", "Camera permission is needed to take a photo.");
          return;
        }
        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ["images"],
          base64: true,
          quality: 0.75,
          allowsEditing: true,
          aspect: [1, 1],
        });
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== "granted") {
          Alert.alert("Permission Required", "Photo library permission is needed.");
          return;
        }
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          base64: true,
          quality: 0.75,
          allowsEditing: true,
          aspect: [1, 1],
        });
      }

      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      if (!asset.base64) {
        Alert.alert("Image Error", "Could not read image data. Please try another photo.");
        return;
      }

      setUploadingAvatar(true);
      const mimeType = asset.mimeType || "image/jpeg";
      const fileName = asset.fileName || `avatar_${Date.now()}.jpg`;
      const res = await api.customer.uploadAvatar({
        fileBase64: `data:${mimeType};base64,${asset.base64}`,
        fileName,
        mimeType,
      });
      setUploadingAvatar(false);

      if (res.success && res.data?.avatarUrl) {
        updateUser({ avatarUrl: res.data.avatarUrl });
        Alert.alert("Photo Updated", "Your profile picture has been saved.");
      } else {
        Alert.alert("Upload Failed", res.error || "Could not upload profile photo.");
      }
    } catch (err: any) {
      setUploadingAvatar(false);
      Alert.alert("Upload Error", err?.message || "Failed to update photo.");
    }
  };

  const promptAvatarChoice = () => {
    Alert.alert("Profile Photo", "Choose photo source:", [
      { text: "Take Photo", onPress: () => handlePickAvatar("camera") },
      { text: "Choose from Library", onPress: () => handlePickAvatar("library") },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    const res = await api.customer.removeAvatar();
    setUploadingAvatar(false);
    if (res.success) {
      updateUser({ avatarUrl: null });
    } else {
      Alert.alert("Remove Failed", res.error || "Could not remove profile photo.");
    }
  };

  const handleSavePassword = async () => {
    if (newPassword.length < 8) {
      Alert.alert("Too Short", "Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert("Mismatch", "New password and confirmation do not match.");
      return;
    }

    setSavingPassword(true);
    const res = await api.auth.updateProfile({
      currentPassword: currentPassword || undefined,
      newPassword,
    });
    setSavingPassword(false);

    if (res.success) {
      const targetPhone = user?.phone;
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      if (targetPhone) {
        await useAuthStore.getState().login(targetPhone, newPassword).catch(() => false);
      }
      Alert.alert("Password Updated", "Your new password is active.");
    } else {
      Alert.alert("Error", res.error || "Could not update password.");
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity
          onPress={() => safeBack(router, "/(tabs)/profile")}
          style={styles.backBtn}
        >
          <ChevronLeft size={20} color="#090e1a" />
          <Text style={styles.backText}>Account</Text>
        </TouchableOpacity>
        <Text style={styles.topTitle}>Edit Profile</Text>
        <View style={{ width: 70 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 20 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Photo Card */}
        <View style={styles.photoCard}>
          <View style={styles.avatarCircle}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImg} />
            ) : (
              <Text style={styles.avatarInitial}>
                {String(fullName || user?.fullName || "P").trim().charAt(0).toUpperCase() || "P"}
              </Text>
            )}
          </View>
          <View style={styles.photoActions}>
            <TouchableOpacity
              style={styles.changePhotoBtn}
              onPress={promptAvatarChoice}
              disabled={uploadingAvatar}
            >
              {uploadingAvatar ? (
                <ActivityIndicator size="small" color="#090e1a" />
              ) : (
                <>
                  <Camera size={14} color="#090e1a" />
                  <Text style={styles.changePhotoText}>
                    {avatarUri ? "Change Photo" : "Add Photo"}
                  </Text>
                </>
              )}
            </TouchableOpacity>
            {avatarUri ? (
              <TouchableOpacity
                style={styles.removePhotoBtn}
                onPress={handleRemoveAvatar}
                disabled={uploadingAvatar}
              >
                <Trash2 size={14} color="#dc2626" />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Personal Details */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Personal Information</Text>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Full Name *</Text>
            <View style={styles.inputWrap}>
              <User size={16} color="#9a7514" />
              <TextInput
                style={styles.input}
                value={fullName}
                onChangeText={setFullName}
                placeholder="Enter your full name"
                placeholderTextColor="#94a3b8"
              />
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email Address</Text>
            <View style={styles.inputWrap}>
              <Mail size={16} color="#9a7514" />
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor="#94a3b8"
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Verified Mobile Number</Text>
            <View style={[styles.inputWrap, { backgroundColor: "#f1f5f9" }]}>
              <Phone size={16} color="#64748b" />
              <Text style={styles.readOnlyText}>{user?.phone || "—"}</Text>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, savingProfile && { opacity: 0.7 }]}
            onPress={handleSaveProfile}
            disabled={savingProfile}
          >
            {savingProfile ? (
              <ActivityIndicator size="small" color="#090e1a" />
            ) : (
              <>
                <CheckCircle2 size={16} color="#090e1a" />
                <Text style={styles.primaryBtnText}>Save Profile Changes</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Password Security */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Password &amp; Security</Text>
          <Text style={styles.cardSub}>
            Update or set a password for password sign in alongside Mobile OTP.
          </Text>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Current Password (leave blank if OTP-only)</Text>
            <View style={styles.inputWrap}>
              <Lock size={16} color="#64748b" />
              <TextInput
                style={styles.input}
                value={currentPassword}
                onChangeText={setCurrentPassword}
                placeholder="••••••••"
                placeholderTextColor="#94a3b8"
                secureTextEntry
              />
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>New Password</Text>
            <View style={styles.inputWrap}>
              <Lock size={16} color="#9a7514" />
              <TextInput
                style={styles.input}
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="Min 8 characters"
                placeholderTextColor="#94a3b8"
                secureTextEntry
              />
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Confirm New Password</Text>
            <View style={styles.inputWrap}>
              <Lock size={16} color="#9a7514" />
              <TextInput
                style={styles.input}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Repeat new password"
                placeholderTextColor="#94a3b8"
                secureTextEntry
              />
            </View>
          </View>

          <TouchableOpacity
            style={[styles.secondaryBtn, savingPassword && { opacity: 0.7 }]}
            onPress={handleSavePassword}
            disabled={savingPassword}
          >
            {savingPassword ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={styles.secondaryBtnText}>Update Password</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Saved Delivery Addresses */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Saved Delivery Addresses</Text>
          <Text style={styles.cardSub}>
            Save your Home, Office, or Airport terminal for 1-tap Doorstep Delivery during booking.
          </Text>

          {savedAddresses.map((addr) => (
            <View key={addr.id} style={styles.addrRow}>
              <MapPin size={15} color="#9a7514" />
              <View style={{ flex: 1 }}>
                <Text style={styles.addrLabel}>{addr.label}</Text>
                <Text style={styles.addrText}>{addr.address}</Text>
              </View>
              <TouchableOpacity onPress={() => handleRemoveSavedAddress(addr.id)}>
                <Trash2 size={14} color="#dc2626" />
              </TouchableOpacity>
            </View>
          ))}

          <View style={{ flexDirection: "row", gap: 6 }}>
            {(["Home", "Office", "Airport"] as const).map((lbl) => (
              <TouchableOpacity
                key={lbl}
                onPress={() => setNewAddrLabel(lbl)}
                style={[styles.addrTagChip, newAddrLabel === lbl && styles.addrTagChipActive]}
              >
                <Text
                  style={[styles.addrTagTxt, newAddrLabel === lbl && { color: "#090e1a" }]}
                >
                  {lbl}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.inputWrap}>
            <MapPin size={16} color="#9a7514" />
            <TextInput
              style={styles.input}
              value={newAddrText}
              onChangeText={setNewAddrText}
              placeholder="Enter complete doorstep delivery address"
              placeholderTextColor="#94a3b8"
            />
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, savingAddr && { opacity: 0.7 }]}
            onPress={handleAddSavedAddress}
            disabled={savingAddr}
          >
            <Plus size={15} color="#090e1a" />
            <Text style={styles.primaryBtnText}>
              {savingAddr ? "Saving..." : "Save Delivery Address"}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  topBar: {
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
  topTitle: { color: "#090e1a", fontSize: 16, fontWeight: "800" },
  scrollContent: { padding: 16 },
  photoCard: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 18,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 14,
  },
  avatarCircle: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: "#090e1a",
    borderWidth: 2,
    borderColor: "#c59b27",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    marginBottom: 12,
  },
  avatarImg: { width: "100%", height: "100%" },
  avatarInitial: { color: "#e2b444", fontSize: 30, fontWeight: "800" },
  photoActions: { flexDirection: "row", gap: 8, alignItems: "center" },
  changePhotoBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#e2b444",
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },
  changePhotoText: { color: "#090e1a", fontSize: 12.5, fontWeight: "800" },
  removePhotoBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 14,
    gap: 12,
  },
  cardTitle: { color: "#090e1a", fontSize: 15.5, fontWeight: "800" },
  cardSub: { color: "#64748b", fontSize: 12, marginTop: -6 },
  inputGroup: { gap: 5 },
  label: { color: "#334155", fontSize: 12, fontWeight: "700" },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  input: { flex: 1, color: "#090e1a", fontSize: 13.5, paddingVertical: 11 },
  readOnlyText: { color: "#64748b", fontSize: 13.5, paddingVertical: 11, fontWeight: "600" },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: "#e2b444",
    paddingVertical: 13,
    borderRadius: 12,
    marginTop: 4,
  },
  primaryBtnText: { color: "#090e1a", fontSize: 13.5, fontWeight: "800" },
  secondaryBtn: {
    backgroundColor: "#090e1a",
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 4,
  },
  secondaryBtnText: { color: "#ffffff", fontSize: 13.5, fontWeight: "800" },
  addrRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    padding: 11,
  },
  addrLabel: { color: "#9a7514", fontSize: 11, fontWeight: "800" },
  addrText: { color: "#090e1a", fontSize: 12.5, fontWeight: "600", marginTop: 1 },
  addrTagChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  addrTagChipActive: { backgroundColor: "#e2b444", borderColor: "#c59b27" },
  addrTagTxt: { color: "#64748b", fontSize: 11.5, fontWeight: "700" },
});
