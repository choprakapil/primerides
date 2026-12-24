import React from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { ShieldCheck } from "lucide-react";
import CustomerLoginClient from "@/components/account/CustomerLoginClient";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import { buildPageMetadata, getPageMeta } from "@/server/seo";
import {
  maskPhoneForDisplay,
  PENDING_VERIFY_COOKIE_NAME,
  verifyPendingVerifyToken,
} from "@/server/auth/otp";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return buildPageMetadata("/account/login", {
    title: "Customer Sign In — PrimeRides Portal",
    description: "Sign in to manage your PrimeRides self-drive bookings, KYC verification, and invoices.",
  });
}

export default async function CustomerLoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    callbackUrl?: string;
    registered?: string;
    identifier?: string;
    verifyPhone?: string;
  }>;
}) {
  const params = await searchParams;
  const callbackUrl = params.callbackUrl || "/account";

  let pendingPhoneMasked: string | undefined;
  if (params.verifyPhone === "1") {
    const cookieStore = await cookies();
    const pendingToken = cookieStore.get(PENDING_VERIFY_COOKIE_NAME)?.value;
    const pending = verifyPendingVerifyToken(pendingToken);
    if (pending) {
      pendingPhoneMasked = maskPhoneForDisplay(pending.phone);
    }
  }

  const seoMeta = await getPageMeta("/account/login");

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
        {/* Luxury Card */}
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
                fontSize: "22px",
                fontWeight: 800,
                color: "#090e1a",
                margin: "0 0 6px 0",
                letterSpacing: "-0.01em",
              }}
            >
              Customer Portal
            </h1>
            <p
              style={{
                fontSize: "13px",
                color: "#64748b",
                margin: 0,
                lineHeight: 1.5,
              }}
            >
              {pendingPhoneMasked
                ? "Verify your mobile number via OTP to complete your first sign-in."
                : "Sign in to manage your luxury reservations and KYC."}
            </p>
          </div>

          <CustomerLoginClient
            error={params.error}
            callbackUrl={callbackUrl}
            registered={params.registered === "1"}
            initialIdentifier={params.identifier || ""}
            pendingPhoneMasked={pendingPhoneMasked}
          />

          {/* Card Footer */}
          <div
            style={{
              marginTop: "24px",
              paddingTop: "18px",
              borderTop: "1px solid #f1ede4",
              textAlign: "center",
            }}
          >
            <p style={{ fontSize: "13px", color: "#64748b", margin: "0 0 8px 0" }}>
              Don&apos;t have an account?{" "}
              <Link
                href={
                  params.callbackUrl
                    ? `/account/register?callbackUrl=${encodeURIComponent(params.callbackUrl)}`
                    : "/account/register"
                }
                style={{ fontWeight: 700, color: "#8d6910", textDecoration: "none" }}
              >
                Create Account
              </Link>
            </p>
            <p style={{ fontSize: "13px", color: "#64748b", margin: 0 }}>
              Need a luxury car?{" "}
              <Link
                href="/cars"
                style={{ fontWeight: 600, color: "#8d6910", textDecoration: "none" }}
              >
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
          <span>Protected by Argon2id &amp; Single-Use OTP Security</span>
        </div>
      </div>
    </div>
    <BottomSeoSection html={seoMeta?.bottom_seo_html} />
    </>
  );
}
