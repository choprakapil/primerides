"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  updateCustomerProfileAction,
  updateCustomerPasswordAction,
} from "@/server/actions/customer-auth";

interface CustomerData {
  id: number;
  fullName: string;
  phone: string;
  email?: string | null;
  avatarUrl?: string | null;
  createdAt?: string | Date;
}

interface ProfileSecurityClientProps {
  customer: CustomerData;
  hasPassword?: boolean;
}

export default function ProfileSecurityClient({ customer, hasPassword: initialHasPassword = true }: ProfileSecurityClientProps) {
  const [hasPassword, setHasPassword] = useState(initialHasPassword);
  const router = useRouter();
  const [fullName, setFullName] = useState(customer.fullName || "");
  const [email, setEmail] = useState(customer.email || "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(customer.avatarUrl || null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [notificationChannel, setNotificationChannel] = useState<"whatsapp" | "sms" | "both">("both");
  const [allowChannelChoice, setAllowChannelChoice] = useState(true);
  const [isSavingPref, setIsSavingPref] = useState(false);
  const [prefMsg, setPrefMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/v1/customer/preferences")
      .then((res) => res.json())
      .then((json) => {
        if (json.success && json.data) {
          if (json.data.notificationChannel) {
            setNotificationChannel(json.data.notificationChannel);
          }
          if (typeof json.data.allowCustomerChannelChoice === "boolean") {
            setAllowChannelChoice(json.data.allowCustomerChannelChoice);
          }
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveChannelPreference = async (nextChannel: "whatsapp" | "sms" | "both") => {
    setNotificationChannel(nextChannel);
    setPrefMsg(null);
    setIsSavingPref(true);
    try {
      const res = await fetch("/api/v1/customer/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationChannel: nextChannel }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setPrefMsg({ type: "error", text: json.error || "Could not update preference." });
      } else {
        setPrefMsg({
          type: "success",
          text: json.message || `Alerts & OTP preference saved (${nextChannel.toUpperCase()}).`,
        });
      }
    } catch {
      setPrefMsg({ type: "error", text: "Network error saving preference." });
    } finally {
      setIsSavingPref(false);
    }
  };

  const handleAvatarUpload = async (file: File) => {
    setAvatarMsg(null);
    if (file.size > 5 * 1024 * 1024) {
      setAvatarMsg({ type: "error", text: "Profile photo must be under 5 MB." });
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp", "image/jpg"].includes(file.type)) {
      setAvatarMsg({ type: "error", text: "Please select a JPG, PNG, or WebP image." });
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/v1/customer/avatar", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setAvatarMsg({ type: "error", text: json.error || "Failed to upload photo." });
      } else {
        setAvatarUrl(json.data?.avatarUrl || null);
        setAvatarMsg({ type: "success", text: "Profile photo updated!" });
        router.refresh();
      }
    } catch {
      setAvatarMsg({ type: "error", text: "Network error while uploading photo." });
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleAvatarRemove = async () => {
    setAvatarMsg(null);
    setIsUploadingAvatar(true);
    try {
      const res = await fetch("/api/v1/customer/avatar", { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setAvatarMsg({ type: "error", text: json.error || "Failed to remove photo." });
      } else {
        setAvatarUrl(null);
        setAvatarMsg({ type: "success", text: "Profile photo removed." });
        router.refresh();
      }
    } catch {
      setAvatarMsg({ type: "error", text: "Network error while removing photo." });
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setIsUpdatingProfile(true);

    try {
      const formData = new FormData();
      formData.append("fullName", fullName);
      formData.append("email", email);

      const res = await updateCustomerProfileAction(formData);
      if (res.success) {
        setProfileMsg({ type: "success", text: "Profile updated successfully!" });
        router.refresh();
      } else {
        setProfileMsg({ type: "error", text: res.error || "Failed to update profile." });
      }
    } catch {
      setProfileMsg({ type: "error", text: "Network error. Please try again." });
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);

    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: "error", text: "New passwords do not match." });
      return;
    }

    if (newPassword.length < 8) {
      setPasswordMsg({ type: "error", text: "Password must be at least 8 characters long." });
      return;
    }

    setIsUpdatingPassword(true);

    try {
      const formData = new FormData();
      formData.append("currentPassword", currentPassword);
      formData.append("newPassword", newPassword);
      formData.append("confirmPassword", confirmPassword);

      const res = await updateCustomerPasswordAction(formData);
      if (res.success) {
        setPasswordMsg({ type: "success", text: hasPassword ? "Password updated successfully!" : "Password created successfully!" });
        setHasPassword(true);
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        setPasswordMsg({ type: "error", text: res.error || "Failed to change password." });
      }
    } catch {
      setPasswordMsg({ type: "error", text: "Network error. Please try again." });
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  return (
    <div className="row g-4">
      {/* Left Column: Member Overview & Profile Picture */}
      <div className="col-12 col-lg-4">
        <div className="card border h-100 shadow-2xs rounded-4 overflow-hidden">
          <div className="card-body p-4 text-center d-flex flex-column align-items-center">
            <div
              className="pr-portal-avatar-circle mb-3 shadow-sm"
              style={{ width: "84px", height: "84px", minWidth: "84px", minHeight: "84px", fontSize: "26px", fontWeight: 800 }}
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={fullName || customer.fullName || "Profile photo"}
                  className="w-100 h-100"
                  style={{ objectFit: "cover" }}
                />
              ) : (
                <span>{fullName ? fullName.substring(0, 2).toUpperCase() : customer.fullName ? customer.fullName.substring(0, 2).toUpperCase() : "CU"}</span>
              )}
            </div>

            <div className="d-flex flex-wrap align-items-center justify-content-center gap-2 mb-3">
              <label className="pr-portal-btn-gold mb-0">
                <i className="fa-solid fa-camera" aria-hidden="true"></i>
                <span>{isUploadingAvatar ? "Uploading..." : avatarUrl ? "Change Photo" : "Add Photo"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="d-none"
                  disabled={isUploadingAvatar}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleAvatarUpload(f);
                    e.currentTarget.value = "";
                  }}
                />
              </label>

              {avatarUrl && (
                <button
                  type="button"
                  onClick={handleAvatarRemove}
                  disabled={isUploadingAvatar}
                  className="pr-portal-btn-outline"
                >
                  Remove
                </button>
              )}
            </div>

            {avatarMsg && (
              <div className={`alert alert-${avatarMsg.type === "success" ? "success" : "danger"} py-1.5 px-3 mb-3 text-xs w-100`}>
                {avatarMsg.text}
              </div>
            )}

            <h5 className="fw-bold text-[#090e1a] mb-1">{fullName || customer.fullName || "Prime Member"}</h5>
            <p className="text-muted mb-2.5 text-xs">{customer.phone}</p>

            <span
              className="badge rounded-pill mb-4"
              style={{ background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", fontWeight: 700 }}
            >
              <i className="fi fi-rr-check"></i>
              <span>Verified Account</span>
            </span>

            <div
              className="p-3 rounded-3 border text-start w-100"
              style={{ background: "#fcfbf9", borderColor: "rgba(230, 215, 173, 0.8)" }}
            >
              <div className="mb-2.5">
                <small className="text-muted d-block" style={{ fontSize: "11px" }}>REGISTERED PHONE</small>
                <span className="text-dark fw-semibold text-xs">{customer.phone}</span>
              </div>
              <div className="mb-2.5">
                <small className="text-muted d-block" style={{ fontSize: "11px" }}>EMAIL ADDRESS</small>
                <span className="text-dark fw-semibold text-xs">{email || customer.email || "Not Provided"}</span>
              </div>
              <div>
                <small className="text-muted d-block" style={{ fontSize: "11px" }}>MEMBER SINCE</small>
                <span className="text-dark fw-semibold text-xs">
                  {customer.createdAt
                    ? new Date(customer.createdAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" })
                    : "2026"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Profile & Security Forms */}
      <div className="col-12 col-lg-8 d-flex flex-column gap-4">
        {/* Personal Details Card */}
        <div className="card border shadow-2xs rounded-4 overflow-hidden">
          <div className="card-header py-3 px-4 border-bottom" style={{ background: "#fcfbf9", borderColor: "rgba(230, 215, 173, 0.7)" }}>
            <h5 className="card-title mb-0 fw-bold text-dark">Personal Information</h5>
            <small className="text-muted">Update your display name and email address</small>
          </div>
          <div className="card-body p-4">
            {profileMsg && (
              <div className={`alert alert-${profileMsg.type === "success" ? "success" : "danger"} py-2 px-3 mb-3 text-sm`}>
                {profileMsg.text}
              </div>
            )}

            <form onSubmit={handleProfileSubmit}>
              <div className="row g-3 mb-3">
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold text-dark text-sm">Full Name</label>
                  <input
                    type="text"
                    className="form-control"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold text-dark text-sm">Email Address</label>
                  <input
                    type="email"
                    className="form-control"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                  />
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold text-dark text-sm">Registered Mobile Number</label>
                <input
                  type="text"
                  className="form-control bg-light"
                  value={customer.phone}
                  disabled
                  readOnly
                />
                <small className="text-muted mt-1 d-block" style={{ fontSize: "11.5px" }}>
                  Primary identifier for OTPs and rental agreements. Contact concierge to change.
                </small>
              </div>

              <div className="text-end pt-2">
                <button
                  type="submit"
                  disabled={isUpdatingProfile}
                  className="pr-portal-btn-gold px-4 py-2"
                >
                  {isUpdatingProfile ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Notification & OTP Channel Preference Card */}
        <div className="card border shadow-2xs rounded-4 overflow-hidden">
          <div className="card-header py-3 px-4 border-bottom" style={{ background: "#fcfbf9", borderColor: "rgba(230, 215, 173, 0.7)" }}>
            <h5 className="card-title mb-0 fw-bold text-dark">Notification &amp; OTP Delivery Preference</h5>
            <small className="text-muted">Choose where you want to receive OTPs, booking confirmations, payment alerts, and KYC updates</small>
          </div>
          <div className="card-body p-4">
            {prefMsg && (
              <div className={`alert alert-${prefMsg.type === "success" ? "success" : "danger"} py-2 px-3 mb-3 text-sm`}>
                {prefMsg.text}
              </div>
            )}

            <div className="row g-3">
              {[
                {
                  id: "whatsapp" as const,
                  title: "WhatsApp Only",
                  desc: "Instant rich confirmations, OTPs & receipts on WhatsApp",
                },
                {
                  id: "sms" as const,
                  title: "SMS Only",
                  desc: "Classic text alerts & OTPs directly to your mobile number",
                },
                {
                  id: "both" as const,
                  title: "Both WhatsApp & SMS",
                  desc: "Never miss a booking, payment or OTP update (Recommended)",
                },
              ].map((opt) => {
                const active = notificationChannel === opt.id;
                return (
                  <div className="col-12 col-md-4" key={opt.id}>
                    <button
                      type="button"
                      disabled={isSavingPref || !allowChannelChoice}
                      onClick={() => handleSaveChannelPreference(opt.id)}
                      className="w-100 h-100 text-start p-3 rounded-3 border transition-all"
                      style={{
                        background: active ? "#fef9e7" : "#ffffff",
                        borderColor: active ? "#c59b27" : "#e2e8f0",
                        boxShadow: active ? "0 0 0 1px #c59b27" : "none",
                      }}
                    >
                      <div className="d-flex align-items-center justify-content-between mb-1">
                        <span className="fw-bold text-dark" style={{ fontSize: "13px" }}>{opt.title}</span>
                        {active && (
                          <span className="badge bg-warning text-dark" style={{ fontSize: "10px" }}>Active</span>
                        )}
                      </div>
                      <span className="text-muted d-block" style={{ fontSize: "11.5px" }}>{opt.desc}</span>
                    </button>
                  </div>
                );
              })}
            </div>
            {!allowChannelChoice && (
              <small className="text-muted d-block mt-2">
                Channel selection is currently locked by PrimeRides Operations.
              </small>
            )}
          </div>
        </div>

        {/* Change / Create Password Card */}
        <div className="card border shadow-2xs rounded-4 overflow-hidden">
          <div className="card-header py-3 px-4 border-bottom" style={{ background: "#fcfbf9", borderColor: "rgba(230, 215, 173, 0.7)" }}>
            <h5 className="card-title mb-0 fw-bold text-dark">
              {hasPassword ? "Change Password" : "Set Account Password"}
            </h5>
            <small className="text-muted">Secure your account with Argon2id hardware-guarded encryption</small>
          </div>
          <div className="card-body p-4">
            {passwordMsg && (
              <div className={`alert alert-${passwordMsg.type === "success" ? "success" : "danger"} py-2 px-3 mb-3 text-sm`}>
                {passwordMsg.text}
              </div>
            )}

            <form onSubmit={handlePasswordSubmit}>
              {hasPassword && (
                <div className="mb-3">
                  <label className="form-label fw-semibold text-dark text-sm">Current Password</label>
                  <input
                    type="password"
                    className="form-control"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                  />
                </div>
              )}

              <div className="row g-3 mb-3">
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold text-dark text-sm">New Password</label>
                  <input
                    type="password"
                    className="form-control"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    required
                  />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold text-dark text-sm">Confirm New Password</label>
                  <input
                    type="password"
                    className="form-control"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    required
                  />
                </div>
              </div>

              <div className="text-end pt-2">
                <button
                  type="submit"
                  disabled={isUpdatingPassword}
                  className="pr-portal-btn-obsidian px-4 py-2"
                >
                  {isUpdatingPassword ? "Saving..." : hasPassword ? "Update Password" : "Set Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
