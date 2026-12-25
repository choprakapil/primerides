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

  const displayPhone = footer.supportPhone?.trim() || settings.phone || "+91 90453 01702";
  const displayPhoneHref = displayPhone.replace(/[^0-9+]/g, "") || settings.phoneRaw || "+919045301702";
  const displayEmail = footer.supportEmail?.trim() || settings.email || "info@primerides.in";
  const fbUrl =
    footer.socialLinks?.facebook !== undefined
      ? footer.socialLinks.facebook.trim()
      : "https://facebook.com/primerides";
  const igUrl =
    footer.socialLinks?.instagram !== undefined
      ? footer.socialLinks.instagram.trim()
      : "https://instagram.com/primerides.in";
  const ytUrl = footer.socialLinks?.youtube?.trim() || "";
  const liUrl = footer.socialLinks?.linkedin?.trim() || "";
  const twUrl = footer.socialLinks?.twitter?.trim() || "";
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
                    <a href={`https://api.whatsapp.com/send?phone=${waDigits || "919045301702"}`} target="_blank" rel="noopener noreferrer" className="footer-social-link" aria-label="WhatsApp"><i className="fa-brands fa-whatsapp"></i></a>
                  )}
                </div>
              </div>
            </div>
          </div>
          <div className="bottom-bar d-flex flex-column flex-md-row justify-content-between align-items-center">
            <div>{footer.copyrightText || "© 2026 PrimeRides Self Drive Cars. All rights reserved."}</div>
            <div className="footer-legal-links mt-2 mt-md-0 d-flex gap-4">
              <span className="footer-design-credit">{footer.designCredit || "Designed by Book MY Digital"}</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
