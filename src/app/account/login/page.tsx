import React from "react";
import Link from "next/link";
import { customerLoginAction } from "@/server/actions/customer-auth";
import CustomerOtpAuthBox from "@/components/account/CustomerOtpAuthBox";

export default async function CustomerLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; callbackUrl?: string }>;
}) {
  const params = await searchParams;

  return (
    <div className="auth-wrapper customer-auth-page min-vh-100 px-3 d-flex align-items-center justify-content-center bg-light w-100">
      <div className="card card-body p-4 p-sm-5 rounded-4 border shadow-sm w-100" style={{ maxWidth: "440px" }}>
        <div className="mb-4 text-center">
          <div
            className="rounded-4 mx-auto mb-3 d-flex align-items-center justify-content-center shadow-sm overflow-hidden"
            style={{
              width: "56px",
              height: "56px",
              background: "#090e1a",
              border: "1.5px solid rgba(197, 155, 39, 0.55)",
              padding: "6px",
            }}
          >
            <img
              src="/assets/img/PRLogo.png"
              alt="PrimeRides"
              className="w-100 h-100 object-contain"
            />
          </div>
          <h4 className="fw-bold text-dark mb-1">Customer Portal</h4>
          <p className="text-muted mb-0" style={{ fontSize: "13px" }}>
            Sign in to manage your luxury self-drive reservations and KYC.
          </p>
        </div>

        {params.error && (
          <div className="alert alert-danger py-2 px-3 mb-3 d-flex align-items-center gap-2" style={{ fontSize: "13px" }}>
            <i className="fi fi-rr-exclamation"></i>
            <span>{params.error}</span>
          </div>
        )}

        <form action={customerLoginAction}>
          <input type="hidden" name="callbackUrl" value={params.callbackUrl || "/account"} />

          <div className="mb-3">
            <label className="form-label fw-semibold text-dark text-sm">Mobile Number or Email Address</label>
            <div className="position-relative">
              <i className="fi fi-rr-user position-absolute top-50 start-0 translate-middle-y ms-3 text-muted"></i>
              <input
                type="text"
                name="identifier"
                id="customer-login-identifier"
                required
                autoComplete="username"
                className="form-control ps-5"
                placeholder="+91 98765 43210 or your email"
              />
            </div>
          </div>

          <div className="mb-3">
            <label className="form-label fw-semibold text-dark text-sm">Password</label>
            <div className="position-relative">
              <i className="fi fi-rr-lock position-absolute top-50 start-0 translate-middle-y ms-3 text-muted"></i>
              <input
                type="password"
                name="password"
                id="customer-login-password"
                required
                autoComplete="current-password"
                className="form-control ps-5"
                placeholder="Enter your password"
              />
            </div>
          </div>

          <div className="mb-4 d-flex align-items-center justify-content-between">
            <div className="form-check mb-0">
              <input type="checkbox" className="form-check-input" id="rememberMe" defaultChecked />
              <label className="form-check-label text-muted text-sm" htmlFor="rememberMe">
                Remember me
              </label>
            </div>
            <Link
              href={params.callbackUrl ? `/account/forgot-password?callbackUrl=${encodeURIComponent(params.callbackUrl)}` : "/account/forgot-password"}
              className="text-primary text-sm text-decoration-none fw-medium"
            >
              Forgot password?
            </Link>
          </div>

          <button type="submit" className="btn btn-primary w-100 py-2.5 fw-semibold shadow-sm">
            Sign In to Portal
          </button>
        </form>

        <div className="my-3">
          <CustomerOtpAuthBox purpose="login" callbackUrl={params.callbackUrl || "/account"} variant="light" />
        </div>

        <div className="text-center mt-4 pt-3 border-top">
          <p className="text-muted mb-2" style={{ fontSize: "13px" }}>
            Don&apos;t have an account?{" "}
            <Link
              href={params.callbackUrl ? `/account/register?callbackUrl=${encodeURIComponent(params.callbackUrl)}` : "/account/register"}
              className="text-primary fw-bold text-decoration-none"
            >
              Create Account
            </Link>
          </p>
          <p className="text-muted mb-0" style={{ fontSize: "13px" }}>
            Need a luxury car?{" "}
            <Link href="/cars" className="text-primary fw-semibold text-decoration-none">
              Browse Fleet
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
