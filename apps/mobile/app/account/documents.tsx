import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
  Modal,
  Image,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { api, API_BASE_URL } from "../../src/services/api";
import { useAuthStore } from "../../src/stores/authStore";
import { IdentityDocument } from "../../src/types";
import { safeBack } from "../../src/utils/navigation";
import {
  ShieldCheck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ChevronLeft,
  Upload,
  Eye,
  X,
} from "lucide-react-native";

const SLOTS = [
  {
    type: "driving_license_front",
    title: "Driving License (Front)",
    desc: "Clear photo showing license number, name, and validity",
  },
  {
    type: "driving_license_back",
    title: "Driving License (Back)",
    desc: "Photo showing authorized vehicle classes",
  },
  {
    type: "aadhaar",
    title: "Aadhaar Card / Passport",
    desc: "Government photo identity proof",
  },
];

export default function MobileDocumentsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, isLoading: authLoading } = useAuthStore();
  const [documents, setDocuments] = useState<IdentityDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{ title: string; url: string } | null>(null);

  const fetchDocs = async () => {
    try {
      const res = await api.documents.getMyDocuments();
      if (res.success && res.data) {
        setDocuments(res.data);
      }
    } catch {
      // Ignore transient error
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.replace("/account/login" as any);
      return;
    }
    fetchDocs();
  }, [authLoading, isAuthenticated]);

  const handlePickAndUpload = async (slotType: string, source: "camera" | "library") => {
    try {
      let result: ImagePicker.ImagePickerResult;

      if (source === "camera") {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== "granted") {
          Alert.alert("Permission Required", "Camera access is needed to capture your document.");
          return;
        }
        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ["images"],
          base64: true,
          quality: 0.8,
          allowsEditing: true,
        });
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== "granted") {
          Alert.alert("Permission Required", "Photo library access is needed to select your document.");
          return;
        }
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          base64: true,
          quality: 0.8,
          allowsEditing: true,
        });
      }

      if (result.canceled || !result.assets || result.assets.length === 0) return;
      const asset = result.assets[0];
      if (!asset.base64) {
        Alert.alert("Error", "Could not read image data. Please try again.");
        return;
      }

      setUploadingSlot(slotType);
      const mimeType = asset.mimeType || "image/jpeg";
      const fileName = asset.fileName || `${slotType}.jpg`;
      const fileBase64 = `data:${mimeType};base64,${asset.base64}`;

      const uploadRes = await api.documents.uploadDocument({
        type: slotType,
        fileBase64,
        fileName,
        mimeType,
      });

      if (uploadRes.success) {
        Alert.alert("Uploaded", "Document submitted successfully for KYC verification.");
        await fetchDocs();
      } else {
        Alert.alert("Upload Failed", uploadRes.error || uploadRes.message || "Failed to upload document.");
      }
    } catch (err: any) {
      Alert.alert("Upload Failed", err.message || "An unexpected error occurred.");
    } finally {
      setUploadingSlot(null);
    }
  };

  const promptUploadOptions = (slotType: string, slotTitle: string) => {
    Alert.alert(
      `Upload ${slotTitle}`,
      "Choose how you would like to add your document:",
      [
        { text: "Take Photo", onPress: () => handlePickAndUpload(slotType, "camera") },
        { text: "Choose from Library", onPress: () => handlePickAndUpload(slotType, "library") },
        { text: "Cancel", style: "cancel" },
      ]
    );
  };

  const getDoc = (type: string) => documents.find((d) => d.type === type);
  const verifiedCount = SLOTS.filter((s) => getDoc(s.type)?.status === "verified").length;
  const uploadedCount = SLOTS.filter((s) => Boolean(getDoc(s.type))).length;
  const progressPct = Math.round((verifiedCount / SLOTS.length) * 100);

  return (
    <View style={styles.container}>
      <View style={[styles.headerRow, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity
          onPress={() => safeBack(router, "/(tabs)/profile")}
          style={styles.backBtn}
        >
          <ChevronLeft size={20} color="#090e1a" />
          <Text style={styles.backText}>Account</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>KYC Verification</Text>
        <View style={{ width: 72 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) + 16 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.progressCard}>
          <View style={styles.progressHeader}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
              <ShieldCheck size={17} color="#e2b444" />
              <Text style={styles.progressTitle}>
                {verifiedCount === SLOTS.length
                  ? "15-Min Airport Fast-Track Unlocked"
                  : `${verifiedCount} of ${SLOTS.length} Documents Verified`}
              </Text>
            </View>
            <Text style={styles.progressPct}>{progressPct}%</Text>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.max(8, progressPct)}%`,
                  backgroundColor: verifiedCount === SLOTS.length ? "#22c55e" : "#e2b444",
                },
              ]}
            />
          </View>
          <Text style={styles.progressSub}>
            {uploadedCount < SLOTS.length
              ? `Upload ${SLOTS.length - uploadedCount} remaining document(s) once for express handover.`
              : verifiedCount === SLOTS.length
                ? "Your Driving License & ID are verified across Delhi NCR & Lucknow."
                : "Submitted documents are under concierge review."}
          </Text>
        </View>

        {isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#c59b27" />
            <Text style={styles.loadingText}>Loading KYC status...</Text>
          </View>
        ) : (
          <View style={styles.slotsContainer}>
            {SLOTS.map((slot) => {
              const doc = getDoc(slot.type);
              const isUploadingThis = uploadingSlot === slot.type;
              return (
                <View key={slot.type} style={styles.slotCard}>
                  <View style={styles.slotHeader}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={styles.slotTitle}>{slot.title}</Text>
                      <Text style={styles.slotDesc}>{slot.desc}</Text>
                    </View>
                    {doc?.status === "verified" ? (
                      <View style={styles.badgeVerified}>
                        <CheckCircle2 size={12} color="#15803d" style={{ marginRight: 4 }} />
                        <Text style={styles.badgeVerifiedText}>Verified</Text>
                      </View>
                    ) : doc?.status === "pending" ? (
                      <View style={styles.badgePending}>
                        <Clock size={12} color="#b45309" style={{ marginRight: 4 }} />
                        <Text style={styles.badgePendingText}>Under Review</Text>
                      </View>
                    ) : doc?.status === "rejected" ? (
                      <View style={styles.badgeRejected}>
                        <AlertTriangle size={12} color="#b91c1c" style={{ marginRight: 4 }} />
                        <Text style={styles.badgeRejectedText}>Rejected</Text>
                      </View>
                    ) : (
                      <View style={styles.badgeUnset}>
                        <Text style={styles.badgeUnsetText}>Required</Text>
                      </View>
                    )}
                  </View>

                  {doc?.status === "rejected" && doc.rejection_reason ? (
                    <View style={styles.rejectionBox}>
                      <Text style={styles.rejectionTitle}>Rejection Reason:</Text>
                      <Text style={styles.rejectionText}>{doc.rejection_reason}</Text>
                    </View>
                  ) : null}

                  <View style={{ flexDirection: "row", gap: 8 }}>
                    {doc?.viewUrl ? (
                      <TouchableOpacity
                        style={styles.previewBtn}
                        onPress={() =>
                          setPreviewDoc({
                            title: slot.title,
                            url: doc.viewUrl!.startsWith("http")
                              ? doc.viewUrl!
                              : `${API_BASE_URL}${doc.viewUrl}`,
                          })
                        }
                      >
                        <Eye size={14} color="#090e1a" />
                        <Text style={styles.previewBtnText}>Preview</Text>
                      </TouchableOpacity>
                    ) : null}

                    <TouchableOpacity
                      style={[styles.uploadBtn, { flex: 1 }, isUploadingThis && { opacity: 0.7 }]}
                      disabled={uploadingSlot !== null}
                      onPress={() => promptUploadOptions(slot.type, slot.title)}
                    >
                      {isUploadingThis ? (
                        <>
                          <ActivityIndicator size="small" color="#090e1a" style={{ marginRight: 6 }} />
                          <Text style={styles.uploadBtnText}>Uploading...</Text>
                        </>
                      ) : (
                        <>
                          <Upload size={14} color="#090e1a" style={{ marginRight: 6 }} />
                          <Text style={styles.uploadBtnText}>
                            {doc ? "Replace Photo" : "Upload Document Photo"}
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={!!previewDoc}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewDoc(null)}
      >
        <View style={styles.previewBackdrop}>
          <View style={styles.previewCard}>
            <View style={styles.previewHeader}>
              <Text style={styles.previewTitle}>{previewDoc?.title}</Text>
              <TouchableOpacity onPress={() => setPreviewDoc(null)}>
                <X size={20} color="#090e1a" />
              </TouchableOpacity>
            </View>
            {previewDoc ? (
              <Image
                source={{ uri: previewDoc.url }}
                style={styles.previewImg}
                resizeMode="contain"
              />
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  headerRow: {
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
  headerTitle: { color: "#090e1a", fontSize: 16, fontWeight: "800" },
  content: { padding: 16 },
  progressCard: {
    backgroundColor: "#090e1a",
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.45)",
    marginBottom: 16,
    gap: 10,
  },
  progressHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  progressTitle: { color: "#ffffff", fontSize: 13.5, fontWeight: "800" },
  progressPct: { color: "#e2b444", fontSize: 13, fontWeight: "800" },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.14)",
    overflow: "hidden",
  },
  progressFill: { height: "100%", borderRadius: 4 },
  progressSub: { color: "#cbd5e1", fontSize: 11.5, lineHeight: 16 },
  infoCard: {
    backgroundColor: "#fffbeb",
    padding: 15,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(197, 155, 39, 0.35)",
    marginBottom: 16,
  },
  infoTitleRow: { flexDirection: "row", alignItems: "center", marginBottom: 6, gap: 6 },
  infoTitle: { color: "#856404", fontSize: 13.5, fontWeight: "800" },
  infoText: { color: "#475569", fontSize: 12, lineHeight: 17 },
  center: { paddingVertical: 50, alignItems: "center" },
  loadingText: { color: "#64748b", fontSize: 12.5, marginTop: 10 },
  slotsContainer: { gap: 12 },
  slotCard: {
    backgroundColor: "#ffffff",
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  slotHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  slotTitle: { color: "#090e1a", fontSize: 14.5, fontWeight: "800" },
  slotDesc: { color: "#64748b", fontSize: 11.5, marginTop: 3 },
  badgeVerified: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f0fdf4",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeVerifiedText: { color: "#15803d", fontSize: 10.5, fontWeight: "800" },
  badgePending: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fffbeb",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgePendingText: { color: "#b45309", fontSize: 10.5, fontWeight: "800" },
  badgeRejected: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fef2f2",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeRejectedText: { color: "#b91c1c", fontSize: 10.5, fontWeight: "800" },
  badgeUnset: {
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeUnsetText: { color: "#64748b", fontSize: 10.5, fontWeight: "700" },
  rejectionBox: {
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  rejectionTitle: { color: "#b91c1c", fontSize: 11, fontWeight: "800" },
  rejectionText: { color: "#dc2626", fontSize: 11.5, marginTop: 2 },
  uploadBtn: {
    backgroundColor: "#e2b444",
    paddingVertical: 11,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  uploadBtnText: { color: "#090e1a", fontSize: 12.5, fontWeight: "800" },
  previewBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
  },
  previewBtnText: { color: "#090e1a", fontSize: 12.5, fontWeight: "700" },
  previewBackdrop: {
    flex: 1,
    backgroundColor: "rgba(9, 14, 26, 0.72)",
    justifyContent: "center",
    padding: 18,
  },
  previewCard: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 14,
  },
  previewHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  previewTitle: { color: "#090e1a", fontSize: 15, fontWeight: "800" },
  previewImg: { width: "100%", height: 340, borderRadius: 12, backgroundColor: "#f8fafc" },
});
