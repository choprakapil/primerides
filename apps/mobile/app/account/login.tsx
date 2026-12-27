import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { api } from "../../src/services/api";
import { useAuthStore } from "../../src/stores/authStore";
import { safeBack } from "../../src/utils/navigation";
import { Lock, Phone, ArrowRight, Smartphone, KeyRound, ChevronLeft } from "lucide-react-native";

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { login, sendLoginOtp, verifyLoginOtp, isLoading, error } = useAuthStore();

  const [mode, setMode] = useState<"otp" | "password" | "reset">("otp");
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<"whatsapp" | "sms">("whatsapp");
  const [otpStep, setOtpStep] = useState<"request" | "verify">("request");
  const [otp, setOtp] = useState("");
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [resendSecs, setResendSecs] = useState(0);
  const otpInputRef = useRef<any>(null);

  useEffect(() => {
    if (resendSecs <= 0) return;
    const t = setTimeout(() => setResendSecs((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendSecs]);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  // Forgot Password via OTP State
  const [resetPhone, setResetPhone] = useState("");
  const [resetOtp, setResetOtp] = useState("");
  const [resetNewPass, setResetNewPass] = useState("");
  const [resetStep, setResetStep] = useState<"request" | "verify">("request");
  const [resetBusy, setResetBusy] = useState(false);

  const handleSendResetOtp = async () => {
    if (!resetPhone.trim()) {
      Alert.alert("Required", "Enter your registered mobile number.");
      return;
    }
    setResetBusy(true);
    const res = await api.auth.sendOtp({
      phone: resetPhone.trim(),
      purpose: "reset_password",
      channel,
    });
    setResetBusy(false);
    if (res.success) {
      setResetStep("verify");
      setOtpNotice(res.message || "Reset OTP sent.");
    } else {
      Alert.alert("Error", res.error || "Could not send reset OTP.");
    }
  };

  const handleResetPassword = async () => {
    if (!resetOtp.trim() || resetNewPass.length < 8) {
      Alert.alert("Required", "Enter the 6-digit OTP and a new password (min 8 chars).");
      return;
    }
    setResetBusy(true);
    const res = await api.auth.verifyOtp({
      phone: resetPhone.trim(),
      otp: resetOtp.trim(),
      purpose: "reset_password",
      newPassword: resetNewPass,
    });
    setResetBusy(false);
    if (res.success) {
      Alert.alert("Password Reset", "Password updated! You can now sign in.");
      setMode("password");
      setIdentifier(resetPhone.trim());
      setResetStep("request");
      setResetOtp("");
      setResetNewPass("");
    } else {
      Alert.alert("Failed", res.error || "Invalid or expired OTP.");
    }
  };

  const handleSendOtp = async () => {
    if (!phone.trim()) {
      Alert.alert("Required", "Please enter your 10-digit mobile number.");
      return;
    }
    const res = await sendLoginOtp(phone.trim(), channel);
    if (res.ok) {
      setOtpStep("verify");
      setOtp("");
      setResendSecs(30);
      setOtpNotice(res.message || `6-digit OTP sent via ${channel.toUpperCase()}.`);
      setTimeout(() => otpInputRef.current?.focus(), 180);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otp.trim()) {
      Alert.alert("Required", "Please enter the 6-digit OTP.");
      return;
    }
    const success = await verifyLoginOtp(phone.trim(), otp.trim());
    if (success) {
      safeBack(router);
    }
  };

  const handleLogin = async () => {
    if (!identifier.trim() || !password) {
      Alert.alert("Required", "Please provide your mobile/email and password.");
      return;
    }
    const success = await login(identifier.trim(), password);
    if (success) {
      safeBack(router);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: insets.top }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      {/* Top Bar with Reliable Back */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => safeBack(router)} style={styles.backBtn}>
          <ChevronLeft size={20} color="#090e1a" />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>Member Sign In</Text>
        <View style={{ width: 64 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.logoBadge}>
            <Image
              source={require("../../assets/images/pr-logo.png")}
              style={styles.logoImg}
              resizeMode="contain"
            />
          </View>
          <Text style={styles.brandSubtitle}>PRIMERIDES SELF-DRIVE</Text>
          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.subtitle}>
            Enter your mobile number for instant 6-digit OTP sign in. New accounts are created automatically.
          </Text>
        </View>

        {/* Auth Method Switcher */}
        <View style={styles.modeBox}>
          <TouchableOpacity
            onPress={() => {
              useAuthStore.setState({ error: null });
              setOtpNotice(null);
              setMode("otp");
            }}
            style={[styles.modeBtn, mode === "otp" && styles.modeBtnActive]}
          >
            <Smartphone size={14} color={mode === "otp" ? "#090e1a" : "#64748b"} />
            <Text style={[styles.modeBtnText, mode === "otp" && styles.modeBtnTextActive]}>
              Mobile OTP
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              useAuthStore.setState({ error: null });
              setOtpNotice(null);
              setMode("password");
            }}
            style={[styles.modeBtn, mode === "password" && styles.modeBtnActive]}
          >
            <KeyRound size={14} color={mode === "password" ? "#090e1a" : "#64748b"} />
            <Text style={[styles.modeBtnText, mode === "password" && styles.modeBtnTextActive]}>
              Password
            </Text>
          </TouchableOpacity>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {otpNotice && (mode === "otp" || mode === "reset") ? (
          <View style={styles.noticeBox}>
            <Text style={styles.noticeText}>{otpNotice}</Text>
          </View>
        ) : null}

        {mode === "otp" ? (
          <View style={styles.formCard}>
            {otpStep === "request" ? (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Mobile Number</Text>
                  <View style={styles.inputWrapper}>
                    <Phone size={16} color="#9a7514" style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder="+91 98112 23344"
                      placeholderTextColor="#94a3b8"
                      value={phone}
                      onChangeText={setPhone}
                      keyboardType="phone-pad"
                    />
                  </View>
                </View>

                <View style={styles.channelRow}>
                  {(["whatsapp", "sms"] as const).map((ch) => (
                    <TouchableOpacity
                      key={ch}
                      onPress={() => setChannel(ch)}
                      style={[styles.channelChip, channel === ch && styles.channelChipActive]}
                    >
                      <Text
                        style={[
                          styles.channelChipText,
                          channel === ch && styles.channelChipTextActive,
                        ]}
                      >
                        {ch === "whatsapp" ? "WhatsApp OTP" : "SMS OTP"}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity
                  style={[styles.submitBtn, isLoading && { opacity: 0.7 }]}
                  onPress={handleSendOtp}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <ActivityIndicator color="#090e1a" />
                  ) : (
                    <View style={styles.btnContent}>
                      <Text style={styles.submitBtnText}>Send 6-Digit OTP</Text>
                      <ArrowRight size={16} color="#090e1a" />
                    </View>
                  )}
                </TouchableOpacity>
              </>
            ) : (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Enter 6-Digit OTP ({phone})</Text>
                  <TouchableOpacity
                    activeOpacity={1}
                    onPress={() => otpInputRef.current?.focus()}
                    style={styles.otpBoxesRow}
                  >
                    {Array.from({ length: 6 }).map((_, idx) => {
                      const char = otp[idx] || "";
                      const isFocused = idx === Math.min(5, otp.length);
                      return (
                        <View
                          key={idx}
                          style={[
                            styles.otpBox,
                            char ? styles.otpBoxFilled : null,
                            isFocused ? styles.otpBoxActive : null,
                          ]}
                        >
                          <Text style={styles.otpBoxText}>{char}</Text>
                        </View>
                      );
                    })}
                    <TextInput
                      ref={otpInputRef}
                      style={styles.otpHiddenInput}
                      value={otp}
                      onChangeText={(t) => setOtp(t.replace(/[^0-9]/g, "").slice(0, 6))}
                      keyboardType="number-pad"
                      textContentType="oneTimeCode"
                      autoComplete="sms-otp"
                      maxLength={6}
                    />
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[styles.submitBtn, isLoading && { opacity: 0.7 }]}
                  onPress={handleVerifyOtp}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <ActivityIndicator color="#090e1a" />
                  ) : (
                    <View style={styles.btnContent}>
                      <Text style={styles.submitBtnText}>Verify &amp; Sign In</Text>
                      <ArrowRight size={16} color="#090e1a" />
                    </View>
                  )}
                </TouchableOpacity>

                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 4 }}>
                  <TouchableOpacity
                    disabled={resendSecs > 0 || isLoading}
                    onPress={handleSendOtp}
                  >
                    <Text style={[styles.resendText, resendSecs > 0 && { opacity: 0.5, textDecorationLine: "none" }]}>
                      {resendSecs > 0 ? `Resend OTP in ${resendSecs}s` : "Resend OTP"}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setOtpStep("request");
                      setOtp("");
                      setOtpNotice(null);
                    }}
                  >
                    <Text style={styles.resendText}>Change number</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        ) : mode === "password" ? (
          <View style={styles.formCard}>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Phone Number or Email</Text>
              <View style={styles.inputWrapper}>
                <Phone size={16} color="#9a7514" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="+91 98112 23344 or email"
                  placeholderTextColor="#94a3b8"
                  value={identifier}
                  onChangeText={setIdentifier}
                  autoCapitalize="none"
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Password</Text>
              <View style={styles.inputWrapper}>
                <Lock size={16} color="#9a7514" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="••••••••"
                  placeholderTextColor="#94a3b8"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                />
              </View>
            </View>

            <TouchableOpacity
              style={[styles.submitBtn, isLoading && { opacity: 0.7 }]}
              onPress={handleLogin}
              disabled={isLoading}
            >
              {isLoading ? (
                <ActivityIndicator color="#090e1a" />
              ) : (
                <View style={styles.btnContent}>
                  <Text style={styles.submitBtnText}>Sign In</Text>
                  <ArrowRight size={16} color="#090e1a" />
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                useAuthStore.setState({ error: null });
                setMode("reset");
                setOtpNotice(null);
              }}
              style={{ alignItems: "center", paddingVertical: 4 }}
            >
              <Text style={styles.resendText}>Forgot Password? Reset via OTP</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {mode === "reset" && (
          <View style={[styles.formCard, { marginTop: 10 }]}>
            <Text style={{ color: "#090e1a", fontSize: 15, fontWeight: "800" }}>
              Reset Password via OTP
            </Text>
            {resetStep === "request" ? (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Registered Mobile Number</Text>
                  <View style={styles.inputWrapper}>
                    <Phone size={16} color="#9a7514" style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder="+91 98112 23344"
                      placeholderTextColor="#94a3b8"
                      value={resetPhone}
                      onChangeText={setResetPhone}
                      keyboardType="phone-pad"
                    />
                  </View>
                </View>

                <View style={styles.channelRow}>
                  {(["whatsapp", "sms"] as const).map((ch) => (
                    <TouchableOpacity
                      key={ch}
                      onPress={() => setChannel(ch)}
                      style={[styles.channelChip, channel === ch && styles.channelChipActive]}
                    >
                      <Text
                        style={[
                          styles.channelChipText,
                          channel === ch && styles.channelChipTextActive,
                        ]}
                      >
                        {ch === "whatsapp" ? "WhatsApp OTP" : "SMS OTP"}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TouchableOpacity
                  style={styles.submitBtn}
                  onPress={handleSendResetOtp}
                  disabled={resetBusy}
                >
                  {resetBusy ? (
                    <ActivityIndicator color="#090e1a" />
                  ) : (
                    <Text style={styles.submitBtnText}>Send Reset OTP</Text>
                  )}
                </TouchableOpacity>
              </>
            ) : (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>6-Digit OTP</Text>
                  <View style={styles.inputWrapper}>
                    <Lock size={16} color="#9a7514" style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder="123456"
                      placeholderTextColor="#94a3b8"
                      value={resetOtp}
                      onChangeText={setResetOtp}
                      keyboardType="number-pad"
                      maxLength={6}
                    />
                  </View>
                </View>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>New Password</Text>
                  <View style={styles.inputWrapper}>
                    <Lock size={16} color="#9a7514" style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder="Min 8 characters"
                      placeholderTextColor="#94a3b8"
                      value={resetNewPass}
                      onChangeText={setResetNewPass}
                      secureTextEntry
                    />
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.submitBtn}
                  onPress={handleResetPassword}
                  disabled={resetBusy}
                >
                  {resetBusy ? (
                    <ActivityIndicator color="#090e1a" />
                  ) : (
                    <Text style={styles.submitBtnText}>Verify OTP &amp; Reset Password</Text>
                  )}
                </TouchableOpacity>
                <View style={{ flexDirection: "row", justifyContent: "space-between", paddingTop: 4 }}>
                  <TouchableOpacity
                    onPress={() => {
                      setResetStep("request");
                      setResetOtp("");
                    }}
                  >
                    <Text style={styles.resendText}>Change Mobile Number</Text>
                  </TouchableOpacity>
                  <TouchableOpacity disabled={resetBusy} onPress={handleSendResetOtp}>
                    <Text style={styles.resendText}>Resend OTP</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
            <TouchableOpacity
              onPress={() => setMode("password")}
              style={{ alignItems: "center", paddingVertical: 4 }}
            >
              <Text style={styles.resendText}>Back to Password Sign In</Text>
            </TouchableOpacity>
          </View>
        )}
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
    paddingVertical: 10,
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
  topBarTitle: { color: "#090e1a", fontSize: 15, fontWeight: "800" },
  scrollContent: { padding: 20, paddingBottom: 40 },
  header: { alignItems: "center", marginBottom: 22, marginTop: 8 },
  logoBadge: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#090e1a",
    borderWidth: 2,
    borderColor: "#c59b27",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  logoImg: { width: 46, height: 46 },
  brandSubtitle: { color: "#9a7514", fontSize: 10.5, fontWeight: "800", letterSpacing: 1.4 },
  title: { color: "#090e1a", fontSize: 24, fontWeight: "800", marginTop: 4 },
  subtitle: { color: "#64748b", fontSize: 12.5, textAlign: "center", marginTop: 6, lineHeight: 18 },
  modeBox: {
    flexDirection: "row",
    gap: 6,
    backgroundColor: "#e2e8f0",
    padding: 4,
    borderRadius: 13,
    marginBottom: 16,
  },
  modeBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
  },
  modeBtnActive: { backgroundColor: "#ffffff" },
  modeBtnText: { color: "#64748b", fontSize: 12.5, fontWeight: "700" },
  modeBtnTextActive: { color: "#090e1a", fontWeight: "800" },
  errorBox: {
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
    padding: 12,
    borderRadius: 12,
    marginBottom: 14,
  },
  errorText: { color: "#dc2626", fontSize: 12.5, fontWeight: "600" },
  noticeBox: {
    backgroundColor: "#f0fdf4",
    borderWidth: 1,
    borderColor: "#bbf7d0",
    padding: 12,
    borderRadius: 12,
    marginBottom: 14,
  },
  noticeText: { color: "#15803d", fontSize: 12.5, fontWeight: "600" },
  formCard: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    gap: 14,
  },
  inputGroup: { gap: 6 },
  label: { color: "#334155", fontSize: 12, fontWeight: "700" },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, color: "#090e1a", fontSize: 14, paddingVertical: 12 },
  channelRow: { flexDirection: "row", gap: 8 },
  channelChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  channelChipActive: { backgroundColor: "#090e1a", borderColor: "#090e1a" },
  channelChipText: { color: "#475569", fontSize: 12, fontWeight: "700" },
  channelChipTextActive: { color: "#ffffff" },
  submitBtn: {
    backgroundColor: "#e2b444",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  btnContent: { flexDirection: "row", alignItems: "center", gap: 8 },
  submitBtnText: { color: "#090e1a", fontSize: 14.5, fontWeight: "800" },
  resendText: { color: "#64748b", fontSize: 12, textDecorationLine: "underline", fontWeight: "600" },
  otpBoxesRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    position: "relative",
  },
  otpBox: {
    flex: 1,
    height: 50,
    borderRadius: 12,
    backgroundColor: "#f8fafc",
    borderWidth: 1.5,
    borderColor: "#cbd5e1",
    alignItems: "center",
    justifyContent: "center",
  },
  otpBoxActive: {
    borderColor: "#c59b27",
    backgroundColor: "#fffdf5",
  },
  otpBoxFilled: {
    borderColor: "#090e1a",
    backgroundColor: "#ffffff",
  },
  otpBoxText: {
    fontSize: 20,
    fontWeight: "800",
    color: "#090e1a",
  },
  otpHiddenInput: {
    position: "absolute",
    width: "100%",
    height: "100%",
    opacity: 0.02,
  },
});
