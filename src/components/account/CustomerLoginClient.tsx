"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Lock, User, KeyRound, Smartphone } from "lucide-react";
import { customerLoginAction } from "@/server/actions/customer-auth";
import CustomerOtpAuthBox from "@/components/account/CustomerOtpAuthBox";

interface CustomerLoginClientProps {
  error?: string;
  callbackUrl: string;
}

export default function CustomerLoginClient({
  error,
  callbackUrl,
}: CustomerLoginClientProps) {
  const [mode, setMode] = useState<"password" | "otp">("password");
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div>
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
          <span>Quick OTP</span>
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
            Enter your registered mobile number to receive a 6-digit verification code via WhatsApp or SMS.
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
