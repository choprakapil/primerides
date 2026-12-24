import React from "react";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import CustomHeadTags from "@/components/CustomHeadTags";
import BottomSeoSection from "@/components/BottomSeoSection";
import { buildPageMetadata, getPageMeta } from "@/server/seo";
import { getPoliciesConfigAsync, DEFAULT_POLICIES_CONFIG } from "@/server/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return buildPageMetadata("/privacy", {
    title: "Privacy Policy — PrimeRides Data Protection",
    description:
      "PrimeRides privacy policy: how we collect, use, store, and protect your personal data including name, phone, ID documents, and payment information.",
  });
}

const PRIVACY_SECTIONS = [
  {
    id: "data-collected",
    title: "1. Data We Collect",
    content: [
      "Account information: full name, email address, mobile number, and password (stored as a secure salted hash — never in plain text).",
      "Identity documents: driving licence (front and back), Aadhaar card, or passport — collected solely for KYC verification prior to vehicle dispatch.",
      "Booking data: rental dates, vehicle category, pickup/drop locations, KM packages selected, and transaction payment IDs.",
      "Payment safety: We partner with RBI-licensed payment gateways (e.g. Razorpay). PrimeRides never stores credit/debit card numbers or CVV codes.",
      "Device & telemetry data: IP address, device model, and crash logs — strictly utilized for fraud prevention and service stability.",
    ],
  },
  {
    id: "use-of-data",
    title: "2. How We Use Your Data",
    content: [
      "To process, execute, and verify your self-drive vehicle reservation.",
      "To perform identity validation and ensure driver eligibility prior to vehicle handover.",
      "To dispatch real-time booking vouchers, vehicle status updates, and emergency roadside alerts via SMS and WhatsApp.",
      "To prevent unauthorized vehicle use, investigate damage disputes, and enforce traffic compliance.",
      "We strictly adhere to a zero-spam policy: We NEVER sell or broker personal contact information to third-party advertisers.",
    ],
  },
  {
    id: "data-sharing",
    title: "3. Authorized Data Sharing",
    content: [
      "Payment Gateways: Customer identification and booking sums are shared securely with encrypted payment gateways.",
      "SMS & Communication Gateways: Mobile numbers are transmitted to licensed telecom aggregators solely for transactional alert delivery.",
      "Law Enforcement: Records may be disclosed when required by court orders, statutory regulations, or to report vehicle theft.",
      "No Commercial Third Parties: We do not license or disclose customer profiles to marketing agencies.",
    ],
  },
  {
    id: "data-retention",
    title: "4. Data Retention & Safeguards",
    content: [
      "Customer account profiles remain active until deletion is requested by the registered account owner.",
      "KYC documentation is retained in compliance with Indian regulatory and transport authority guidelines.",
      "Financial and booking transaction records are maintained for statutory audit and tax filing compliance.",
      "You may request deletion of discretionary personal data by writing to privacy@primerides.in.",
    ],
  },
  {
    id: "data-security",
    title: "5. Security Infrastructure",
    content: [
      "All web and mobile sessions are encrypted end-to-end via TLS 1.3 cryptographic protocols.",
      "Customer credentials and tokens are secured using industry-standard hashing algorithms.",
      "Access to administrative portals requires verified multi-factor staff authentication and audit logging.",
      "Curbside vehicle condition inspection media is archived in access-controlled cloud repositories.",
    ],
  },
  {
    id: "your-rights",
    title: "6. Your Privacy Rights",
    content: [
      "Access & Correction: You may review and update your profile details anytime via your PrimeRides customer dashboard.",
      "Data Portability: You may request an export of your historical reservation records.",
      "Consent Withdrawal: You may opt out of promotional communications with a single tap or email request.",
      "Our compliance grievance desk responds to all formal privacy inquiries within 48 business hours.",
    ],
  },
];

export default async function PrivacyPage() {
  const [policies, seoMeta] = await Promise.all([
    getPoliciesConfigAsync(),
    getPageMeta("/privacy"),
  ]);
  const sections =
    Array.isArray(policies.privacySections) && policies.privacySections.length > 0
      ? policies.privacySections
      : DEFAULT_POLICIES_CONFIG.privacySections || PRIVACY_SECTIONS;

  return (
    <>
      <CustomHeadTags html={seoMeta?.custom_head_html} />
      <PageHeader
        title={seoMeta?.page_title?.trim() || policies.privacyPageTitle || "Privacy Policy"}
        breadcrumb={seoMeta?.breadcrumb_label?.trim() || policies.privacyBreadcrumb || "Privacy Policy"}
        containerClassName="pt-20 md:pt-28 pb-2"
      />

      <section className="py-4 py-md-5 bg-light">
        <div className="container">
          <div className="row g-3 g-md-4">
            {/* Table of Contents Sticky Sidebar */}
            <div className="col-lg-4">
              <div
                className="bg-white p-3 p-sm-4 rounded-4 shadow-sm position-sticky overflow-hidden"
                style={{ top: "100px", border: "1px solid var(--border-color, #e2e8f0)" }}
              >
                <div className="d-flex align-items-center gap-2 mb-3 pb-2 border-bottom">
                  <i className="fa-solid fa-shield-halved" style={{ color: "var(--primary-color, #c59b27)" }}></i>
                  <h6 className="fw-bold mb-0" style={{ color: "#090e1a" }}>
                    {policies.privacySidebarHeading || "Privacy Sections"}
                  </h6>
                </div>
                <nav className="d-flex flex-column gap-2">
                  {sections.map((s) => (
                    <a
                      key={s.id}
                      href={`#${s.id}`}
                      className="text-decoration-none fs-14 py-1 d-flex align-items-center justify-content-between gap-2 hover-gold"
                      style={{ color: "#475569" }}
                    >
                      <span className="min-w-0 text-truncate">{s.title}</span>
                      <i className="fa-solid fa-chevron-right fs-12 flex-shrink-0" style={{ color: "#94a3b8" }}></i>
                    </a>
                  ))}
                </nav>

                <div className="mt-4 pt-3 border-top">
                  <div className="d-flex align-items-center gap-2 fs-13 mb-2" style={{ color: "#64748b" }}>
                    <i className="fa-solid fa-clock" style={{ color: "#c59b27" }}></i>
                    <span>{policies.privacyUpdatedLabel || "Updated: September 2026"}</span>
                  </div>
                  <Link href={policies.privacyCtaSecondaryHref || "/terms"} className="btn btn-outline-dark btn-sm w-100 rounded-pill mt-2">
                    View Terms &amp; Conditions &rarr;
                  </Link>
                </div>
              </div>
            </div>

            {/* Main Privacy Content */}
            <div className="col-lg-8 min-w-0">
              {/* Commitment Banner */}
              <div
                className="p-3 p-sm-4 rounded-4 shadow-sm mb-3 mb-md-4 d-flex align-items-start gap-3 overflow-hidden"
                style={{ background: "#ecfdf5", border: "1px solid #a7f3d0" }}
              >
                <div
                  className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: "42px", height: "42px", background: "#d1fae5", color: "#059669", fontSize: "18px" }}
                >
                  <i className="fa-solid fa-lock"></i>
                </div>
                <div className="min-w-0">
                  <h6 className="fw-bold mb-1" style={{ color: "#065f46" }}>
                    {policies.privacyBannerTitle || "Our Privacy Commitment"}
                  </h6>
                  <p className="fs-14 mb-0" style={{ color: "#047857" }}>
                    {policies.privacyBannerBody ||
                      "PrimeRides never sells your personal data. We collect only what is strictly necessary to provide safe, verified, and legal vehicle mobility services across Delhi NCR and Lucknow."}
                  </p>
                </div>
              </div>

              <div className="d-flex flex-column gap-3 gap-md-4">
                {sections.map((section) => (
                  <div
                    key={section.id}
                    id={section.id}
                    className="bg-white p-3 p-sm-4 rounded-4 shadow-sm overflow-hidden"
                    style={{ border: "1px solid var(--border-color, #e2e8f0)" }}
                  >
                    <h5
                      className="fw-bold pb-2 mb-3 border-bottom d-flex align-items-center gap-2"
                      style={{ color: "#090e1a", fontSize: "1.05rem" }}
                    >
                      <span
                        className="rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0"
                        style={{
                          width: "8px",
                          height: "8px",
                          background: "var(--primary-color, #c59b27)",
                        }}
                      />
                      <span>{section.title}</span>
                    </h5>
                    <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
                      {section.content.map((item, idx) => (
                        <li
                          key={idx}
                          className="d-flex align-items-start gap-2 fs-14"
                          style={{ color: "#475569", overflowWrap: "anywhere" }}
                        >
                          <i
                            className="fa-solid fa-check mt-1 flex-shrink-0"
                            style={{ color: "var(--primary-color, #c59b27)", fontSize: "12px" }}
                          ></i>
                          <span className="min-w-0">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}

                {/* Assistance Bar */}
                <div
                  className="p-3.5 p-sm-4 rounded-4 shadow-sm text-center overflow-hidden"
                  style={{
                    background: "linear-gradient(135deg, #090e1a 0%, #151e32 100%)",
                    border: "1px solid rgba(197, 155, 39, 0.35)",
                    color: "#ffffff",
                  }}
                >
                  <h5 className="fw-bold mb-2" style={{ color: "#ffffff", fontSize: "1.15rem" }}>
                    {policies.privacyCtaHeading || "Questions Regarding Your Personal Data?"}
                  </h5>
                  <p className="mb-3 mx-auto" style={{ color: "#cbd5e1", fontSize: "13.5px", maxWidth: "460px", lineHeight: 1.55 }}>
                    {policies.privacyCtaSubtitle || "Our Data Protection Officer and compliance desk are available at privacy@primerides.in."}
                  </p>
                  <div className="d-flex justify-content-center align-items-center gap-2.5 flex-wrap">
                    <Link href={policies.privacyCtaPrimaryHref || "/contact"} className="modern-card-btn text-decoration-none">
                      {policies.privacyCtaPrimaryText || "Contact Privacy Desk"} &rarr;
                    </Link>
                    <Link
                      href={policies.privacyCtaSecondaryHref || "/terms"}
                      className="btn btn-outline-light rounded-pill px-4 py-2 fw-semibold"
                      style={{ fontSize: "12.5px" }}
                    >
                      {policies.privacyCtaSecondaryText || "Review Rental Terms"}
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      <BottomSeoSection html={seoMeta?.bottom_seo_html} />
    </>
  );
}
