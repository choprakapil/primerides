import React from "react";
import Link from "next/link";
import { customerResetPasswordAction } from "@/server/actions/customer-auth";
import { validatePasswordResetToken } from "@/server/auth/password-reset";
import { Lock, ArrowRight, ShieldCheck, AlertCircle } from "lucide-react";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import { buildPageMetadata, getPageMeta } from "@/server/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return buildPageMetadata("/account/reset-password", {
    title: "Reset Password — PrimeRides Customer Portal",
    description: "Choose a new strong password for your PrimeRides self-drive rental account.",
  });
}

export default async function CustomerResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const params = await searchParams;
  const token = params?.token?.trim();

  const [rawTokenValidation, seoMeta] = await Promise.all([
    token ? validatePasswordResetToken(token) : Promise.resolve(null),
    getPageMeta("/account/reset-password"),
  ]);
  const tokenValidation = rawTokenValidation || {
    valid: false,
    error: "No recovery token was provided.",
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    height: "46px",
    borderRadius: "12px",
    paddingLeft: "42px",
    paddingRight: "14px",
    fontSize: "14px",
    backgroundColor: "#f8fafc",
    border: "1px solid #e2e8f0",
    color: "#090e1a",
  };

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
              }}
            >
              <img
                src="/assets/img/PRLogo.png"
                alt="PrimeRides"
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </Link>
            <h1 style={{ fontSize: "22px", fontWeight: 800, color: "#090e1a", margin: "0 0 6px 0" }}>
              Set New Password
            </h1>
            <p style={{ fontSize: "13.5px", color: "#64748b", margin: 0 }}>
              Choose a strong 8+ character password for your PrimeRides account.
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
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{params.error}</span>
            </div>
          )}

          {!tokenValidation.valid ? (
            <div style={{ textAlign: "center" }}>
              <div
                style={{
                  width: "48px",
                  height: "48px",
                  margin: "0 auto 14px",
                  borderRadius: "14px",
                  backgroundColor: "#fef2f2",
                  border: "1px solid #fecaca",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#dc2626",
                }}
              >
                <AlertCircle size={22} />
              </div>
              <h2 style={{ fontSize: "16px", fontWeight: 700, color: "#090e1a", marginBottom: "8px" }}>
                Invalid or Expired Link
              </h2>
              <p style={{ fontSize: "13px", color: "#64748b", marginBottom: "20px", lineHeight: 1.5 }}>
                {tokenValidation.error || "This recovery link is invalid or has expired for security reasons."}
              </p>
              <Link
                href="/account/forgot-password"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  width: "100%",
                  height: "46px",
                  borderRadius: "12px",
                  background: "linear-gradient(135deg, #d8a834 0%, #c59b27 55%, #b88d22 100%)",
                  color: "#090e1a",
                  fontWeight: 700,
                  fontSize: "14px",
                  textDecoration: "none",
                }}
              >
                <span>Request a New Reset Link</span>
                <ArrowRight size={16} />
              </Link>
            </div>
          ) : (
            <form action={customerResetPasswordAction} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <input type="hidden" name="token" value={token} />

              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "12px",
                  backgroundColor: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                }}
              >
                <div
                  style={{
                    width: "34px",
                    height: "34px",
                    borderRadius: "10px",
                    backgroundColor: "#fef3c7",
                    color: "#92400e",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 800,
                    fontSize: "13px",
                  }}
                >
                  {tokenValidation.customerName?.[0]?.toUpperCase() || "U"}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "#090e1a" }}>
                    {tokenValidation.customerName}
                  </div>
                  <div style={{ fontSize: "12px", color: "#64748b" }}>
                    {tokenValidation.customerEmail || tokenValidation.customerPhone}
                  </div>
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                  New Password *
                </label>
                <div style={{ position: "relative" }}>
                  <Lock size={16} color="#94a3b8" style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)" }} />
                  <input
                    type="password"
                    name="password"
                    required
                    minLength={8}
                    placeholder="Minimum 8 characters"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                  Confirm New Password *
                </label>
                <div style={{ position: "relative" }}>
                  <Lock size={16} color="#94a3b8" style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)" }} />
                  <input
                    type="password"
                    name="confirmPassword"
                    required
                    minLength={8}
                    placeholder="Repeat your new password"
                    style={inputStyle}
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
                  marginTop: "6px",
                }}
              >
                <span>Update Password &amp; Sign In</span>
                <ArrowRight size={16} />
              </button>
            </form>
          )}

          <div style={{ marginTop: "20px", paddingTop: "16px", borderTop: "1px solid #e2e8f0", textAlign: "center", fontSize: "13px", color: "#64748b" }}>
            Remember your password?{" "}
            <Link href="/account/login" style={{ color: "#8d6910", fontWeight: 700, textDecoration: "none" }}>
              Sign In
            </Link>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", marginTop: "16px", fontSize: "12px", color: "#64748b" }}>
          <ShieldCheck size={15} color="#059669" />
          <span>Encrypted with Argon2id &amp; Active Session Invalidation</span>
        </div>
      </div>
    </div>
    <BottomSeoSection html={seoMeta?.bottom_seo_html} />
  </>
  );
}
