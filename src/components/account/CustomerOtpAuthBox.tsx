"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

interface CustomerOtpAuthBoxProps {
  purpose: "login" | "reset_password";
  callbackUrl?: string;
  variant?: "light" | "dark";
  hideHeader?: boolean;
}

export default function CustomerOtpAuthBox({
  purpose,
  callbackUrl = "/account",
  variant = "light",
  hideHeader = false,
}: CustomerOtpAuthBoxProps) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<"whatsapp" | "sms">("whatsapp");
  const [otp, setOtp] = useState("");
  const [fullName, setFullName] = useState("");
  const [isNewUser, setIsNewUser] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState<"request" | "verify">("request");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const isDark = variant === "dark";

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, purpose, channel }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMsg({ type: "error", text: json.error || "Failed to send OTP." });
      } else {
        const newUserFlag = Boolean(json.data?.isNewUser) && purpose === "login";
        setIsNewUser(newUserFlag);
        setStep("verify");
        setMsg({
          type: "success",
          text: newUserFlag
            ? `Welcome to PrimeRides! 6-digit OTP sent via ${channel === "whatsapp" ? "WhatsApp" : "SMS"}. Enter your name and OTP to continue.`
            : json.message ||
              `6-digit OTP sent via ${channel === "whatsapp" ? "WhatsApp" : "SMS"}.`,
        });
      }
    } catch {
      setMsg({ type: "error", text: "Network error while sending OTP." });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          purpose,
          otp,
          ...(purpose === "login" && isNewUser ? { fullName } : {}),
          ...(purpose === "reset_password" ? { newPassword } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMsg({ type: "error", text: json.error || "Invalid or expired OTP." });
      } else if (purpose === "login") {
        setMsg({
          type: "success",
          text: isNewUser ? "Account created! Signing you in..." : "Verified! Signing you in...",
        });
        const safeTarget = callbackUrl.startsWith("/") ? callbackUrl : "/account";
        router.push(safeTarget);
        router.refresh();
      } else {
        setStep("request");
        setOtp("");
        setNewPassword("");
        setMsg({
          type: "success",
          text: json.message || "Password updated successfully! You can sign in now.",
        });
      }
    } catch {
      setMsg({ type: "error", text: "Network error while verifying OTP." });
    } finally {
      setLoading(false);
    }
  };

  const labelStyle: React.CSSProperties = {
    fontSize: "12.5px",
    fontWeight: 600,
    color: isDark ? "#cbd5e1" : "#1e293b",
    marginBottom: "6px",
    display: "block",
  };

  const inputStyle: React.CSSProperties = isDark
    ? {
        width: "100%",
        height: "46px",
        borderRadius: "12px",
        padding: "0 14px",
        fontSize: "14px",
        backgroundColor: "rgba(255,255,255,0.06)",
        border: "1px solid rgba(255,255,255,0.14)",
        color: "#ffffff",
      }
    : {
        width: "100%",
        height: "46px",
        borderRadius: "12px",
        padding: "0 14px",
        fontSize: "14px",
        backgroundColor: "#f8fafc",
        border: "1px solid #e2e8f0",
        color: "#090e1a",
      };

  return (
    <div
      style={
        hideHeader
          ? undefined
          : isDark
            ? {
                padding: "16px",
                borderRadius: "14px",
                border: "1px solid rgba(255,255,255,0.1)",
                backgroundColor: "rgba(255,255,255,0.04)",
              }
            : {
                padding: "16px",
                borderRadius: "14px",
                border: "1px solid #e8e2d5",
                backgroundColor: "#faf8f3",
              }
      }
    >
      {!hideHeader && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "12px",
            gap: "8px",
          }}
        >
          <span
            style={{
              fontSize: "13px",
              fontWeight: 700,
              color: isDark ? "#ffffff" : "#090e1a",
            }}
          >
            {purpose === "login"
              ? "Quick Sign In via 6-Digit OTP"
              : "Instant Reset via 6-Digit OTP"}
          </span>
          <span
            style={{
              backgroundColor: "rgba(197, 155, 39, 0.14)",
              color: isDark ? "#f7d58b" : "#8d6910",
              fontSize: "10.5px",
              fontWeight: 700,
              padding: "4px 9px",
              borderRadius: "999px",
              whiteSpace: "nowrap",
            }}
          >
            WhatsApp / SMS
          </span>
        </div>
      )}

      {msg && (
        <div
          style={{
            padding: "10px 12px",
            borderRadius: "10px",
            marginBottom: "14px",
            fontSize: "12.5px",
            fontWeight: 500,
            lineHeight: 1.45,
            backgroundColor:
              msg.type === "success"
                ? isDark
                  ? "rgba(16, 185, 129, 0.16)"
                  : "#ecfdf5"
                : isDark
                  ? "rgba(239, 68, 68, 0.16)"
                  : "#fef2f2",
            color:
              msg.type === "success"
                ? isDark
                  ? "#6ee7b7"
                  : "#065f46"
                : isDark
                  ? "#fca5a5"
                  : "#991b1b",
            border:
              msg.type === "success"
                ? isDark
                  ? "1px solid rgba(16, 185, 129, 0.3)"
                  : "1px solid #a7f3d0"
                : isDark
                  ? "1px solid rgba(239, 68, 68, 0.3)"
                  : "1px solid #fecaca",
          }}
        >
          {msg.text}
        </div>
      )}

      {step === "request" ? (
        <form onSubmit={handleSendOtp}>
          <div style={{ marginBottom: "14px" }}>
            <label style={labelStyle}>
              {purpose === "login" ? "Mobile Number" : "Registered Mobile Number"}
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              style={inputStyle}
            />
            {purpose === "login" && (
              <p
                style={{
                  fontSize: "11.5px",
                  color: isDark ? "#94a3b8" : "#64748b",
                  margin: "6px 0 0 0",
                }}
              >
                New to PrimeRides? Enter your mobile number — we&apos;ll create your account automatically.
              </p>
            )}
          </div>

          <div style={{ marginBottom: "18px" }}>
            <label style={labelStyle}>Receive OTP Via</label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              {[
                { key: "whatsapp" as const, label: "WhatsApp" },
                { key: "sms" as const, label: "SMS" },
              ].map((opt) => {
                const active = channel === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setChannel(opt.key)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "8px",
                      height: "42px",
                      borderRadius: "11px",
                      fontSize: "13px",
                      fontWeight: 700,
                      cursor: "pointer",
                      transition: "all 150ms ease",
                      border: active
                        ? "1.5px solid #c59b27"
                        : isDark
                          ? "1px solid rgba(255,255,255,0.12)"
                          : "1px solid #e2e8f0",
                      backgroundColor: active
                        ? isDark
                          ? "rgba(197, 155, 39, 0.2)"
                          : "#fdf7e3"
                        : isDark
                          ? "rgba(255,255,255,0.04)"
                          : "#ffffff",
                      color: active
                        ? isDark
                          ? "#f7d58b"
                          : "#090e1a"
                        : isDark
                          ? "#cbd5e1"
                          : "#475569",
                      boxShadow: active ? "0 2px 8px rgba(197, 155, 39, 0.14)" : "none",
                    }}
                  >
                    <span
                      style={{
                        width: "8px",
                        height: "8px",
                        borderRadius: "999px",
                        backgroundColor: active ? "#c59b27" : "#cbd5e1",
                      }}
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              height: "46px",
              borderRadius: "12px",
              border: "none",
              background: "linear-gradient(135deg, #d8a834 0%, #c59b27 55%, #b88d22 100%)",
              color: "#090e1a",
              fontWeight: 700,
              fontSize: "14px",
              cursor: loading ? "wait" : "pointer",
              boxShadow: "0 6px 18px rgba(197, 155, 39, 0.28)",
              opacity: loading ? 0.75 : 1,
            }}
          >
            {loading
              ? "Sending OTP..."
              : `Send OTP via ${channel === "whatsapp" ? "WhatsApp" : "SMS"}`}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp}>
          <div style={{ marginBottom: "14px" }}>
            <label style={labelStyle}>
              Enter 6-Digit OTP sent to <span style={{ color: "#8d6910" }}>{phone}</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="123456"
              style={{
                ...inputStyle,
                letterSpacing: "0.28em",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontWeight: 700,
                textAlign: "center",
                fontSize: "16px",
              }}
            />
          </div>

          {purpose === "login" && isNewUser && (
            <div style={{ marginBottom: "14px" }}>
              <label style={labelStyle}>Your Full Name</label>
              <input
                type="text"
                minLength={2}
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Kapil Chopra"
                style={inputStyle}
              />
            </div>
          )}

          {purpose === "reset_password" && (
            <div style={{ marginBottom: "14px" }}>
              <label style={labelStyle}>New Password (min 8 characters)</label>
              <input
                type="password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new strong password"
                style={inputStyle}
              />
            </div>
          )}

          <div style={{ display: "flex", gap: "10px", paddingTop: "2px" }}>
            <button
              type="submit"
              disabled={loading}
              style={{
                flex: 1,
                height: "46px",
                borderRadius: "12px",
                border: "none",
                background: "linear-gradient(135deg, #d8a834 0%, #c59b27 55%, #b88d22 100%)",
                color: "#090e1a",
                fontWeight: 700,
                fontSize: "14px",
                cursor: loading ? "wait" : "pointer",
                boxShadow: "0 6px 18px rgba(197, 155, 39, 0.28)",
              }}
            >
              {loading
                ? "Verifying..."
                : purpose === "login"
                  ? isNewUser
                    ? "Verify OTP & Create Account"
                    : "Verify OTP & Sign In"
                  : "Verify OTP & Update Password"}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setStep("request");
                setOtp("");
                setFullName("");
                setIsNewUser(false);
                setMsg(null);
              }}
              style={{
                height: "46px",
                padding: "0 16px",
                borderRadius: "12px",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
                backgroundColor: isDark ? "rgba(255,255,255,0.06)" : "#ffffff",
                color: isDark ? "#e2e8f0" : "#475569",
                border: isDark ? "1px solid rgba(255,255,255,0.14)" : "1px solid #cbd5e1",
              }}
            >
              Back
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
