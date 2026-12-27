"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, User, KeyRound, Smartphone, ShieldCheck, CheckCircle2 } from "lucide-react";
import {
  customerClearPendingVerifyAction,
  customerLoginAction,
} from "@/server/actions/customer-auth";
import CustomerOtpAuthBox from "@/components/account/CustomerOtpAuthBox";
import { sanitizeInternalCallbackUrl } from "@/lib/safeRedirect";

interface CustomerLoginClientProps {
  error?: string;
  success?: string;
  callbackUrl: string;
  registered?: boolean;
  initialIdentifier?: string;
  pendingPhoneMasked?: string;
}

export default function CustomerLoginClient({
  error,
  success,
  callbackUrl,
  registered = false,
  initialIdentifier = "",
  pendingPhoneMasked,
}: CustomerLoginClientProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"otp" | "password">("otp");
  const [showPassword, setShowPassword] = useState(false);

  // First-time password login OTP verification state
  const [verifyChannel, setVerifyChannel] = useState<"whatsapp" | "sms">("whatsapp");
  const [verifyStep, setVerifyStep] = useState<"request" | "verify">("request");
  const [verifyOtp, setVerifyOtp] = useState("");
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleSendFirstLoginOtp = async () => {
    setVerifyMsg(null);
    setVerifyLoading(true);
    try {
      const res = await fetch("/api/v1/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "first_login_verify", channel: verifyChannel }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setVerifyMsg({ type: "error", text: json.error || "Failed to send verification OTP." });
      } else {
        setVerifyStep("verify");
        setVerifyMsg({
          type: "success",
          text:
            json.message ||
            `6-digit OTP sent via ${verifyChannel === "whatsapp" ? "WhatsApp" : "SMS"}.`,
        });
      }
    } catch {
      setVerifyMsg({ type: "error", text: "Network error while sending OTP." });
    } finally {
      setVerifyLoading(false);
    }
  };

  const handleVerifyFirstLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyMsg(null);
    setVerifyLoading(true);
    try {
      const res = await fetch("/api/v1/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "first_login_verify",
          otp: verifyOtp,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setVerifyMsg({ type: "error", text: json.error || "Invalid or expired OTP." });
      } else {
        setVerifyMsg({ type: "success", text: "Mobile verified! Signing you in..." });
        const safeTarget = sanitizeInternalCallbackUrl(callbackUrl, "/account");
        window.location.assign(safeTarget);
      }
    } catch {
      setVerifyMsg({ type: "error", text: "Network error while verifying OTP." });
    } finally {
      setVerifyLoading(false);
    }
  };

  if (pendingPhoneMasked) {
    return (
      <div>
        <div
          style={{
            padding: "14px 16px",
            borderRadius: "14px",
            backgroundColor: "#fdf8ea",
            border: "1px solid #e6cf8b",
            marginBottom: "18px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
            <ShieldCheck size={16} color="#8d6910" />
            <span style={{ fontSize: "13.5px", fontWeight: 700, color: "#090e1a" }}>
              First-Time Mobile Verification Required
            </span>
          </div>
          <p style={{ fontSize: "12.5px", color: "#475569", margin: 0, lineHeight: 1.5 }}>
            For your security, verify <strong>{pendingPhoneMasked}</strong> once via OTP on your first sign-in. You won&apos;t need this again on future password logins.
          </p>
        </div>

        {verifyMsg && (
          <div
            style={{
              padding: "10px 12px",
              borderRadius: "10px",
              marginBottom: "14px",
              fontSize: "12.5px",
              fontWeight: 500,
              lineHeight: 1.45,
              backgroundColor: verifyMsg.type === "success" ? "#ecfdf5" : "#fef2f2",
              color: verifyMsg.type === "success" ? "#065f46" : "#991b1b",
              border: verifyMsg.type === "success" ? "1px solid #a7f3d0" : "1px solid #fecaca",
            }}
          >
            {verifyMsg.text}
          </div>
        )}

        {verifyStep === "request" ? (
          <div>
            <div style={{ marginBottom: "18px" }}>
              <label
                style={{
                  display: "block",
                  fontSize: "12.5px",
                  fontWeight: 600,
                  color: "#1e293b",
                  marginBottom: "6px",
                }}
              >
                Receive 6-Digit Verification OTP Via
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                {[
                  { key: "whatsapp" as const, label: "WhatsApp" },
                  { key: "sms" as const, label: "SMS" },
                ].map((opt) => {
                  const active = verifyChannel === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setVerifyChannel(opt.key)}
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
                        border: active ? "1.5px solid #c59b27" : "1px solid #e2e8f0",
                        backgroundColor: active ? "#fdf7e3" : "#ffffff",
                        color: active ? "#090e1a" : "#475569",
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
              type="button"
              disabled={verifyLoading}
              onClick={handleSendFirstLoginOtp}
              style={{
                width: "100%",
                height: "46px",
                borderRadius: "12px",
                border: "none",
                background: "linear-gradient(135deg, #d8a834 0%, #c59b27 55%, #b88d22 100%)",
                color: "#090e1a",
                fontWeight: 700,
                fontSize: "14px",
                cursor: verifyLoading ? "wait" : "pointer",
                boxShadow: "0 6px 18px rgba(197, 155, 39, 0.28)",
                opacity: verifyLoading ? 0.75 : 1,
              }}
            >
              {verifyLoading
                ? "Sending OTP..."
                : `Send Verification OTP via ${verifyChannel === "whatsapp" ? "WhatsApp" : "SMS"}`}
            </button>
          </div>
        ) : (
          <form onSubmit={handleVerifyFirstLoginOtp}>
            <div style={{ marginBottom: "14px" }}>
              <label
                htmlFor="first-login-otp-input"
                style={{
                  display: "block",
                  fontSize: "12.5px",
                  fontWeight: 600,
                  color: "#1e293b",
                  marginBottom: "6px",
                }}
              >
                Enter 6-Digit OTP sent to <span style={{ color: "#8d6910" }}>{pendingPhoneMasked}</span>
              </label>
              <input
                id="first-login-otp-input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={verifyOtp}
                onChange={(e) => setVerifyOtp(e.target.value.replace(/[^0-9]/g, ""))}
                placeholder="123456"
                style={{
                  width: "100%",
                  height: "46px",
                  borderRadius: "12px",
                  padding: "0 14px",
                  backgroundColor: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  color: "#090e1a",
                  letterSpacing: "0.28em",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                  fontWeight: 700,
                  textAlign: "center",
                  fontSize: "16px",
                }}
              />
            </div>

            <div style={{ display: "flex", gap: "10px" }}>
              <button
                type="submit"
                disabled={verifyLoading}
                style={{
                  flex: 1,
                  height: "46px",
                  borderRadius: "12px",
                  border: "none",
                  background: "linear-gradient(135deg, #d8a834 0%, #c59b27 55%, #b88d22 100%)",
                  color: "#090e1a",
                  fontWeight: 700,
                  fontSize: "14px",
                  cursor: verifyLoading ? "wait" : "pointer",
                  boxShadow: "0 6px 18px rgba(197, 155, 39, 0.28)",
                }}
              >
                {verifyLoading ? "Verifying..." : "Verify Phone & Sign In"}
              </button>
              <button
                type="button"
                disabled={verifyLoading}
                onClick={() => {
                  setVerifyStep("request");
                  setVerifyOtp("");
                  setVerifyMsg(null);
                }}
                style={{
                  height: "46px",
                  padding: "0 16px",
                  borderRadius: "12px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                  backgroundColor: "#ffffff",
                  color: "#475569",
                  border: "1px solid #cbd5e1",
                }}
              >
                Resend
              </button>
            </div>
          </form>
        )}

        <form action={customerClearPendingVerifyAction} style={{ marginTop: "14px", textAlign: "center" }}>
          <input type="hidden" name="callbackUrl" value={callbackUrl} />
          <button
            type="submit"
            style={{
              background: "transparent",
              border: "none",
              color: "#64748b",
              fontSize: "12.5px",
              fontWeight: 600,
              cursor: "pointer",
              textDecoration: "underline",
            }}
          >
            Back to Password Sign In
          </button>
        </form>
      </div>
    );
  }

  return (
    <div>
      {success && !error && (
        <div
          style={{
            padding: "10px 14px",
            borderRadius: "12px",
            marginBottom: "18px",
            backgroundColor: "#ecfdf5",
            border: "1px solid #a7f3d0",
            color: "#065f46",
            fontSize: "13px",
            fontWeight: 500,
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <CheckCircle2 size={16} color="#059669" style={{ flexShrink: 0 }} />
          <span>{success}</span>
        </div>
      )}

      {registered && !error && (
        <div
          style={{
            padding: "10px 14px",
            borderRadius: "12px",
            marginBottom: "18px",
            backgroundColor: "#ecfdf5",
            border: "1px solid #a7f3d0",
            color: "#065f46",
            fontSize: "13px",
            fontWeight: 500,
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <CheckCircle2 size={16} color="#059669" style={{ flexShrink: 0 }} />
          <span>Account created! Sign in with your password to verify your mobile number via OTP (first time only).</span>
        </div>
      )}

      {error && (
        <div
          style={{
            padding: "10px 14px",
            borderRadius: "12px",
            marginBottom: "18px",
            backgroundColor: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#991b1b",
            fontSize: "13px",
            fontWeight: 500,
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <i className="fi fi-rr-exclamation" style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {/* Clean 2-tab Sign-In Switcher */}
      <div
        role="tablist"
        aria-label="Sign-in method"
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "6px",
          padding: "5px",
          borderRadius: "14px",
          backgroundColor: "#f4f1ea",
          border: "1px solid #e7e0d2",
          marginBottom: "22px",
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "otp"}
          onClick={() => setMode("otp")}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "7px",
            height: "40px",
            borderRadius: "10px",
            border: mode === "otp" ? "1px solid #e5d8b7" : "1px solid transparent",
            backgroundColor: mode === "otp" ? "#ffffff" : "transparent",
            color: mode === "otp" ? "#090e1a" : "#64748b",
            fontSize: "13px",
            fontWeight: 700,
            cursor: "pointer",
            boxShadow: mode === "otp" ? "0 2px 6px rgba(9, 14, 26, 0.06)" : "none",
            transition: "all 150ms ease",
          }}
        >
          <Smartphone size={14} color={mode === "otp" ? "#b88d22" : "#64748b"} />
          <span>Mobile OTP</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === "password"}
          onClick={() => setMode("password")}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "7px",
            height: "40px",
            borderRadius: "10px",
            border: mode === "password" ? "1px solid #e5d8b7" : "1px solid transparent",
            backgroundColor: mode === "password" ? "#ffffff" : "transparent",
            color: mode === "password" ? "#090e1a" : "#64748b",
            fontSize: "13px",
            fontWeight: 700,
            cursor: "pointer",
            boxShadow: mode === "password" ? "0 2px 6px rgba(9, 14, 26, 0.06)" : "none",
            transition: "all 150ms ease",
          }}
        >
          <KeyRound size={14} color={mode === "password" ? "#b88d22" : "#64748b"} />
          <span>Password</span>
        </button>
      </div>

      {mode === "password" ? (
        <form action={customerLoginAction}>
          <input type="hidden" name="callbackUrl" value={callbackUrl} />

          <div style={{ marginBottom: "16px" }}>
            <label
              htmlFor="customer-login-identifier"
              style={{
                display: "block",
                fontSize: "12.5px",
                fontWeight: 600,
                color: "#1e293b",
                marginBottom: "6px",
              }}
            >
              Mobile Number or Email Address
            </label>
            <div style={{ position: "relative" }}>
              <User
                size={16}
                color="#94a3b8"
                style={{
                  position: "absolute",
                  left: "14px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  pointerEvents: "none",
                }}
              />
              <input
                type="text"
                name="identifier"
                id="customer-login-identifier"
                required
                defaultValue={initialIdentifier}
                autoComplete="username"
                placeholder="+91 98765 43210 or your email"
                style={{
                  width: "100%",
                  height: "46px",
                  borderRadius: "12px",
                  paddingLeft: "42px",
                  paddingRight: "14px",
                  fontSize: "14px",
                  backgroundColor: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  color: "#090e1a",
                }}
              />
            </div>
          </div>

          <div style={{ marginBottom: "14px" }}>
            <label
              htmlFor="customer-login-password"
              style={{
                display: "block",
                fontSize: "12.5px",
                fontWeight: 600,
                color: "#1e293b",
                marginBottom: "6px",
              }}
            >
              Password
            </label>
            <div style={{ position: "relative" }}>
              <Lock
                size={16}
                color="#94a3b8"
                style={{
                  position: "absolute",
                  left: "14px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  pointerEvents: "none",
                }}
              />
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                id="customer-login-password"
                required
                autoComplete="current-password"
                placeholder="Enter your password"
                style={{
                  width: "100%",
                  height: "46px",
                  borderRadius: "12px",
                  paddingLeft: "42px",
                  paddingRight: "42px",
                  fontSize: "14px",
                  backgroundColor: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  color: "#090e1a",
                }}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((prev) => !prev)}
                style={{
                  position: "absolute",
                  right: "10px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  border: "none",
                  background: "transparent",
                  color: "#64748b",
                  cursor: "pointer",
                  padding: "4px",
                  display: "flex",
                  alignItems: "center",
                }}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "20px",
              gap: "8px",
            }}
          >
            <label
              htmlFor="rememberMe"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "13px",
                color: "#64748b",
                cursor: "pointer",
                margin: 0,
              }}
            >
              <input
                type="checkbox"
                id="rememberMe"
                defaultChecked
                style={{ accentColor: "#c59b27", width: "15px", height: "15px" }}
              />
              <span>Remember me</span>
            </label>

            <Link
              href={
                callbackUrl && callbackUrl !== "/account"
                  ? `/account/forgot-password?callbackUrl=${encodeURIComponent(callbackUrl)}`
                  : "/account/forgot-password"
              }
              style={{
                fontSize: "13px",
                fontWeight: 600,
                color: "#8d6910",
                textDecoration: "none",
              }}
            >
              Forgot password?
            </Link>
          </div>

          <button
            type="submit"
            style={{
              width: "100%",
              height: "46px",
              borderRadius: "12px",
              border: "none",
              background: "linear-gradient(135deg, #d8a834 0%, #c59b27 55%, #b88d22 100%)",
              color: "#090e1a",
              fontWeight: 700,
              fontSize: "14px",
              cursor: "pointer",
              boxShadow: "0 6px 18px rgba(197, 155, 39, 0.28)",
            }}
          >
            Sign In to Portal
          </button>
        </form>
      ) : (
        <div>
          <p
            style={{
              fontSize: "12.5px",
              color: "#64748b",
              marginBottom: "14px",
              lineHeight: 1.5,
            }}
          >
            Enter your mobile number to receive a 6-digit OTP via WhatsApp or SMS. If you are new, your account is created automatically.
          </p>
          <CustomerOtpAuthBox
            purpose="login"
            callbackUrl={callbackUrl}
            variant="light"
            hideHeader
          />
        </div>
      )}
    </div>
  );
}
