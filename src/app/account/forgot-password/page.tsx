import React from "react";
import Link from "next/link";
import { ShieldCheck, CheckCircle2, ArrowLeft } from "lucide-react";
import CustomerForgotPasswordClient from "@/components/account/CustomerForgotPasswordClient";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import { buildPageMetadata, getPageMeta } from "@/server/seo";

export async function generateMetadata() {
  return buildPageMetadata("/account/forgot-password", {
    title: "Forgot Password — PrimeRides Customer Portal",
    description: "Reset your PrimeRides account password securely using verified recovery links or mobile OTP.",
  });
}

export default async function CustomerForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; sent?: string; identifier?: string; token?: string }>;
}) {
  const params = await searchParams;
  const isSent = params?.sent === "true";
  const seoMeta = await getPageMeta("/account/forgot-password");

  return (
    <>
      <CustomHeadTags html={seoMeta?.custom_head_html} />
      <div
      className="customer-auth-page"
      style={{
        minHeight: "100vh",
        width: "100%",
        backgroundColor: "#f7f5f0",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "36px 16px",
      }}
    >
      <div style={{ width: "100%", maxWidth: "460px" }}>
        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "20px",
            border: "1px solid #e8e2d5",
            boxShadow: "0 16px 40px -12px rgba(9, 14, 26, 0.10)",
            padding: "32px 28px",
          }}
        >
          {/* Brand Header */}
          <div style={{ textAlign: "center", marginBottom: "24px" }}>
            <Link
              href="/"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "56px",
                height: "56px",
                borderRadius: "16px",
                backgroundColor: "#090e1a",
                border: "1.5px solid rgba(197, 155, 39, 0.55)",
                padding: "6px",
                marginBottom: "14px",
                boxShadow: "0 6px 18px rgba(9, 14, 26, 0.18)",
              }}
            >
              <img
                src="/assets/img/PRLogo.png"
                alt="PrimeRides"
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </Link>
            <h1
              style={{
                fontSize: "21px",
                fontWeight: 800,
                color: "#090e1a",
                margin: "0 0 6px 0",
                letterSpacing: "-0.01em",
              }}
            >
              Reset Your <span style={{ color: "#b88d22" }}>Password</span>
            </h1>
            <p
              style={{
                fontSize: "13px",
                color: "#64748b",
                margin: 0,
                lineHeight: 1.5,
              }}
            >
              Verify via instant 6-digit OTP or request a recovery link.
            </p>
          </div>

          {params?.error && (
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
              }}
            >
              {params.error}
            </div>
          )}

          {isSent ? (
            <div>
              <div
                style={{
                  padding: "14px",
                  borderRadius: "12px",
                  backgroundColor: "#ecfdf5",
                  border: "1px solid #a7f3d0",
                  color: "#065f46",
                  fontSize: "13px",
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "10px",
                  marginBottom: "18px",
                }}
              >
                <CheckCircle2 size={18} color="#059669" style={{ flexShrink: 0, marginTop: "2px" }} />
                <div>
                  <p style={{ fontWeight: 700, margin: "0 0 4px 0" }}>
                    Recovery Instructions Dispatched
                  </p>
                  <p style={{ margin: 0, lineHeight: 1.5 }}>
                    If an active account is registered with{" "}
                    <strong style={{ color: "#8d6910" }}>{params.identifier}</strong>, a recovery
                    link has been sent. It remains valid for 60 minutes.
                  </p>
                </div>
              </div>

              <Link
                href="/account/login"
                style={{
                  width: "100%",
                  height: "44px",
                  borderRadius: "12px",
                  backgroundColor: "#f8fafc",
                  border: "1px solid #cbd5e1",
                  color: "#090e1a",
                  fontWeight: 600,
                  fontSize: "13px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  textDecoration: "none",
                }}
              >
                <ArrowLeft size={15} />
                <span>Return to Sign In</span>
              </Link>
            </div>
          ) : (
            <CustomerForgotPasswordClient initialIdentifier={params?.identifier || ""} />
          )}

          <div
            style={{
              marginTop: "24px",
              paddingTop: "18px",
              borderTop: "1px solid #f1ede4",
              textAlign: "center",
            }}
          >
            <p style={{ fontSize: "13px", color: "#64748b", margin: 0 }}>
              Remember your password?{" "}
              <Link
                href="/account/login"
                style={{ fontWeight: 700, color: "#8d6910", textDecoration: "none" }}
              >
                Sign In
              </Link>
            </p>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "6px",
            marginTop: "18px",
            fontSize: "11.5px",
            color: "#64748b",
            fontWeight: 500,
          }}
        >
          <ShieldCheck size={15} color="#059669" />
          <span>Single-use SHA-256 tokens with automatic 60-minute expiry</span>
        </div>
      </div>
    </div>
    <BottomSeoSection html={seoMeta?.bottom_seo_html} />
  </>
  );
}
