import React from "react";
import Link from "next/link";
import { customerRegisterAction } from "@/server/actions/customer-auth";
import { Phone, Mail, User, Lock, ArrowRight, ShieldCheck } from "lucide-react";
import NotificationChannelPicker from "@/components/account/NotificationChannelPicker";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import { buildPageMetadata, getPageMeta } from "@/server/seo";
import { sanitizeInternalCallbackUrl } from "@/lib/safeRedirect";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return buildPageMetadata("/account/register", {
    title: "Create Account — PrimeRides Customer Portal",
    description: "Create your PrimeRides account for instant digital KYC and luxury self-drive rentals.",
  });
}

export default async function CustomerRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; callbackUrl?: string }>;
}) {
  const params = await searchParams;
  const safeCallbackUrl = sanitizeInternalCallbackUrl(params?.callbackUrl, "/account");

  const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: "12.5px",
    fontWeight: 600,
    color: "#1e293b",
    marginBottom: "6px",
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

  const iconStyle: React.CSSProperties = {
    position: "absolute",
    left: "14px",
    top: "50%",
    transform: "translateY(-50%)",
    pointerEvents: "none",
  };

  const seoMeta = await getPageMeta("/account/register");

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
      <div style={{ width: "100%", maxWidth: "490px" }}>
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
              Create Your <span style={{ color: "#b88d22" }}>PrimeRides</span> Account
            </h1>
            <p
              style={{
                fontSize: "13px",
                color: "#64748b",
                margin: 0,
                lineHeight: 1.5,
              }}
            >
              Unlock seamless luxury self-drive reservations and VIP support.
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

          <form action={customerRegisterAction}>
            <input type="hidden" name="callbackUrl" value={safeCallbackUrl} />
            <div style={{ marginBottom: "14px" }}>
              <label htmlFor="register-fullName" style={labelStyle}>
                Full Name <span style={{ color: "#c59b27" }}>*</span>
              </label>
              <div style={{ position: "relative" }}>
                <User size={16} color="#94a3b8" style={iconStyle} />
                <input
                  id="register-fullName"
                  type="text"
                  name="fullName"
                  required
                  placeholder="e.g. Vikram Malhotra"
                  style={inputStyle}
                />
              </div>
            </div>

            <div style={{ marginBottom: "14px" }}>
              <label htmlFor="register-phone" style={labelStyle}>
                Phone Number (WhatsApp Preferred) <span style={{ color: "#c59b27" }}>*</span>
              </label>
              <div style={{ position: "relative" }}>
                <Phone size={16} color="#94a3b8" style={iconStyle} />
                <input
                  id="register-phone"
                  type="tel"
                  name="phone"
                  required
                  placeholder="+91 98765 43210"
                  style={inputStyle}
                />
              </div>
            </div>

            <div style={{ marginBottom: "14px" }}>
              <label htmlFor="register-email" style={labelStyle}>
                Email Address{" "}
                <span style={{ color: "#64748b", fontSize: "11px", fontWeight: 400 }}>
                  (Optional for invoice &amp; trip receipt)
                </span>
              </label>
              <div style={{ position: "relative" }}>
                <Mail size={16} color="#94a3b8" style={iconStyle} />
                <input
                  id="register-email"
                  type="email"
                  name="email"
                  placeholder="vikram@example.com"
                  style={inputStyle}
                />
              </div>
            </div>

            <div style={{ marginBottom: "16px" }}>
              <label htmlFor="register-password" style={labelStyle}>
                Create Password <span style={{ color: "#c59b27" }}>*</span>
              </label>
              <div style={{ position: "relative" }}>
                <Lock size={16} color="#94a3b8" style={iconStyle} />
                <input
                  id="register-password"
                  type="password"
                  name="password"
                  required
                  minLength={8}
                  placeholder="Minimum 8 characters"
                  style={inputStyle}
                />
              </div>
            </div>

            <div style={{ marginBottom: "22px" }}>
              <label style={labelStyle}>Preferred Alerts &amp; OTP Channel</label>
              <NotificationChannelPicker defaultValue="both" />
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
              <span>Complete Registration</span>
              <ArrowRight size={16} />
            </button>
          </form>

          <div
            style={{
              marginTop: "24px",
              paddingTop: "18px",
              borderTop: "1px solid #f1ede4",
              textAlign: "center",
            }}
          >
            <p style={{ fontSize: "13px", color: "#64748b", margin: "0 0 8px 0" }}>
              Already have an account?{" "}
              <Link
                href={
                  safeCallbackUrl && safeCallbackUrl !== "/account"
                    ? `/account/login?callbackUrl=${encodeURIComponent(safeCallbackUrl)}`
                    : "/account/login"
                }
                style={{ fontWeight: 700, color: "#8d6910", textDecoration: "none" }}
              >
                Sign In
              </Link>
            </p>
            <p style={{ fontSize: "13px", color: "#64748b", margin: 0 }}>
              Want to explore first?{" "}
              <Link href="/cars" style={{ fontWeight: 600, color: "#8d6910", textDecoration: "none" }}>
                Browse Fleet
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
          <span>Encrypted with Argon2id &amp; Hardware Security Policies</span>
        </div>
      </div>
    </div>
    <BottomSeoSection html={seoMeta?.bottom_seo_html} />
    </>
  );
}
