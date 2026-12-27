"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { SITE_CONFIG } from "@/data/siteConfig";

export default function Footer() {
  const [settings, setSettings] = useState<{
    phone: string;
    phoneRaw: string;
    whatsapp: string;
    whatsappRaw: string;
    email: string;
    addresses?: { delhi?: string; gurgaon?: string; lucknow?: string; noida?: string };
    socialLinks?: {
      facebook?: string;
      instagram?: string;
      youtube?: string;
      linkedin?: string;
      twitter?: string;
    };
  }>({
    phone: SITE_CONFIG.phone,
    phoneRaw: SITE_CONFIG.phoneRaw,
    whatsapp: SITE_CONFIG.whatsapp,
    whatsappRaw: SITE_CONFIG.whatsappRaw,
    email: SITE_CONFIG.email,
    addresses: SITE_CONFIG.addresses,
  });

  const [footer, setFooter] = useState<{
    aboutText?: string;
    copyrightText?: string;
    quickLinks?: { label: string; href: string }[];
    cityHubs?: { name: string; tag?: string }[];
    brandDisplayName?: string;
    supportHeading?: string;
    supportPhone?: string;
    supportEmail?: string;
    categoriesHeading?: string;
    linksHeading?: string;
    policiesHeading?: string;
    contactHeading?: string;
    locationSummary?: string;
    designCredit?: string;
    categoryLinks?: { label: string; href: string }[];
    policyLinks?: { label: string; href: string }[];
    socialLinks?: {
      facebook?: string;
      instagram?: string;
      youtube?: string;
      linkedin?: string;
      twitter?: string;
      whatsappNumber?: string;
      showWhatsapp?: boolean;
    };
  }>({
    aboutText: "Primerides is Delhi NCR's premier self-drive car rental company. We offer clean, company-owned hatchbacks, sedans, 7-seater MPVs, and 4x4 SUVs with doorstep delivery, unlimited kilometers, and 24/7 roadside assistance.",
    copyrightText: "© 2026 Primerides Self Drive Cars. All rights reserved.",
    quickLinks: [
      { label: "About Us", href: "/about" },
      { label: "Our Fleet", href: "/cars" },
      { label: "Blogs & Guides", href: "/blogs" },
      { label: "Contact Us", href: "/contact" },
      { label: "FAQs", href: "/faq" },
    ],
    cityHubs: [
      { name: "Delhi Hub: Aerocity / IGI Airport Terminal 3, New Delhi" },
      { name: "Gurugram Hub: DLF Cyber City, Sector 24, Gurugram" },
      { name: "Lucknow Hub: Chaudhary Charan Singh International Airport, Lucknow" },
    ],
  });

  const [logoUrl, setLogoUrl] = useState("/assets/img/PRLogo.png");

  useEffect(() => {
    fetch("/api/v1/cms/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.success) {
          if (json.data?.site) {
            setSettings((prev) => ({
              ...prev,
              ...json.data.site,
            }));
          }
          if (json.data?.footer) {
            setFooter((prev) => ({
              ...prev,
              ...json.data.footer,
            }));
          }
        }
      })
      .catch((err) => console.error("Error loading footer settings:", err));
    fetch("/api/v1/cms/header")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.success && json.data?.logoUrl) {
          setLogoUrl(json.data.logoUrl);
        }
      })
      .catch(() => {});
  }, []);

  const displayPhone = footer.supportPhone?.trim() || settings.phone || SITE_CONFIG.phone;
  const displayPhoneHref = displayPhone.replace(/[^0-9+]/g, "") || settings.phoneRaw || SITE_CONFIG.phoneRaw;
  const displayEmail = footer.supportEmail?.trim() || settings.email || SITE_CONFIG.email;
  const fbUrl =
    footer.socialLinks?.facebook !== undefined
      ? footer.socialLinks.facebook.trim()
      : settings.socialLinks?.facebook?.trim() || "";
  const igUrl =
    footer.socialLinks?.instagram !== undefined
      ? footer.socialLinks.instagram.trim()
      : settings.socialLinks?.instagram !== undefined
      ? settings.socialLinks.instagram.trim()
      : SITE_CONFIG.socialLinks.instagram;
  const ytUrl = footer.socialLinks?.youtube?.trim() || settings.socialLinks?.youtube?.trim() || "";
  const liUrl = footer.socialLinks?.linkedin?.trim() || settings.socialLinks?.linkedin?.trim() || "";
  const twUrl = footer.socialLinks?.twitter?.trim() || settings.socialLinks?.twitter?.trim() || "";
  const waDigits = (
    footer.socialLinks?.whatsappNumber ||
    settings.whatsappRaw ||
    displayPhone
  ).replace(/[^0-9]/g, "");

  return (
    <footer className="footer">
      <div className="footer-upper">
        <div className="container">
          <div className="footer-upper-head">
            <Link href="/" className="footer-brand d-inline-flex align-items-center">
              <img src={logoUrl} alt={`${footer.brandDisplayName || "PrimeRides"} Logo`} className="footer-logo" />
              <span>{footer.brandDisplayName ? footer.brandDisplayName : <>Prime<span>Rides</span></>}</span>
            </Link>
            <a className="footer-support" href={`tel:${displayPhoneHref}`}>
              <span className="footer-support-label">{footer.supportHeading || "24/7 CUSTOMER SUPPORT"}</span>
              <span className="footer-support-number"><i className="fa-solid fa-phone" aria-hidden="true"></i>{displayPhone}</span>
            </a>
          </div>
          <div className="footer-hubs-grid">
            {(footer.cityHubs && footer.cityHubs.length > 0 ? footer.cityHubs : [
              { name: `Delhi Hub: ${settings.addresses?.delhi || "IGI Airport Terminal 3, New Delhi"}` },
              { name: `Gurugram Hub: ${settings.addresses?.gurgaon || "DLF Cyber City, Gurugram"}` },
              { name: `Lucknow Hub: ${settings.addresses?.lucknow || "Chaudhary Charan Singh Airport, Lucknow"}` },
            ]).map((hub, idx) => (
              <div className="footer-hub" key={`${hub.name}-${idx}`}>
                <span className="footer-hub-label">{hub.tag || `BRANCH OFFICE ${idx + 1}`}</span>
                <span className="footer-hub-name"><i className="fa-solid fa-location-dot" aria-hidden="true"></i>{hub.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="footer-lower">
        <div className="container">
          <div className="row g-4 footer-lower-grid">
            <div className="col-lg-3 col-md-6">
              <div className="footer-widget">
                <h4>{footer.categoriesHeading || "FLEET CATEGORIES"}</h4>
                <ul className="footer-links list-unstyled">
                  {(footer.categoryLinks && footer.categoryLinks.length > 0 ? footer.categoryLinks : [
                    { label: "Economy Hatchbacks", href: "/cars?category=hatchback" },
                    { label: "Compact Urban SUVs", href: "/cars?category=compact-suv" },
                    { label: "Adventure 4x4 Thar", href: "/cars?category=adventure" },
                    { label: "7-Seater Innova / Fortuner", href: "/cars?category=suv" },
                    { label: "Luxury Executive Fleet", href: "/cars?category=luxury" },
                  ]).map((cat, idx) => (
                    <li key={`${cat.href}-${idx}`}><Link href={cat.href}><i className="fa-solid fa-arrow-right" aria-hidden="true"></i> {cat.label}</Link></li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="col-lg-3 col-md-6">
              <div className="footer-widget">
                <h4>{footer.linksHeading || "IMPORTANT LINKS"}</h4>
                <ul className="footer-links list-unstyled">
                  {(footer.quickLinks && footer.quickLinks.length > 0 ? footer.quickLinks : [
                    { label: "Home", href: "/" },
                    { label: "About Us", href: "/about" },
                    { label: "Our Fleet", href: "/cars" },
                    { label: "Travel Blogs", href: "/blogs" },
                    { label: "FAQs", href: "/faq" },
                    { label: "Contact Us", href: "/contact" },
                  ]).map((link, idx) => (
                    <li key={`${link.href}-${idx}`}><Link href={link.href}><i className="fa-solid fa-arrow-right" aria-hidden="true"></i> {link.label}</Link></li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="col-lg-3 col-md-6">
              <div className="footer-widget footer-policy-widget">
                <h4>{footer.policiesHeading || "POLICIES"}</h4>
                <ul className="footer-links list-unstyled">
                  {(footer.policyLinks && footer.policyLinks.length > 0 ? footer.policyLinks : [
                    { label: "Privacy Policy", href: "/privacy" },
                    { label: "Terms & Conditions", href: "/terms" },
                    { label: "Refund Policy", href: "/terms#cancellation" },
                  ]).map((p, idx) => (
                    <li key={`${p.href}-${idx}`}><Link href={p.href}><i className="fa-solid fa-arrow-right" aria-hidden="true"></i> {p.label}</Link></li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="col-lg-3 col-md-6">
              <div className="footer-widget footer-contact-widget">
                <h4>{footer.contactHeading || "CONTACT DETAILS"}</h4>
                <div className="footer-contact-line"><i className="fa-solid fa-location-dot" aria-hidden="true"></i><span>{footer.locationSummary || "Delhi NCR & Lucknow, India"}</span></div>
                <a className="footer-contact-line" href={`tel:${displayPhoneHref}`}><i className="fa-solid fa-phone" aria-hidden="true"></i><span>{displayPhone}</span></a>
                <a className="footer-contact-line" href={`mailto:${displayEmail}`}><i className="fa-solid fa-envelope" aria-hidden="true"></i><span>{displayEmail}</span></a>
                <div className="footer-socials">
                  {fbUrl && (
                    <a href={fbUrl} target="_blank" rel="noopener noreferrer" className="footer-social-link" aria-label="Facebook"><i className="fa-brands fa-facebook-f"></i></a>
                  )}
                  {igUrl && (
                    <a href={igUrl} target="_blank" rel="noopener noreferrer" className="footer-social-link" aria-label="Instagram"><i className="fa-brands fa-instagram"></i></a>
                  )}
                  {ytUrl && (
                    <a href={ytUrl} target="_blank" rel="noopener noreferrer" className="footer-social-link" aria-label="YouTube"><i className="fa-brands fa-youtube"></i></a>
                  )}
                  {liUrl && (
                    <a href={liUrl} target="_blank" rel="noopener noreferrer" className="footer-social-link" aria-label="LinkedIn"><i className="fa-brands fa-linkedin-in"></i></a>
                  )}
                  {twUrl && (
                    <a href={twUrl} target="_blank" rel="noopener noreferrer" className="footer-social-link" aria-label="X / Twitter"><i className="fa-brands fa-x-twitter"></i></a>
                  )}
                  {footer.socialLinks?.showWhatsapp !== false && (
                    <a href={`https://api.whatsapp.com/send?phone=${waDigits || SITE_CONFIG.whatsappRaw}`} target="_blank" rel="noopener noreferrer" className="footer-social-link" aria-label="WhatsApp"><i className="fa-brands fa-whatsapp"></i></a>
                  )}
                </div>
              </div>
            </div>
          </div>
          <div className="bottom-bar d-flex flex-column flex-lg-row justify-content-between align-items-center gap-3">
            <div>{footer.copyrightText || "© 2026 PrimeRides Self Drive Cars. All rights reserved."}</div>

            <div
              className="d-flex flex-wrap align-items-center justify-content-center gap-2"
              aria-label="Accepted payment methods via Razorpay"
            >
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  letterSpacing: "0.04em",
                  textTransform: "uppercase",
                  color: "#64748b",
                  marginRight: "2px",
                }}
              >
                We Accept
              </span>

              {/* UPI */}
              <span
                title="UPI (GPay, PhonePe, Paytm, BHIM)"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  height: "28px",
                  padding: "0 9px",
                  borderRadius: "6px",
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
                }}
              >
                <svg width="34" height="14" viewBox="0 0 38 14" fill="none" aria-hidden="true">
                  <path d="M2 2.5h2.2l-1.5 6c-.2.9.3 1.4 1.2 1.4.9 0 1.6-.5 1.9-1.4l1.5-6h2.2l-1.5 6c-.5 2-2 3.2-4.4 3.2-2.2 0-3.5-1.2-3-3.2l1.4-6Z" fill="#0F172A" />
                  <path d="M11.6 2.5h3.7c1.9 0 3.1 1 2.7 2.8-.4 1.8-2 2.8-4 2.8h-1.6l-.8 3.4H9.4l2.2-9Zm2.3 3.9c1 0 1.7-.4 1.9-1.1.1-.7-.4-1.1-1.3-1.1h-1.2l-.5 2.2h1.1Z" fill="#0F172A" />
                  <path d="M20.2 2.5h2.2l-2.2 9H18l2.2-9Z" fill="#0F172A" />
                  <path d="M27.2 2.3 31.8 7l-4.6 4.7 1.3-4.7-1.3-4.7Z" fill="#F97316" />
                  <path d="M31 2.3 35.6 7 31 11.7 32.3 7 31 2.3Z" fill="#16A34A" />
                </svg>
              </span>

              {/* VISA */}
              <span
                title="Visa Debit & Credit Cards"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  height: "28px",
                  padding: "0 9px",
                  borderRadius: "6px",
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
                }}
              >
                <svg width="34" height="12" viewBox="0 0 38 12" fill="none" aria-hidden="true">
                  <text
                    x="1"
                    y="10.5"
                    fill="#1A1F71"
                    fontFamily="Arial, Helvetica, sans-serif"
                    fontWeight="900"
                    fontStyle="italic"
                    fontSize="12"
                    letterSpacing="-0.5"
                  >
                    VISA
                  </text>
                </svg>
              </span>

              {/* Mastercard */}
              <span
                title="Mastercard"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  height: "28px",
                  padding: "0 8px",
                  borderRadius: "6px",
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
                }}
              >
                <svg width="22" height="14" viewBox="0 0 24 15" fill="none" aria-hidden="true">
                  <circle cx="8.5" cy="7.5" r="6" fill="#EB001B" />
                  <circle cx="15.5" cy="7.5" r="6" fill="#F79E1B" fillOpacity="0.9" />
                </svg>
                <span style={{ fontSize: "10.5px", fontWeight: 700, color: "#1e293b", letterSpacing: "-0.02em" }}>
                  Mastercard
                </span>
              </span>

              {/* RuPay */}
              <span
                title="RuPay Cards"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  height: "28px",
                  padding: "0 9px",
                  borderRadius: "6px",
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
                }}
              >
                <svg width="42" height="14" viewBox="0 0 46 14" fill="none" aria-hidden="true">
                  <text
                    x="0"
                    y="10.5"
                    fill="#1E3A8A"
                    fontFamily="Arial, Helvetica, sans-serif"
                    fontWeight="800"
                    fontStyle="italic"
                    fontSize="10.5"
                  >
                    RuPay
                  </text>
                  <path d="M36 2.5 40.5 7 36 11.5h2.3L42.8 7 38.3 2.5H36Z" fill="#F97316" />
                  <path d="M39.5 2.5 44 7l-4.5 4.5h2.2L46 7l-4.3-4.5h-2.2Z" fill="#16A34A" />
                </svg>
              </span>

              {/* NetBanking */}
              <span
                title="NetBanking & Digital Wallets"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  height: "28px",
                  padding: "0 9px",
                  borderRadius: "6px",
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
                  fontSize: "10.5px",
                  fontWeight: 700,
                  color: "#334155",
                }}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#c59b27" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 21h18" />
                  <path d="M3 10h18" />
                  <path d="M5 6l7-3 7 3" />
                  <path d="M4 10v11" />
                  <path d="M20 10v11" />
                  <path d="M8 14v3" />
                  <path d="M12 14v3" />
                  <path d="M16 14v3" />
                </svg>
                NetBanking
              </span>

              {/* Razorpay Secured */}
              <span
                title="256-bit SSL Secured by Razorpay"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  height: "28px",
                  padding: "0 10px",
                  borderRadius: "6px",
                  background: "#0b192c",
                  border: "1px solid #1e293b",
                  color: "#f8fafc",
                  fontSize: "10.5px",
                  fontWeight: 700,
                  letterSpacing: "0.01em",
                  boxShadow: "0 1px 3px rgba(11, 25, 44, 0.14)",
                }}
              >
                <svg width="11" height="12" viewBox="0 0 24 24" fill="none" stroke="#e2b444" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
                Razorpay Secured
              </span>
            </div>

            <div className="footer-legal-links mt-1 mt-lg-0 d-flex gap-4">
              <span className="footer-design-credit">{footer.designCredit || "Designed by Book MY Digital"}</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
