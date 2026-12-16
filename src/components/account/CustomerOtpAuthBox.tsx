"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

interface CustomerOtpAuthBoxProps {
  purpose: "login" | "reset_password";
  callbackUrl?: string;
  variant?: "light" | "dark";
}

export default function CustomerOtpAuthBox({
  purpose,
  callbackUrl = "/account",
  variant = "light",
}: CustomerOtpAuthBoxProps) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<"whatsapp" | "sms">("whatsapp");
  const [otp, setOtp] = useState("");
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
        setStep("verify");
        setMsg({
          type: "success",
          text:
            json.message ||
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
          ...(purpose === "reset_password" ? { newPassword } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMsg({ type: "error", text: json.error || "Invalid or expired OTP." });
      } else if (purpose === "login") {
        setMsg({ type: "success", text: "Verified! Signing you in..." });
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

  return (
    <div
      className={
        isDark
          ? "p-4 rounded-3 border border-white/10 bg-white/5"
          : "p-3 rounded-3 border bg-light"
      }
      style={isDark ? undefined : { borderColor: "#e8edf2" }}
    >
      <div className="d-flex align-items-center justify-content-between mb-2">
        <span
          className={`fw-bold ${isDark ? "text-white" : "text-dark"}`}
          style={{ fontSize: "13px" }}
        >
          {purpose === "login"
            ? "Quick Sign In via 6-Digit OTP"
            : "Instant Reset via 6-Digit OTP"}
        </span>
        <span
          className="badge"
          style={{
            background: "rgba(197, 155, 39, 0.16)",
            color: isDark ? "#f7d58b" : "#8d6910",
            fontSize: "10.5px",
          }}
        >
          WhatsApp / SMS
        </span>
      </div>

      {msg && (
        <div
          className={`py-2 px-3 rounded-2 mb-3 ${
            msg.type === "success"
              ? isDark
                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                : "alert alert-success mb-2"
              : isDark
                ? "bg-red-500/15 text-red-300 border border-red-500/30"
                : "alert alert-danger mb-2"
          }`}
          style={{ fontSize: "12px" }}
        >
          {msg.text}
        </div>
      )}

      {step === "request" ? (
        <form onSubmit={handleSendOtp} className="space-y-2">
          <div className="mb-2">
            <label
              className={`d-block fw-semibold mb-1 ${isDark ? "text-neutral-300" : "text-dark"}`}
              style={{ fontSize: "12px" }}
            >
              Registered Mobile Number
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className={
                isDark
                  ? "w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400"
                  : "form-control form-control-sm py-2"
              }
            />
          </div>

          <div className="mb-3">
            <label
              className={`d-block fw-semibold mb-1 ${isDark ? "text-neutral-300" : "text-dark"}`}
              style={{ fontSize: "12px" }}
            >
              Receive OTP Via
            </label>
            <div className="d-flex gap-2">
              <button
                type="button"
                onClick={() => setChannel("whatsapp")}
                className={`flex-1 py-2 px-3 rounded-2 fw-semibold border ${
                  channel === "whatsapp"
                    ? "border-warning bg-warning text-dark"
                    : isDark
                      ? "border-white/10 bg-white/5 text-white"
                      : "border-secondary-subtle bg-white text-dark"
                }`}
                style={{ fontSize: "12px" }}
              >
                WhatsApp
              </button>
              <button
                type="button"
                onClick={() => setChannel("sms")}
                className={`flex-1 py-2 px-3 rounded-2 fw-semibold border ${
                  channel === "sms"
                    ? "border-warning bg-warning text-dark"
                    : isDark
                      ? "border-white/10 bg-white/5 text-white"
                      : "border-secondary-subtle bg-white text-dark"
                }`}
                style={{ fontSize: "12px" }}
              >
                SMS
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-100 py-2.5 px-3 rounded-2 fw-bold border-0"
            style={{
              background: "linear-gradient(135deg, #d8a834 0%, #c59b27 100%)",
              color: "#090e1a",
              fontSize: "13px",
            }}
          >
            {loading
              ? "Sending OTP..."
              : `Send OTP via ${channel === "whatsapp" ? "WhatsApp" : "SMS"}`}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-2">
          <div className="mb-2">
            <label
              className={`d-block fw-semibold mb-1 ${isDark ? "text-neutral-300" : "text-dark"}`}
              style={{ fontSize: "12px" }}
            >
              Enter 6-Digit OTP sent to {phone}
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
              className={
                isDark
                  ? "w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white tracking-widest font-mono"
                  : "form-control form-control-sm py-2 font-monospace"
              }
            />
          </div>

          {purpose === "reset_password" && (
            <div className="mb-2">
              <label
                className={`d-block fw-semibold mb-1 ${isDark ? "text-neutral-300" : "text-dark"}`}
                style={{ fontSize: "12px" }}
              >
                New Password (min 8 chars)
              </label>
              <input
                type="password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white"
              />
            </div>
          )}

          <div className="d-flex gap-2 pt-1">
            <button
              type="submit"
              disabled={loading}
              className="flex-grow-1 py-2.5 px-3 rounded-2 fw-bold border-0"
              style={{
                background: "linear-gradient(135deg, #d8a834 0%, #c59b27 100%)",
                color: "#090e1a",
                fontSize: "13px",
              }}
            >
              {loading
                ? "Verifying..."
                : purpose === "login"
                  ? "Verify OTP & Sign In"
                  : "Verify OTP & Update Password"}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setStep("request");
                setOtp("");
                setMsg(null);
              }}
              className={
                isDark
                  ? "px-3 py-2 rounded-2 border border-white/10 text-neutral-300 text-xs"
                  : "btn btn-sm btn-outline-secondary"
              }
            >
              Back
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
