"use client";

import React, { useState } from "react";
import { Phone, ArrowRight, KeyRound, Smartphone } from "lucide-react";
import { customerRequestPasswordResetAction } from "@/server/actions/customer-auth";
import CustomerOtpAuthBox from "@/components/account/CustomerOtpAuthBox";

interface CustomerForgotPasswordClientProps {
  initialIdentifier?: string;
}

export default function CustomerForgotPasswordClient({
  initialIdentifier = "",
}: CustomerForgotPasswordClientProps) {
  const [mode, setMode] = useState<"otp" | "link">("otp");

  return (
    <div>
      <div
        role="tablist"
        aria-label="Password recovery method"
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
          }}
        >
          <Smartphone size={14} color={mode === "otp" ? "#b88d22" : "#64748b"} />
          <span>OTP Reset</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === "link"}
          onClick={() => setMode("link")}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "7px",
            height: "40px",
            borderRadius: "10px",
            border: mode === "link" ? "1px solid #e5d8b7" : "1px solid transparent",
            backgroundColor: mode === "link" ? "#ffffff" : "transparent",
            color: mode === "link" ? "#090e1a" : "#64748b",
            fontSize: "13px",
            fontWeight: 700,
            cursor: "pointer",
            boxShadow: mode === "link" ? "0 2px 6px rgba(9, 14, 26, 0.06)" : "none",
          }}
        >
          <KeyRound size={14} color={mode === "link" ? "#b88d22" : "#64748b"} />
          <span>Reset Link</span>
        </button>
      </div>

      {mode === "otp" ? (
        <div>
          <p
            style={{
              fontSize: "12.5px",
              color: "#64748b",
              marginBottom: "14px",
              lineHeight: 1.5,
            }}
          >
            Verify your registered mobile number with a 6-digit WhatsApp or SMS code to set a new password right away.
          </p>
          <CustomerOtpAuthBox purpose="reset_password" variant="light" hideHeader />
        </div>
      ) : (
        <form action={customerRequestPasswordResetAction}>
          <div style={{ marginBottom: "18px" }}>
            <label
              htmlFor="forgot-identifier"
              style={{
                display: "block",
                fontSize: "12.5px",
                fontWeight: 600,
                color: "#1e293b",
                marginBottom: "6px",
              }}
            >
              Phone Number or Email Address
            </label>
            <div style={{ position: "relative" }}>
              <Phone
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
                id="forgot-identifier"
                type="text"
                name="identifier"
                required
                defaultValue={initialIdentifier}
                placeholder="+91 98765 43210 or email@domain.com"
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
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              boxShadow: "0 6px 18px rgba(197, 155, 39, 0.28)",
            }}
          >
            <span>Send Recovery Link</span>
            <ArrowRight size={16} />
          </button>
        </form>
      )}
    </div>
  );
}
