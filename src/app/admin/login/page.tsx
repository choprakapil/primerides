import React from "react";
import { adminLoginAction } from "@/server/actions/admin-auth";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;

  return (
    <div className="auth-wrapper min-vh-100 px-3 d-flex align-items-center justify-content-center bg-light w-100">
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
          <h4 className="fw-bold text-dark mb-1">Operations Login</h4>
          <p className="text-muted mb-0" style={{ fontSize: "13px" }}>
            Sign in to access the fleet, reservations, and KYC console.
          </p>
        </div>

        {params.error && (
          <div className="alert alert-danger py-2 px-3 mb-3 d-flex align-items-center gap-2" style={{ fontSize: "13px" }}>
            <i className="fi fi-rr-exclamation"></i>
            <span>{params.error}</span>
          </div>
        )}

        <form action={adminLoginAction}>
          <div className="mb-3">
            <label className="form-label fw-semibold text-dark text-sm">Username or Email</label>
            <div className="position-relative">
              <i className="fi fi-rr-user position-absolute top-50 start-0 translate-middle-y ms-3 text-muted"></i>
              <input
                type="text"
                name="username"
                required
                className="form-control ps-5"
                placeholder="e.g. admin or staff email"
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
                required
                className="form-control ps-5"
                placeholder="••••••••"
              />
            </div>
          </div>

          <div className="mb-4 d-flex align-items-center justify-content-between">
            <div className="form-check mb-0">
              <input type="checkbox" className="form-check-input" id="rememberMe" defaultChecked />
              <label className="form-check-label text-muted text-sm" htmlFor="rememberMe">
                Remember session
              </label>
            </div>
            <span className="badge bg-warning-subtle text-warning border border-warning-subtle font-monospace" style={{ fontSize: "10px" }}>
              Argon2id Guard
            </span>
          </div>

          <button
            type="submit"
            className="btn btn-primary w-100 py-2.5 fw-bold shadow-sm"
          >
            Sign In to Console
          </button>
        </form>

        <div className="text-center mt-4 pt-3 border-top">
          <small className="text-muted" style={{ fontSize: "11.5px" }}>
            Delhi NCR &amp; Lucknow Operations Hub • Authorized Staff Only
          </small>
        </div>
      </div>
    </div>
  );
}
