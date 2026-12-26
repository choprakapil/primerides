import { SITE_CONFIG, SiteConfig } from "@/data/siteConfig";

export interface ExtendedSiteSettings extends SiteConfig {
  emergencyPhone: string;
  roadsideAssistancePhone: string;
  businessHours: string;
  gstNumber: string;
  securityDepositDefault: number;
  defaultChauffeurRatePerDay?: number;
  googleMapsEmbedUrl: string;
  whatsappInquiryTemplate: string;
  // Tax & Corporate Invoicing Configuration (Issue #15)
  legalCorporateName?: string;
  sacCode?: string;
  gstRatePercentage?: number;
  cgstRatePercentage?: number;
  sgstRatePercentage?: number;
  igstRatePercentage?: number;
  taxInvoiceAddress?: string;
  taxInvoiceState?: string;
}

export interface HeaderMenuItem {
  id: string;
  label: string;
  href: string;
  isExternal?: boolean;
  isVisible: boolean;
  order: number;
}

export interface HeaderConfig {
  logoUrl: string;
  logoHeight: number;
  menuItems: HeaderMenuItem[];
  pageBanners?: Record<string, string>; // Maps route e.g. "/cars", "/blogs" to banner image url (empty string = minimal breadcrumb)
  buttons: {
    authButton: {
      enabled: boolean;
      label: string;
      icon: string;
    };
    phoneButton: {
      enabled: boolean;
      label: string;
      phoneNumber: string;
      icon: string;
    };
    whatsappButton: {
      enabled: boolean;
      label: string;
      number: string;
    };
  };
}

export interface FooterConfig {
  copyrightText: string;
  quickLinks: { label: string; href: string }[];
  cityHubs: { name: string; tag: string }[];
  supportPhone: string;
  supportEmail: string;
  brandDisplayName?: string;
  supportHeading?: string;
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
}

export type CustomerNotificationChannel = "whatsapp" | "sms" | "both";

export type AdminNotificationEventKey =
  | "newBookingPending"
  | "paymentPending"
  | "paymentDone"
  | "paymentFailed"
  | "bookingStatusChange"
  | "refundUpdate"
  | "kycSubmitted"
  | "kycDecision"
  | "newLead";

export type CustomerNotificationUseCaseKey =
  | "otp"
  | "bookingPending"
  | "paymentPending"
  | "paymentDone"
  | "paymentFailed"
  | "bookingStatusChange"
  | "refundUpdate"
  | "kycDecision"
  | "passwordReset";

export interface AdminEventChannelRule {
  whatsapp: boolean;
  sms: boolean;
  email: boolean;
}

export interface CustomerEventChannelRule {
  allowWhatsapp: boolean;
  allowSms: boolean;
  sendEmail: boolean;
}

export interface MobilePushConfig {
  enabled: boolean;
  sendOnBooking: boolean;
  sendOnPayment: boolean;
  sendOnKyc: boolean;
  sendOnStatusUpdate: boolean;
  sendOnRefund: boolean;
}

export interface MobileAppConfig {
  androidStoreUrl: string;
  iosStoreUrl: string;
  minSupportedVersion: string;
  latestVersion: string;
  forceUpdate: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export interface NotificationSettings {
  announcementBar: {
    enabled: boolean;
    text: string;
    linkText: string;
    linkUrl: string;
    badgeText: string;
  };
  templates: {
    bookingConfirmed: {
      whatsapp: string;
      sms: string;
    };
    kycApproved: {
      whatsapp: string;
      sms: string;
    };
    kycRejected: {
      whatsapp: string;
      sms: string;
    };
    tripReminder: {
      whatsapp: string;
      sms: string;
    };
  };
  adminAlerts: {
    newBookingSms: boolean;
    newBookingEmail: boolean;
    newKycAlert: boolean;
    alertEmail: string;
    alertPhone: string;
    alertWhatsappPhone?: string;
    events?: Record<AdminNotificationEventKey, AdminEventChannelRule>;
  };
  customerRouting?: {
    allowCustomerChannelChoice: boolean;
    defaultChannel: CustomerNotificationChannel;
    events: Record<CustomerNotificationUseCaseKey, CustomerEventChannelRule>;
  };
  veblikaTemplates?: {
    language: string;
    bookingConfirmedName: string;
    kycApprovedName: string;
    kycRejectedName: string;
    bookingCancelledName: string;
    passwordResetName: string;
    adminAlertName: string;
    otpName?: string;
    paymentReminderName?: string;
  };
  mobilePush?: MobilePushConfig;
  mobileApp?: MobileAppConfig;
}

export const DEFAULT_SITE_SETTINGS: ExtendedSiteSettings = {
  ...SITE_CONFIG,
  emergencyPhone: "+91 90453 01702",
  roadsideAssistancePhone: "+91 90453 01702",
  businessHours: "24 Hours / 7 Days (Doorstep & Curbside Airport Delivery)",
  gstNumber: "07AABCP1234F1Z5",
  securityDepositDefault: 3000,
  defaultChauffeurRatePerDay: 1500,
  googleMapsEmbedUrl: "https://maps.google.com/?q=Indira+Gandhi+International+Airport+Delhi",
  whatsappInquiryTemplate: "Hi PrimeRides, I am interested in reserving a self-drive luxury car in Delhi NCR / Lucknow.",
  legalCorporateName: "PrimeRides Mobility Solutions Private Limited",
  sacCode: "996601",
  gstRatePercentage: 18,
  cgstRatePercentage: 9,
  sgstRatePercentage: 9,
  igstRatePercentage: 18,
  taxInvoiceAddress: "Indira Gandhi International Airport, Terminal 3 VIP Valet, New Delhi 110037",
  taxInvoiceState: "07 - Delhi",
};

export const DEFAULT_HEADER_CONFIG: HeaderConfig = {
  logoUrl: "/assets/img/PRLogo.png",
  logoHeight: 44,
  menuItems: [
    { id: "home", label: "HOME", href: "/", isVisible: true, order: 1 },
    { id: "about", label: "ABOUT US", href: "/about", isVisible: true, order: 2 },
    { id: "fleet", label: "OUR FLEET", href: "/cars", isVisible: true, order: 3 },
    { id: "blogs", label: "BLOGS", href: "/blogs", isVisible: true, order: 4 },
    { id: "contact", label: "CONTACT", href: "/contact", isVisible: true, order: 5 },
  ],
  pageBanners: {
    "/cars": "",
    "/blogs": "",
    "/contact": "",
    "/about": "",
    "/faq": "",
    "/locations": "",
    "/privacy": "",
    "/terms": "",
  },
  buttons: {
    authButton: {
      enabled: true,
      label: "Register / Login",
      icon: "User",
    },
    phoneButton: {
      enabled: true,
      label: "+91 90453 01702",
      phoneNumber: "+919045301702",
      icon: "PhoneCall",
    },
    whatsappButton: {
      enabled: false,
      label: "WhatsApp Concierge",
      number: "+919045301702",
    },
  },
};

export const DEFAULT_FOOTER_CONFIG: FooterConfig = {
  copyrightText: "© 2026 PrimeRides Mobility Private Limited. All rights reserved.",
  quickLinks: [
    { label: "Home", href: "/" },
    { label: "About Us", href: "/about" },
    { label: "Our Fleet", href: "/cars" },
    { label: "Travel Blogs", href: "/blogs" },
    { label: "FAQs & Rental Policies", href: "/faq" },
    { label: "Contact Us", href: "/contact" },
  ],
  cityHubs: [
    { name: "Delhi - IGI Airport Terminal 3", tag: "Primary Hub" },
    { name: "Delhi - Aerocity Hospitality District", tag: "Express Desk" },
    { name: "Gurugram - DLF Cyber City", tag: "Corporate Desk" },
    { name: "Lucknow - CCS Airport & Gomti Nagar", tag: "Regional Hub" },
  ],
  supportPhone: "+91 90453 01702",
  supportEmail: "support@primerides.in",
  brandDisplayName: "PrimeRides",
  supportHeading: "24/7 CUSTOMER SUPPORT",
  categoriesHeading: "FLEET CATEGORIES",
  linksHeading: "IMPORTANT LINKS",
  policiesHeading: "POLICIES",
  contactHeading: "CONTACT DETAILS",
  locationSummary: "Delhi NCR & Lucknow, India",
  designCredit: "Designed by Book MY Digital",
  categoryLinks: [
    { label: "Economy Hatchbacks", href: "/cars?category=hatchback" },
    { label: "Compact Urban SUVs", href: "/cars?category=compact-suv" },
    { label: "Adventure 4x4 Thar", href: "/cars?category=adventure" },
    { label: "7-Seater Innova / Fortuner", href: "/cars?category=suv" },
    { label: "Luxury Executive Fleet", href: "/cars?category=luxury" },
  ],
  policyLinks: [
    { label: "Privacy Policy", href: "/privacy" },
    { label: "Terms & Conditions", href: "/terms" },
    { label: "Refund Policy", href: "/terms#cancellation" },
  ],
  socialLinks: {
    facebook: "https://facebook.com/primerides",
    instagram: "https://instagram.com/primerides.in",
    youtube: "",
    linkedin: "",
    twitter: "",
    whatsappNumber: "+919045301702",
    showWhatsapp: true,
  },
};

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  announcementBar: {
    enabled: false,
    badgeText: "SPECIAL FESTIVE OFFER",
    text: "Flat 20% OFF on all Outstation & Mountain 4x4 Trips across Delhi NCR & Lucknow!",
    linkText: "Explore Fleet",
    linkUrl: "/cars",
  },
  templates: {
    bookingConfirmed: {
      whatsapp: "Dear {customer_name}, your PrimeRides self-drive reservation #{booking_id} for {car_name} is CONFIRMED! Pickup: {pickup_location} on {pickup_date}.",
      sms: "PrimeRides: Booking #{booking_id} confirmed for {car_name}. Pickup {pickup_date} at {pickup_location}. Support: 9045301702",
    },
    kycApproved: {
      whatsapp: "Hello {customer_name}, your Driving License & ID have been VERIFIED successfully. You are ready for vehicle handover!",
      sms: "PrimeRides: Your KYC documents are verified! Handover ready for booking #{booking_id}.",
    },
    kycRejected: {
      whatsapp: "Hello {customer_name}, your KYC document verification requires attention: {reason}. Please re-upload via your account portal.",
      sms: "PrimeRides: Action required on your KYC documents. Please visit your account to re-upload. Info: 9045301702",
    },
    tripReminder: {
      whatsapp: "Reminder: Your PrimeRides trip starts tomorrow at {pickup_time}. Our concierge will meet you at {pickup_location}.",
      sms: "PrimeRides: Trip reminder for tomorrow at {pickup_time} ({pickup_location}). Have a great drive!",
    },
  },
  adminAlerts: {
    newBookingSms: true,
    newBookingEmail: true,
    newKycAlert: true,
    alertEmail: "operations@primerides.in",
    alertPhone: "+917015312155",
    alertWhatsappPhone: "+917015312155",
    events: {
      newBookingPending: { whatsapp: true, sms: false, email: true },
      paymentPending: { whatsapp: true, sms: false, email: true },
      paymentDone: { whatsapp: true, sms: true, email: true },
      paymentFailed: { whatsapp: true, sms: false, email: true },
      bookingStatusChange: { whatsapp: true, sms: false, email: true },
      refundUpdate: { whatsapp: true, sms: false, email: true },
      kycSubmitted: { whatsapp: true, sms: false, email: true },
      kycDecision: { whatsapp: false, sms: false, email: true },
      newLead: { whatsapp: true, sms: false, email: true },
    },
  },
  customerRouting: {
    allowCustomerChannelChoice: true,
    defaultChannel: "both",
    events: {
      otp: { allowWhatsapp: true, allowSms: true, sendEmail: false },
      bookingPending: { allowWhatsapp: true, allowSms: true, sendEmail: true },
      paymentPending: { allowWhatsapp: true, allowSms: true, sendEmail: true },
      paymentDone: { allowWhatsapp: true, allowSms: true, sendEmail: true },
      paymentFailed: { allowWhatsapp: true, allowSms: true, sendEmail: true },
      bookingStatusChange: { allowWhatsapp: true, allowSms: true, sendEmail: true },
      refundUpdate: { allowWhatsapp: true, allowSms: true, sendEmail: true },
      kycDecision: { allowWhatsapp: true, allowSms: true, sendEmail: true },
      passwordReset: { allowWhatsapp: true, allowSms: true, sendEmail: true },
    },
  },
  veblikaTemplates: {
    language: "en",
    bookingConfirmedName: "primerides_booking_confirmed",
    kycApprovedName: "primerides_kyc_approved",
    kycRejectedName: "primerides_kyc_rejected",
    bookingCancelledName: "primerides_booking_cancelled",
    passwordResetName: "",
    adminAlertName: "primerides_admin_alert",
    otpName: "primerides_otp_verify",
    paymentReminderName: "",
  },
  mobilePush: {
    enabled: true,
    sendOnBooking: true,
    sendOnPayment: true,
    sendOnKyc: true,
    sendOnStatusUpdate: true,
    sendOnRefund: true,
  },
  mobileApp: {
    androidStoreUrl: "",
    iosStoreUrl: "",
    minSupportedVersion: "1.0.0",
    latestVersion: "1.0.0",
    forceUpdate: false,
    maintenanceMode: false,
    maintenanceMessage:
      "We are upgrading the PrimeRides mobile experience. Please try again in a few minutes.",
  },
};

export interface HomepageHubItem {
  id: string;
  city: string;
  fleetCount: string;
  desc: string;
  tag: string;
  badgeIcon?: string;
  img?: string;
  href?: string;
  whatsappEnabled?: boolean;
  whatsappLabel?: string;
  whatsappNumber?: string;
  whatsappMessage?: string;
}

export interface WeddingChauffeurConfig {
  enabled: boolean;
  eyebrowIcon?: string;
  eyebrow: string;
  title: string;
  titleHighlight: string;
  subtitle: string;
  bgImage: string;
  imageBadge?: string;
  highlights: { icon: string; title: string; desc: string }[];
  primaryCtaText: string;
  primaryCtaHref: string;
  secondaryCtaText: string;
  whatsappNumber: string;
  whatsappMessage: string;
}

export interface HeroStopOption {
  value: string;
  label: string;
}

export interface HeroCityStopGroup {
  cityLabel?: string;
  pickup: HeroStopOption[];
  drop: HeroStopOption[];
}

export interface HeroMonthlyDurationOption {
  months: number;
  label: string;
}

export interface OfferCardOverride {
  code: string;
  tag?: string;
  title?: string;
  subtext?: string;
  imageUrl?: string;
}

export interface HomepageConfig {
  heroData: {
    badgeText: string;
    titleLine1: string;
    titleLine2: string;
    subtext: string;
    bgImage: string;
    mediaMode?: "video" | "image";
    videoUrl?: string;
    posterImage?: string;
    enableMonthlyMode?: boolean;
    dailyLabel?: string;
    dailyIcon?: string;
    monthlyLabel?: string;
    monthlyIcon?: string;
    cityLabel?: string;
    pickupLabel?: string;
    dropoffLabel?: string;
    startDateLabel?: string;
    monthlyStartDateLabel?: string;
    returnDateLabel?: string;
    planDurationLabel?: string;
    monthlyPlanValueText?: string;
    searchCtaText?: string;
    usp1: string;
    usp1Icon?: string;
    usp2: string;
    usp2Icon?: string;
    usp3: string;
    usp3Icon?: string;
    cityIcon?: string;
    pickupIcon?: string;
    dropoffIcon?: string;
    startDateIcon?: string;
    returnDateIcon?: string;
    monthlyPlanIcon?: string;
    cityStops?: Record<string, HeroCityStopGroup>;
    monthlyDurations?: HeroMonthlyDurationOption[];
  };
  hubs: HomepageHubItem[];
  trustHighlights: {
    title: string;
    desc: string;
    icon?: string;
    iconName?: string;
    animation?: string;
  }[];
  offers: any[];
  reviews: any[];
  seoGuide?: {
    richHtml?: string;
    heading: string;
    subtitle: string;
    introHeading: string;
    introBody: string;
    airportHeading: string;
    airportBody: string;
    benefitsHeading: string;
    benefits: {
      title: string;
      desc: string;
    }[];
    routesHeading: string;
    routesSubtext: string;
    roadTripRoutes: {
      id: string;
      title: string;
      route: string;
      recommendedCars: string;
    }[];
    popularSearches: Array<{ label: string; url: string } | string>;
  };
  sections?: {
    locationsSection?: {
      eyebrowIcon?: string;
      eyebrow: string;
      title: string;
      titleHighlight: string;
      subtitle: string;
      ctaText: string;
    };
    fleetSection?: {
      eyebrowIcon?: string;
      eyebrow: string;
      title: string;
      titleHighlight: string;
      subtitle: string;
      cardButtonText: string;
    };
    offersSection?: {
      eyebrowIcon?: string;
      eyebrow: string;
      title: string;
      titleHighlight: string;
      subtitle: string;
      codeLabel: string;
      percentageTag?: string;
      fixedTag?: string;
      defaultSubtext?: string;
      cardImages?: string[];
      cardOverrides?: OfferCardOverride[];
    };
    weddingSection?: WeddingChauffeurConfig;
    aboutSection?: {
      eyebrowIcon?: string;
      eyebrow: string;
      title: string;
      titleHighlight: string;
      subtitle: string;
      ratingValue: string;
      ratingCaption: string;
      ratingImage?: string;
      benefits: { icon: string; title: string; desc: string }[];
      facts: { value: number; decimals: number; suffix: string; label: string }[];
      processEyebrowIcon?: string;
      processEyebrow: string;
      processTitle: string;
      processTitleHighlight: string;
      processSteps: { number: string; icon: string; title: string; description: string }[];
    };
    testimonialsSection?: {
      badgeText: string;
      title: string;
      titleHighlight: string;
      subtitle: string;
    };
    blogSection?: {
      eyebrowIcon?: string;
      eyebrow: string;
      title: string;
      titleHighlight: string;
      subtitle: string;
      cardButtonText: string;
      viewAllButtonText?: string;
      viewAllButtonHref?: string;
    };
    faqSection?: {
      eyebrowIcon?: string;
      eyebrow: string;
      title: string;
      titleHighlight: string;
      subtitle: string;
      ctaText: string;
      ctaHref: string;
    };
    seoSection?: {
      expandButtonText: string;
      collapseButtonText: string;
      keywordsLabel: string;
    };
  };
  pages?: {
    locationsPage?: {
      stripText: string;
      primaryButtonText: string;
      primaryButtonHref: string;
      secondaryButtonText: string;
    };
  };
}

export interface AboutConfig {
  eyebrowIcon?: string;
  eyebrow: string;
  pageTitle: string;
  subtitle: string;
  storyImage?: string;
  storyHighlights?: string[];
  mission: string;
  vision: string;
  statHappy: string;
  statFleet: string;
  statRating: string;
  statReviews: string;
  values: {
    title: string;
    description: string;
    icon: string;
  }[];
  videoBanner?: {
    eyebrow: string;
    title: string;
    subtitle: string;
    buttonText: string;
    buttonHref: string;
    youtubeUrl: string;
    bgImage: string;
  };
}

export interface PolicyClause {
  id: string;
  title: string;
  revision: string;
  category: string;
  content: string;
  points: string[];
  lastUpdated: string;
  isActive: boolean;
}

export interface PolicyDocumentSection {
  id: string;
  title: string;
  content: string[];
}

export interface PolicyPageItem {
  id: string;
  title: string;
  slug: string;
  breadcrumb?: string;
  subtitle?: string;
  htmlContent: string;
  isActive: boolean;
  updatedAt?: string;
  sortOrder?: number;
}

export function normalizePolicySlug(rawSlug: string, fallback = "policy"): string {
  const cleaned = String(rawSlug || "")
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, "")
    .replace(/^policy\//, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || fallback;
}

export function getPolicyPageHref(slug: string): string {
  const clean = normalizePolicySlug(slug, "terms");
  if (clean === "terms") return "/terms";
  if (clean === "privacy") return "/privacy";
  return `/policy/${clean}`;
}

export function policySectionsToHtml(
  sections?: PolicyDocumentSection[],
  clauses?: PolicyClause[],
  introBanner?: { badge?: string; title?: string; body?: string }
): string {
  const escape = (s: string) =>
    String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const parts: string[] = [];

  if (introBanner?.body || introBanner?.title) {
    parts.push(
      `<blockquote><p><strong>${escape(introBanner.title || "")}</strong>${
        introBanner.body ? ` — ${escape(introBanner.body)}` : ""
      }</p></blockquote>`
    );
  }

  if (Array.isArray(clauses) && clauses.some((c) => c.isActive)) {
    for (const c of clauses.filter((item) => item.isActive)) {
      parts.push(`<h3>${escape(c.title)}</h3>`);
      if (c.content) parts.push(`<p>${escape(c.content)}</p>`);
      if (Array.isArray(c.points) && c.points.length > 0) {
        parts.push(`<ul>${c.points.map((pt) => `<li>${escape(pt)}</li>`).join("")}</ul>`);
      }
    }
  }

  if (Array.isArray(sections)) {
    for (const sec of sections) {
      parts.push(`<h2>${escape(sec.title)}</h2>`);
      if (Array.isArray(sec.content) && sec.content.length > 0) {
        parts.push(`<ul>${sec.content.map((pt) => `<li>${escape(pt)}</li>`).join("")}</ul>`);
      }
    }
  }

  return parts.join("\n");
}

export interface CommercialTermsConfig {
  enabled: boolean;
  checkboxLabel: string;
  linkLabel: string;
  pdfUrl: string;
  hoverTitle: string;
  points: string[];
}

export interface BookingPaymentConfig {
  minAdvancePercentage: number;
  advanceLabel: string;
  advanceSubtext: string;
  fullLabel: string;
  fullSubtext: string;
}

export interface PoliciesConfig {
  eyebrow: string;
  title: string;
  description: string;
  clauses: PolicyClause[];
  policyPages?: PolicyPageItem[];
  commercialTerms?: CommercialTermsConfig;
  bookingPayment?: BookingPaymentConfig;
  termsPageTitle?: string;
  termsBreadcrumb?: string;
  termsSidebarHeading?: string;
  termsAddendumBadge?: string;
  termsEffectiveDate?: string;
  termsCtaHeading?: string;
  termsCtaSubtitle?: string;
  termsCtaPrimaryText?: string;
  termsCtaPrimaryHref?: string;
  termsCtaSecondaryText?: string;
  termsCtaSecondaryHref?: string;
  termsSections?: PolicyDocumentSection[];
  privacyPageTitle?: string;
  privacyBreadcrumb?: string;
  privacySidebarHeading?: string;
  privacyUpdatedLabel?: string;
  privacyBannerTitle?: string;
  privacyBannerBody?: string;
  privacyCtaHeading?: string;
  privacyCtaSubtitle?: string;
  privacyCtaPrimaryText?: string;
  privacyCtaPrimaryHref?: string;
  privacyCtaSecondaryText?: string;
  privacyCtaSecondaryHref?: string;
  privacySections?: PolicyDocumentSection[];
}

export const DEFAULT_HOMEPAGE_CONFIG: HomepageConfig = {
  heroData: {
    badgeText: "DELHI NCR & LUCKNOW · PREMIUM SELF-DRIVE",
    titleLine1: "The open road",
    titleLine2: "is yours.",
    subtext: "Premium cars for city days, weekend escapes and the long way around.",
    bgImage: "/assets/img/hero-video-poster.jpg",
    mediaMode: "video",
    videoUrl: "/assets/video/vroomo-car-rental-video.mp4",
    posterImage: "/assets/img/hero-video-poster.jpg",
    enableMonthlyMode: true,
    dailyLabel: "Daily",
    dailyIcon: "Clock",
    monthlyLabel: "Monthly",
    monthlyIcon: "Calendar",
    cityLabel: "City",
    pickupLabel: "Pick-up",
    dropoffLabel: "Drop-off",
    startDateLabel: "Pick-up date & time",
    monthlyStartDateLabel: "Start date & time",
    returnDateLabel: "Return date & time",
    planDurationLabel: "Plan duration",
    monthlyPlanValueText: "Monthly rental plan",
    searchCtaText: "Explore cars",
    usp1: "Clear, simple rentals",
    usp1Icon: "ShieldCheck",
    usp2: "Airport handover",
    usp2Icon: "PlaneLanding",
    usp3: "Monthly plans",
    usp3Icon: "Infinity",
    cityIcon: "MapPin",
    pickupIcon: "MapPin",
    dropoffIcon: "Navigation",
    startDateIcon: "Calendar",
    returnDateIcon: "Calendar",
    monthlyPlanIcon: "CalendarCheck",
    cityStops: {
      "delhi-ncr": {
        cityLabel: "Delhi NCR",
        pickup: [
          { value: "Delhi - IGI Airport Terminal 3 (Arrivals Gate)", label: "IGI Airport · Terminal 3" },
          { value: "Delhi - IGI Airport Terminal 1 & 2", label: "IGI Airport · Terminal 1 & 2" },
          { value: "Delhi - Aerocity Hub", label: "Delhi Aerocity" },
          { value: "Gurugram - Cyber City & Golf Course Rd", label: "Gurugram Cyber City" },
          { value: "Noida - Sector 18 & Metro Hub", label: "Noida Sector 18" },
          { value: "Doorstep Handover (Home / Hotel)", label: "Doorstep delivery" },
        ],
        drop: [
          { value: "Delhi - IGI Airport Terminal 3", label: "IGI Airport · Terminal 3" },
          { value: "Delhi - IGI Airport T1 & 2", label: "IGI Airport · Terminal 1 & 2" },
          { value: "Delhi - Aerocity Hub", label: "Delhi Aerocity" },
          { value: "Gurugram - Cyber City", label: "Gurugram Cyber City" },
          { value: "Noida - Sector 18", label: "Noida Sector 18" },
          { value: "Outstation Trip (Himachal / Uttarakhand)", label: "Outstation / Hills" },
          { value: "Same as Pickup Location", label: "Same as pickup" },
        ],
      },
      lucknow: {
        cityLabel: "Lucknow",
        pickup: [
          { value: "Lucknow - CCS Airport", label: "CCS Airport" },
          { value: "Lucknow - Gomti Nagar Hub", label: "Gomti Nagar" },
          { value: "Lucknow - Hazratganj", label: "Hazratganj" },
          { value: "Lucknow - Doorstep Handover", label: "Doorstep delivery" },
        ],
        drop: [
          { value: "Lucknow - CCS Airport", label: "CCS Airport" },
          { value: "Lucknow - Gomti Nagar Hub", label: "Gomti Nagar" },
          { value: "Lucknow - Hazratganj", label: "Hazratganj" },
          { value: "Lucknow - Outstation Trip", label: "Outstation" },
          { value: "Same as Pickup Location", label: "Same as pickup" },
        ],
      },
    },
    monthlyDurations: [
      { months: 1, label: "1 Month" },
      { months: 2, label: "2 Months" },
      { months: 3, label: "3 Months" },
      { months: 6, label: "6 Months" },
      { months: 12, label: "12 Months" },
    ],
  },
  hubs: [
    {
      id: "delhi",
      city: "Delhi NCR",
      fleetCount: "50+ Cars Available",
      desc: "IGI Airport T1/T2/T3, Aerocity, Gurugram Cyber Hub, Noida & 24/7 doorstep delivery across Delhi NCR.",
      tag: "Airport Hub",
      badgeIcon: "PlaneLanding",
      img: "/assets/img/locations/delhi.jpg",
      href: "/cars?location=Delhi%20NCR",
      whatsappEnabled: true,
      whatsappLabel: "WhatsApp Delhi Hub",
      whatsappNumber: "+919045301702",
      whatsappMessage: "Hi PrimeRides Delhi NCR Hub, I would like to book a self-drive car.",
    },
    {
      id: "lucknow",
      city: "Lucknow",
      fleetCount: "30+ Cars Available",
      desc: "Chaudhary Charan Singh Airport, Gomti Nagar, Hazratganj, and premium outstation self-drive rentals.",
      tag: "Doorstep Drop",
      badgeIcon: "MapPin",
      img: "/assets/img/locations/lucknow.jpg",
      href: "/cars?location=Lucknow",
      whatsappEnabled: true,
      whatsappLabel: "WhatsApp Lucknow Hub",
      whatsappNumber: "+919045301702",
      whatsappMessage: "Hi PrimeRides Lucknow Hub, I would like to book a self-drive car.",
    },
  ],
  trustHighlights: [
    {
      title: "Unlimited Kilometers",
      desc: "No per-km limits or hidden penalties",
      icon: "Gauge",
    },
    {
      title: "Doorstep Delivery",
      desc: "To any home, office, or airport terminal in NCR",
      icon: "MapPin",
    },
    {
      title: "Zero Hidden Fees",
      desc: "100% transparent pricing & minimal security deposit",
      icon: "ShieldCheck",
    },
    {
      title: "24/7 Roadside Assistance",
      desc: "Round-the-clock emergency support across India",
      icon: "Headphones",
    },
  ],
  offers: [
    {
      id: "weekend",
      tag: "Weekend Special",
      title: "Weekend Getaway",
      discount: "Flat 20% OFF",
      subtext: "On all Outstation & Mountain 4x4 Trips",
      code: "WEEKEND20",
      validUntil: "2026-12-31",
    },
    {
      id: "first-ride",
      tag: "Welcome Deal",
      title: "First Booking Offer",
      discount: "Get 15% OFF",
      subtext: "Instant discount on your first PrimeRides trip",
      code: "FIRST15",
      validUntil: "2026-12-31",
    },
    {
      id: "monthly",
      tag: "Corporate & Long Term",
      title: "Monthly Commute",
      discount: "Save up to 35%",
      subtext: "Hassle-free 30-day rentals with free maintenance & doorstep swaps",
      code: "MONTHLY35",
      validUntil: "Ongoing",
    },
  ],
  reviews: [
    {
      id: "rev-1",
      name: "Rohit Malhotra",
      trip: "Trip to Spiti Valley (Gurgaon)",
      car: "Toyota Fortuner 4x4",
      rating: 5,
      text: "Rented the Fortuner 4x4 for a 9-day Spiti expedition. The vehicle was in immaculate mechanical health, pristine interior, and the unlimited km package gave us complete peace of mind.",
    },
    {
      id: "rev-2",
      name: "Dr. Ananya Sen",
      trip: "Family Vacation (Delhi)",
      car: "Toyota Innova Crysta",
      rating: 5,
      text: "Doorstep delivery at 5:30 AM at Aerocity Delhi was right on the dot. Clean cabin, FASTag loaded, smooth automatic drive for our elderly parents.",
    },
  ],
  seoGuide: {
    heading: "Self-Drive & Chauffeur Car Rental in Delhi NCR & Lucknow — PrimeRides Guide",
    subtitle: "Comprehensive Fleet Guide, Tariffs & Booking Information",
    introHeading: "Premium Self-Drive & Chauffeur Rentals in Delhi NCR, Gurugram, Noida & Lucknow",
    introBody:
      "Welcome to PrimeRides, North India's luxury mobility platform. Whether you need a Toyota Fortuner 4x4 for mountain expeditions, a Scorpio-N for family road trips, or a Thar ROXX 4x4 for adventure routes, choose Self-Drive or Chauffeur-Driven bookings with transparent KM packages.",
    airportHeading: "Airport & Doorstep Handover at Delhi IGI Airport and Lucknow CCS Airport",
    airportBody:
      "Flying into Delhi NCR or Lucknow? Complete digital KYC before pickup and schedule curbside airport delivery or hub collection with transparent pricing and pre-trip vehicle inspection.",
    benefitsHeading: "Why Book with PrimeRides?",
    benefits: [
      {
        title: "Flexible KM Packages (300 / 450 / 600 km & Monthly)",
        desc: "Choose transparent daily or monthly kilometer packages tailored to city travel or outstation expeditions.",
      },
      {
        title: "100% Refundable Security Deposit",
        desc: "Clear pre-trip refundable deposit terms released post-trip inspection and toll/challan reconciliation.",
      },
      {
        title: "Pre-Trip Inspected Fleet",
        desc: "Every vehicle undergoes safety inspection, cabin sanitization, and documentation verification prior to handover.",
      },
      {
        title: "All-India Tourist Permits & FASTag",
        desc: "Every SUV and sedan is equipped with an active national FASTag and valid commercial permits.",
      },
      {
        title: "24x7 Roadside Assistance (RSA)",
        desc: "Round-the-clock emergency concierge and breakdown coordination across our active corridors.",
      },
    ],
    routesHeading: "Popular Road Trip Routes from Delhi NCR & Lucknow",
    routesSubtext: "Explore popular highway circuits suited to our active SUV and 4x4 fleet:",
    roadTripRoutes: [
      {
        id: "mountain-expeditions",
        title: "Himalayan & Mountain Expeditions",
        route: "Delhi to Manali, Shimla, Spiti Valley, Rishikesh, Nainital, and Leh Ladakh.",
        recommendedCars: "Toyota Fortuner 4x4, Mahindra Thar ROXX 4x4",
      },
      {
        id: "expressway-circuits",
        title: "Expressway & Heritage Circuits",
        route: "Delhi to Jaipur, Agra, Udaipur, Jodhpur, and Lucknow via Agra-Lucknow Expressway.",
        recommendedCars: "Mahindra Scorpio-N, Toyota Fortuner 4x4",
      },
    ],
    popularSearches: [
      { label: "Self Drive Car Rental Delhi", url: "/cars?location=delhi-ncr" },
      { label: "Chauffeur Driven Luxury SUV Delhi", url: "/cars?location=delhi-ncr" },
      { label: "Self Drive Car Rental Lucknow", url: "/cars?location=lucknow" },
      { label: "Fortuner 4x4 Rental Delhi NCR", url: "/cars?location=delhi-ncr" },
      { label: "Mahindra Thar ROXX Rental", url: "/cars" },
      { label: "IGI Airport Car Rental", url: "/locations" },
    ],
  },
  sections: {
    locationsSection: {
      eyebrowIcon: "MapPin",
      eyebrow: "EXPLORE OUR HUBS",
      title: "Select Your",
      titleHighlight: "Rental Location",
      subtitle: "Choose your pickup hub across Delhi NCR & Lucknow for express curbside handover.",
      ctaText: "View Cars",
    },
    fleetSection: {
      eyebrowIcon: "Flame",
      eyebrow: "Top-Rated Fleet",
      title: "Most Booked",
      titleHighlight: "Cars",
      subtitle: "Our highest-rated self-drive SUVs, 4x4s, and premium vehicles across Delhi NCR with unlimited kilometers and zero hidden fees.",
      cardButtonText: "View Details & Book",
    },
    offersSection: {
      eyebrowIcon: "Sparkles",
      eyebrow: "PROMO DEALS & COUPONS",
      title: "Exclusive",
      titleHighlight: "Offers",
      subtitle: "Grab the best deals and make your journey more exciting.",
      codeLabel: "Code",
      percentageTag: "Special Percentage Savings",
      fixedTag: "Welcome Deal",
      defaultSubtext: "Valid on luxury self-drive fleet in Delhi NCR & Lucknow.",
      cardImages: [
        "/assets/img/cars/11.jpg",
        "/assets/img/cars/7.jpg",
        "/assets/img/cars/3.jpg",
      ],
      cardOverrides: [],
    },
    weddingSection: {
      enabled: true,
      eyebrowIcon: "Crown",
      eyebrow: "WEDDING & VIP CHAUFFEUR",
      title: "Wedding & Luxury Cars",
      titleHighlight: "With Chauffeur",
      subtitle:
        "Arrive in unmistakable grandeur. Book flagship SUVs, executive sedans, and decorated wedding convoys with trained, uniformed chauffeurs across Delhi NCR & Lucknow.",
      bgImage: "/assets/img/cars/11.jpg",
      imageBadge: "VIP Event Concierge • Bridal Decor Ready",
      highlights: [
        { icon: "fa-solid fa-user-tie", title: "Uniformed Chauffeurs", desc: "Courteous, route-trained event drivers" },
        { icon: "Sparkles", title: "Bridal & VIP Decor Ready", desc: "Clean floral-safe finishes & punctual arrivals" },
        { icon: "Clock", title: "Flexible Event Packages", desc: "4 hr, 8 hr, full-day & multi-car convoys" },
      ],
      primaryCtaText: "Explore Luxury Fleet",
      primaryCtaHref: "/cars?category=luxury",
      secondaryCtaText: "Book on WhatsApp",
      whatsappNumber: "+919045301702",
      whatsappMessage: "Hi PrimeRides, I want to inquire about Wedding / Luxury Cars with Chauffeur.",
    },
    aboutSection: {
      eyebrowIcon: "Sparkles",
      eyebrow: "The PrimeRides Advantage",
      title: "Why Drivers Prefer",
      titleHighlight: "PrimeRides",
      subtitle: "Straightforward rentals, dependable cars, and support for every trip.",
      ratingValue: "4.9 / 5",
      ratingCaption: "10,000+ happy explorers",
      ratingImage: "/assets/img/cars/1.jpg",
      benefits: [
        { icon: "ShieldCheck", title: "Zero Security Deposit", desc: "Fast digital KYC with instant 24-hr refund." },
        { icon: "Plane", title: "15-Min Airport Delivery", desc: "Direct handover at IGI T1, T2 & T3 arrivals." },
        { icon: "Infinity", title: "Unlimited Kilometers", desc: "Drive to Himachal & Rajasthan with no per-KM limits." },
        { icon: "Wrench", title: "100% Inspected Fleet", desc: "50-point mechanical check before every booking." },
        { icon: "MapPin", title: "Convenient Pickup", desc: "Choose a pickup point that works for your journey." },
        { icon: "Calendar", title: "Flexible Trip Dates", desc: "Plan your rental around your travel schedule." },
        { icon: "CreditCard", title: "Clear Rental Details", desc: "Review your booking and rental terms upfront." },
        { icon: "Headphones", title: "Booking Assistance", desc: "Get help with questions about your reservation." },
      ],
      facts: [
        { value: 16, decimals: 0, suffix: "K+", label: "Happy Customers" },
        { value: 100, decimals: 0, suffix: "+", label: "Count Of Cars" },
        { value: 350, decimals: 0, suffix: "K+", label: "Total Kilometers" },
        { value: 2547, decimals: 0, suffix: "+", label: "Total Bookings" },
      ],
      processEyebrowIcon: "Route",
      processEyebrow: "How We Work",
      processTitle: "Book Your Car in",
      processTitleHighlight: "4 Easy Steps",
      processSteps: [
        { number: "01", icon: "fa-solid fa-location-dot", title: "Select Your Location", description: "Choose your pickup location, destination and travel dates to explore available car rental options." },
        { number: "02", icon: "fa-solid fa-car-side", title: "Choose Your Car", description: "Browse our range of self-drive cars, including SUVs, sedans and hatchbacks, and select the right vehicle for your journey." },
        { number: "03", icon: "fa-solid fa-gear", title: "Confirm Your Booking", description: "Review your rental details, check the pricing and complete your self-drive car booking online." },
        { number: "04", icon: "fa-solid fa-car", title: "Pick Up & Start Driving", description: "Collect your booked car from the selected pickup point or opt for available doorstep delivery and enjoy your journey." },
      ],
    },
    testimonialsSection: {
      badgeText: "4.9 ★ GOOGLE REVIEWS (500+ VERIFIED)",
      title: "Trusted By",
      titleHighlight: "10,000+ Explorers",
      subtitle: "Read authentic Google reviews from road-trippers who explored India with PrimeRides.",
    },
    blogSection: {
      eyebrowIcon: "Newspaper",
      eyebrow: "Road Trip Journal",
      title: "Latest From Our",
      titleHighlight: "Travel Desk",
      subtitle: "Expert driving tips, scenic highway itineraries, mountain pass guides, and road-trip planning advice.",
      cardButtonText: "Read Article",
      viewAllButtonText: "View All Road Trip Guides",
      viewAllButtonHref: "/blogs",
    },
    faqSection: {
      eyebrowIcon: "HelpCircle",
      eyebrow: "Help & Clarity",
      title: "Frequently Asked",
      titleHighlight: "Questions",
      subtitle: "Everything you need to know about deposits, KYC documents, outstation permits, and roadside assistance.",
      ctaText: "View Full FAQ & Policies",
      ctaHref: "/faq",
    },
    seoSection: {
      expandButtonText: "Read Full SEO Guide",
      collapseButtonText: "Show Less Content",
      keywordsLabel: "Popular Searches & Keywords:",
    },
  },
  pages: {
    locationsPage: {
      stripText: "24/7 Doorstep Delivery & Curbside Airport Handover across Delhi NCR & Lucknow",
      primaryButtonText: "Browse Live Fleet",
      primaryButtonHref: "/cars",
      secondaryButtonText: "WhatsApp Concierge",
    },
  },
};

export const DEFAULT_ABOUT_CONFIG: AboutConfig = {
  eyebrowIcon: "Sparkles",
  eyebrow: "ABOUT PRIMERIDES",
  pageTitle: "Redefining Luxury & Self-Drive Mobility",
  subtitle: "Born in Delhi NCR, PrimeRides empowers discerning travelers, corporate executives, and road-trippers with immaculate, top-tier self-drive vehicles.",
  storyImage: "/assets/img/cars/11.jpg",
  storyHighlights: [
    "45-point inspected & sanitized luxury SUVs, 4x4s, and sedans",
    "Transparent daily & monthly KM packages with zero hidden fees",
    "24/7 curbside airport & doorstep delivery across Delhi NCR & Lucknow",
    "All-India commercial permits, active FASTag & roadside assistance",
  ],
  mission: "To deliver effortless self-drive mobility with absolute transparent pricing, zero hidden penalties, and instant curbside handover across Delhi NCR and Lucknow.",
  vision: "To become India's most trusted luxury self-drive platform, renowned for impeccable vehicle hygiene, transparent policies, and unforgettable journeys.",
  statHappy: "12,000+",
  statFleet: "50+",
  statRating: "4.9/5",
  statReviews: "2,800+",
  values: [
    {
      title: "Immaculate Vehicle Hygiene",
      description: "Every car undergoes a 45-point mechanical inspection and hospital-grade interior sanitization before every key handover.",
      icon: "Sparkles",
    },
    {
      title: "Absolute Pricing Transparency",
      description: "No surge pricing, no opaque tax surcharges, and instant security deposit release within 48 hours.",
      icon: "ShieldCheck",
    },
    {
      title: "Curbside Terminal Delivery",
      description: "Direct key handover at IGI Airport T1/T2/T3, CCS Airport Lucknow, or right to your residence.",
      icon: "MapPin",
    },
    {
      title: "24/7 Pan-India Roadside Shield",
      description: "Dedicated dispatchers and towing assistance active nationwide 365 days a year.",
      icon: "Clock",
    },
  ],
  videoBanner: {
    eyebrow: "Experience The Journey",
    title: "Clean Cars. Smooth Highways. Unforgettable Memories.",
    subtitle: "From scenic mountain getaways in Himachal to smooth high-speed expressways to Rajasthan, experience the real thrill of self-drive freedom.",
    buttonText: "Book Your Next Journey",
    buttonHref: "/cars",
    youtubeUrl: "https://www.youtube-nocookie.com/embed/L_LUpnjgPso?autoplay=1",
    bgImage: "/assets/img/slider/5.jpg",
  },
};

export const DEFAULT_POLICIES_CONFIG: PoliciesConfig = {
  eyebrow: "PrimeRides Compliance & Legal",
  title: "Rental Policies, Security & Terms of Service",
  description: "Mandatory customer self-drive terms, security deposit refund schedules, insurance liability, and traffic compliance obligations.",
  commercialTerms: {
    enabled: true,
    checkboxLabel: "",
    linkLabel: "Key Commercial Terms",
    pdfUrl: "",
    hoverTitle: "Key Commercial Points",
    points: [
      "Valid physical original Driving License (min 1 year old) & Govt Photo ID (Aadhaar/Passport) required at handover.",
      "Refundable security deposit is released within 48–72 hours post trip inspection & FASTag toll reconciliation.",
      "Minimum booking advance locks vehicle dates immediately; remaining balance is settled before/at handover.",
      "Like-to-like fuel policy applies. Smoking inside the vehicle incurs a ₹2,000 deep-sanitization penalty.",
      "Extra kilometers beyond your chosen package are billed transparently at the plan's listed per-KM rate.",
    ],
  },
  bookingPayment: {
    minAdvancePercentage: 20,
    advanceLabel: "Minimum Advance Payment",
    advanceSubtext: "Pay the minimum percentage now to confirm & lock your car",
    fullLabel: "Full Booking Payment (100%)",
    fullSubtext: "Settle 100% of total payable now with zero pending balance at pickup",
  },
  clauses: [
    {
      id: "rental-terms",
      title: "Rental Terms & Driving Eligibility",
      revision: "Rev 3.2",
      category: "Eligibility",
      content: "Governs self-drive age criteria (min 21 years), valid commercial or LMV driving license requirement (min 1 year driving experience), and prohibited uses.",
      points: [
        "Driver must be at least 21 years of age with a valid Indian driving license or International Driving Permit.",
        "Original physical driving license must be presented at the time of vehicle curbside delivery.",
        "Vehicles are strictly for personal transportation; sub-leasing, racing, commercial taxi usage, and towing are strictly prohibited.",
        "Zero tolerance policy for driving under the influence of alcohol, narcotics, or intoxicating substances."
      ],
      lastUpdated: "2026-03-01",
      isActive: true,
    },
    {
      id: "cancellation-refund",
      title: "Cancellation & Refund Policy",
      revision: "Rev 2.4",
      category: "Billing",
      content: "Defines customer cancellation windows, advance payment refund timelines, and early return terms.",
      points: [
        "100% full refund if cancelled more than 24 hours prior to scheduled trip start time.",
        "50% partial refund if cancelled within 12 to 24 hours before trip start time.",
        "Non-refundable if cancelled less than 12 hours before scheduled delivery or in case of a customer no-show.",
        "Refunds are credited back to the original payment source (Bank/UPI/Card) within 5-7 business days."
      ],
      lastUpdated: "2026-03-01",
      isActive: true,
    },
    {
      id: "security-deposit",
      title: "Security Deposit & Refund Timeline",
      revision: "Rev 1.9",
      category: "Deposits",
      content: "Outlines refundable security deposit requirements, FASTag toll reconciliation, and release SLA.",
      points: [
        "A refundable security deposit of ₹5,000 (standard fleet) or ₹10,000 (luxury segment) is collected prior to handover.",
        "Automated release initiated within 48 to 72 hours of successful vehicle check-in.",
        "FASTag highway toll transactions and pending challans incurred during the rental window will be deducted from the deposit.",
        "Zero hidden deductions; itemized toll statement sent via WhatsApp/Email upon trip closure."
      ],
      lastUpdated: "2026-03-01",
      isActive: true,
    },
    {
      id: "damage-insurance",
      title: "Damage Liability & PrimeShield Cover",
      revision: "Rev 2.1",
      category: "Insurance",
      content: "Defines comprehensive insurance coverage, customer damage cap, and accident notification protocols.",
      points: [
        "All vehicles are covered under comprehensive commercial self-drive insurance.",
        "Maximum customer liability in accidental damage is capped at the security deposit amount (with PrimeShield protection).",
        "Immediate reporting required within 2 hours of any collision, breakdown, or FIR incident.",
        "Negligent driving, water submersion, clutch burnout, or tire sidewall puncture due to reckless off-roading are not covered."
      ],
      lastUpdated: "2026-03-01",
      isActive: true,
    },
    {
      id: "interstate-travel",
      title: "Interstate Travel & FASTag Guidelines",
      revision: "Rev 2.0",
      category: "Travel",
      content: "Commercial permit borders, state tax permits, and geo-fenced travel limits.",
      points: [
        "Vehicles are legally permitted to travel across all Indian states and Union Territories.",
        "FASTag is pre-fitted on all vehicles; customer is responsible for maintaining toll balance or settling upon return.",
        "State border entry taxes (e.g. entering UP/Haryana/Himachal/Uttarakhand) are the customer's responsibility via online Parivahan portal.",
        "Travel to Leh/Ladakh or remote high-altitude routes requires prior concierge authorization."
      ],
      lastUpdated: "2026-03-01",
      isActive: true,
    }
  ],
  termsPageTitle: "Terms & Conditions",
  termsBreadcrumb: "Terms & Conditions",
  termsSidebarHeading: "Agreement Sections",
  termsAddendumBadge: "Active Policy Addendum",
  termsEffectiveDate: "Effective: September 2026",
  termsCtaHeading: "Have Questions About Rental Agreements?",
  termsCtaSubtitle: "Our 24/7 mobility legal & concierge desk is here to clarify any clause or condition.",
  termsCtaPrimaryText: "Contact Legal Desk",
  termsCtaPrimaryHref: "/contact",
  termsCtaSecondaryText: "Review Privacy Policy",
  termsCtaSecondaryHref: "/privacy",
  termsSections: [
    {
      id: "eligibility",
      title: "1. Eligibility & Documentation",
      content: [
        "Renters must be at least 21 years of age and hold a valid Indian driving licence (minimum 1 year old) or valid International Driving Permit (IDP).",
        "A government-issued photo ID (Aadhaar / Passport) must be presented at the time of vehicle handover for instant verification.",
        "PrimeRides reserves the right to refuse rental at its sole discretion if documentation is incomplete or if the renter is deemed unfit to drive.",
      ],
    },
    {
      id: "booking",
      title: "2. Bookings & Reservations",
      content: [
        "All bookings are confirmed only after receipt of a booking confirmation email/SMS with a unique reservation code.",
        "Prices are quoted inclusive of the selected KM package. Additional kilometres are billed at the rate specified in your rental plan.",
        "Booking modifications (date/vehicle changes) are subject to fleet availability and may result in price adjustments.",
      ],
    },
    {
      id: "cancellation",
      title: "3. Cancellation & Refund Policy",
      content: [
        "Cancellations made more than 24 hours before the pickup time are eligible for a full refund (excluding payment gateway charges).",
        "Cancellations made 12–24 hours before pickup attract a 50% cancellation fee.",
        "Cancellations made less than 12 hours before pickup, or no-shows, are non-refundable.",
        "Security deposits are refunded in full within 5–7 business days after vehicle inspection and FASTag toll reconciliation.",
      ],
    },
    {
      id: "security-deposit",
      title: "4. Security Deposit",
      content: [
        "A refundable security deposit is collected at the time of booking or vehicle curbside handover.",
        "The deposit will be forfeited in cases of vehicle damage, traffic violations, toll evasion, or breach of these terms.",
        "PrimeRides will provide an itemised deduction statement before any deposit is retained.",
      ],
    },
    {
      id: "vehicle-use",
      title: "5. Permitted Vehicle Use",
      content: [
        "Vehicles must be driven only by the registered renter unless an additional authorised driver is declared and approved at booking.",
        "Smoking inside the vehicle is strictly prohibited. A deep sanitization fee of ₹2,000 will be charged for violations.",
        "Vehicles must not be used for any commercial taxi purpose, sub-letting, racing, off-roading, towing, or transporting goods.",
      ],
    },
    {
      id: "fuel",
      title: "6. Fuel Policy",
      content: [
        "All vehicles are delivered on a like-to-like fuel policy. Return the vehicle with the same fuel level as dispatched.",
        "If the vehicle is returned with less fuel, the difference will be charged at current market fuel rates plus a nominal service fee.",
      ],
    },
    {
      id: "damage",
      title: "7. Damage & Liability",
      content: [
        "The renter is responsible for vehicle custody during the rental period. Comprehensive commercial insurance protects against major accidental loss.",
        "Minor damage (scratches, dents) not covered by insurance will be billed at actual authorised workshop repair cost.",
        "In the event of an accident, the renter must immediately inform PrimeRides 24/7 concierge and assist in documentation.",
      ],
    },
    {
      id: "interstate",
      title: "8. Interstate Travel & Permits",
      content: [
        "All PrimeRides vehicles have commercial self-drive all-India permits. Interstate travel must be declared at reservation.",
        "FASTag electronic tolls are billed automatically based on actual usage during the rental duration.",
        "Travel to neighbouring countries (Nepal, Bhutan) is strictly prohibited.",
      ],
    },
    {
      id: "disputes",
      title: "9. Governing Law",
      content: [
        "Any disputes arising from this agreement shall be subject to the exclusive jurisdiction of courts in Delhi NCR.",
        "For operational assistance, reach our concierge at info@primerides.in or call +91 90453 01702.",
      ],
    },
  ],
  privacyPageTitle: "Privacy Policy",
  privacyBreadcrumb: "Privacy Policy",
  privacySidebarHeading: "Privacy Sections",
  privacyUpdatedLabel: "Updated: September 2026",
  privacyBannerTitle: "Our Privacy Commitment",
  privacyBannerBody: "PrimeRides never sells your personal data. We collect only what is strictly necessary to provide safe, verified, and legal vehicle mobility services across Delhi NCR and Lucknow.",
  privacyCtaHeading: "Questions Regarding Your Personal Data?",
  privacyCtaSubtitle: "Our Data Protection Officer and compliance desk are available at privacy@primerides.in.",
  privacyCtaPrimaryText: "Contact Privacy Desk",
  privacyCtaPrimaryHref: "/contact",
  privacyCtaSecondaryText: "Review Rental Terms",
  privacyCtaSecondaryHref: "/terms",
  privacySections: [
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
  ],
  policyPages: [
    {
      id: "policy-terms",
      title: "Terms & Conditions",
      slug: "terms",
      breadcrumb: "Terms & Conditions",
      subtitle:
        "Clear self-drive rental terms including eligibility, cancellation refunds, security deposit, fuel policy, and interstate permits.",
      htmlContent: `<h2>1. Eligibility &amp; Documentation</h2>
<ul>
  <li>Renters must be at least 21 years of age and hold a valid Indian driving licence (minimum 1 year old) or valid International Driving Permit (IDP).</li>
  <li>A government-issued photo ID (Aadhaar / Passport) must be presented at the time of vehicle handover for instant verification.</li>
  <li>PrimeRides reserves the right to refuse rental at its sole discretion if documentation is incomplete or if the renter is deemed unfit to drive.</li>
</ul>
<h2>2. Bookings &amp; Reservations</h2>
<ul>
  <li>All bookings are confirmed once full payment is settled and confirmed with your unique reservation code.</li>
  <li>Prices are quoted inclusive of the selected KM package. Additional kilometres are billed at the rate specified in your rental plan.</li>
  <li>Booking modifications (date/vehicle changes) are subject to fleet availability and may result in price adjustments.</li>
</ul>
<h2>3. Cancellation &amp; Refund Policy</h2>
<ul>
  <li>Cancellations made more than 24 hours before the pickup time are eligible for a full refund (excluding payment gateway charges).</li>
  <li>Cancellations made 12–24 hours before pickup attract a 50% cancellation fee.</li>
  <li>Cancellations made less than 12 hours before pickup, or no-shows, are non-refundable.</li>
  <li>Security deposits are refunded in full within 5–7 business days after vehicle inspection and FASTag toll reconciliation.</li>
</ul>
<h2>4. Security Deposit &amp; Vehicle Care</h2>
<ul>
  <li>A refundable security deposit is collected prior to dispatch and returned after post-trip inspection and FASTag reconciliation.</li>
  <li>All vehicles carry comprehensive commercial self-drive insurance and All-India Tourist Permits.</li>
  <li>Smoking inside the vehicle, racing, sub-letting, or unauthorized commercial use is strictly prohibited.</li>
</ul>
<h2>5. Fuel, Interstate Travel &amp; Support</h2>
<ul>
  <li>All vehicles are delivered on a like-to-like fuel policy.</li>
  <li>Interstate travel must be declared at reservation; state border taxes and FASTag tolls apply as per actual usage.</li>
  <li>For 24/7 operational or legal assistance, contact <strong>info@primerides.in</strong> or call <strong>+91 90453 01702</strong>.</li>
</ul>`,
      isActive: true,
      sortOrder: 1,
      updatedAt: "2026-09-01",
    },
    {
      id: "policy-privacy",
      title: "Privacy Policy",
      slug: "privacy",
      breadcrumb: "Privacy Policy",
      subtitle:
        "PrimeRides never sells your personal data. Learn how we protect your KYC documents, contact details, and payment safety.",
      htmlContent: `<h2>1. Data We Collect</h2>
<ul>
  <li><strong>Account Information:</strong> Full name, email address, mobile number, and encrypted session credentials.</li>
  <li><strong>Identity Documents:</strong> Driving licence (front &amp; back), Aadhaar card, or passport collected strictly for KYC verification prior to dispatch.</li>
  <li><strong>Booking &amp; Payment Safety:</strong> Rental schedules, hub preferences, and payment references via RBI-licensed gateways. PrimeRides never stores card numbers or CVV codes.</li>
</ul>
<h2>2. How We Use Your Data</h2>
<ul>
  <li>To process and verify your self-drive or chauffeur-driven vehicle reservation.</li>
  <li>To dispatch real-time booking confirmations, invoice receipts, and concierge alerts via SMS and WhatsApp.</li>
  <li>We maintain a zero-spam policy and never sell or broker personal data to third-party advertisers.</li>
</ul>
<h2>3. Data Security &amp; Your Rights</h2>
<ul>
  <li>All sessions use TLS cryptographic encryption and strict role-based internal access controls.</li>
  <li>You may inspect, update, or request deletion of discretionary account data anytime via <strong>privacy@primerides.in</strong>.</li>
</ul>`,
      isActive: true,
      sortOrder: 2,
      updatedAt: "2026-09-01",
    },
  ],
};

export interface ContactOfficeItem {
  id: string;
  title: string;
  address: string;
  phones?: string[];
  icon?: string;
}

export interface ContactConfig {
  eyebrowIcon?: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  hubsHeading?: string;
  hubsCardIcon?: string;
  formTitle?: string;
  formSubtitle?: string;
  submitButtonText?: string;
  submitIcon?: string;
  formFooterNote?: string;
  phone: string;
  phoneIcon?: string;
  whatsapp: string;
  whatsappIcon?: string;
  email: string;
  emailIcon?: string;
  supportEmail: string;
  offices: ContactOfficeItem[];
}

export const DEFAULT_CONTACT_CONFIG: ContactConfig = {
  eyebrowIcon: "Headphones",
  eyebrow: "GET IN TOUCH",
  title: "24/7 Curbside & Doorstep Concierge",
  subtitle:
    "Have questions regarding airport pickup, unlimited kilometers, or custom wedding fleet rental? Our concierge desk is active 24/7 across Delhi NCR & Lucknow.",
  hubsHeading: "Our Office Addresses & Valet Hubs",
  hubsCardIcon: "Building2",
  formTitle: "Quick Rental Inquiry",
  formSubtitle: "Share your preferred vehicle, pickup hub, or doorstep address to connect directly on WhatsApp.",
  submitButtonText: "Send Inquiry on WhatsApp",
  submitIcon: "fa-brands fa-whatsapp",
  formFooterNote: "Verified commercial fleet • Instant WhatsApp assistance • Delhi NCR & Lucknow",
  phone: "+91 90453 01702",
  phoneIcon: "PhoneCall",
  whatsapp: "+91 90453 01702",
  whatsappIcon: "fa-brands fa-whatsapp",
  email: "concierge@primerides.in",
  emailIcon: "Mail",
  supportEmail: "support@primerides.in",
  offices: [
    {
      id: "office-delhi",
      title: "Delhi Hub",
      address: "IGI Airport Terminal 3 Valet & Aerocity Hospitality Hub, New Delhi",
      icon: "PlaneLanding",
    },
    {
      id: "office-gurugram",
      title: "Gurugram Hub",
      address: "DLF Cyber City Building 10 Executive Center, Gurugram",
      icon: "Building2",
    },
    {
      id: "office-lucknow",
      title: "Lucknow Hub",
      address: "Chaudhary Charan Singh International Airport & Gomti Nagar, Lucknow",
      icon: "MapPin",
    },
  ],
};

export interface FleetCmsConfig {
  eyebrowIcon?: string;
  eyebrow: string;
  title: string;
  subtitle: string;
}

export const DEFAULT_FLEET_CMS_CONFIG: FleetCmsConfig = {
  eyebrowIcon: "Car",
  eyebrow: "PREMIUM SELF-DRIVE COLLECTION",
  title: "Verified Car Rental Fleet",
  subtitle:
    "From mountain-dominating 4x4 SUVs to executive long-wheelbase sedans, choose your ideal drive with unlimited kilometers and zero security deposit.",
};

export interface LocationCardVisualConfig {
  image?: string;
  tagLabel?: string;
  tagIcon?: string;
  fleetBadgeText?: string;
  subtext?: string;
  hubPoints?: string[];
  exploreBtnText?: string;
  whatsappBtnText?: string;
  whatsappNumber?: string;
}

export interface LocationsPageCmsConfig {
  stripText: string;
  primaryButtonText: string;
  primaryButtonHref: string;
  secondaryButtonText: string;
  whatsappNumber?: string;
  emptyStateText: string;
  hubMetaBySlug: Record<string, LocationCardVisualConfig>;
  assistanceSection: {
    badge: string;
    title: string;
    description: string;
    bullets: string[];
    faqCards: { question: string; answer: string }[];
  };
}

export const DEFAULT_LOCATIONS_PAGE_CMS_CONFIG: LocationsPageCmsConfig = {
  stripText: "24/7 Doorstep Delivery & Curbside Airport Handover across Delhi NCR & Lucknow",
  primaryButtonText: "Browse Live Fleet",
  primaryButtonHref: "/cars",
  secondaryButtonText: "WhatsApp Concierge",
  whatsappNumber: "",
  emptyStateText: "No active operating locations are currently published.",
  hubMetaBySlug: {
    "delhi-ncr": {
      image: "/assets/img/locations/delhi.jpg",
      tagLabel: "Airport Terminal 3 Hub",
      tagIcon: "PlaneLanding",
      fleetBadgeText: "Verified Fleet",
      subtext:
        "Doorstep delivery across Delhi, Gurgaon Cyber City, Noida, Greater Noida, Ghaziabad & Faridabad. 24/7 IGI Airport T1, T2 & T3 terminal delivery.",
      hubPoints: [
        "IGI Airport (T1, T2, T3)",
        "Gurgaon Cyber City",
        "Noida Sector 62 & 18",
      ],
      exploreBtnText: "Explore Cars",
      whatsappBtnText: "Concierge",
      whatsappNumber: "",
    },
    lucknow: {
      image: "/assets/img/locations/lucknow.jpg",
      tagLabel: "Express Delivery",
      tagIcon: "MapPin",
      fleetBadgeText: "Verified Fleet",
      subtext:
        "Explore the City of Nawabs & fast connectivity via Agra-Lucknow & Purvanchal Expressways. Doorstep delivery at CCS Airport & Gomti Nagar.",
      hubPoints: [
        "Chaudhary Charan Singh Airport (Amausi)",
        "Gomti Nagar & Hazratganj",
        "Charbagh Railway Station",
      ],
      exploreBtnText: "Explore Cars",
      whatsappBtnText: "Concierge",
      whatsappNumber: "",
    },
  },
  assistanceSection: {
    badge: "Airport & Intercity Assistance",
    title: "Curbside Handover at IGI T1/T2/T3 & CCS Lucknow",
    description:
      "Fly in and drive out within 15 minutes. Our executive meets you right outside the arrivals gate with sanitized keys, pre-inspected condition video, and digital handover signature.",
    bullets: [
      "Zero Airport Surcharge or Hidden Terminal Parking Fees",
      "Valid All-India Permits & FASTag Auto-Toll Enabled",
      "24x7 Roadside Assistance & Instant Replacement Guarantee",
    ],
    faqCards: [
      {
        question: "Can I drive between Delhi & Lucknow?",
        answer:
          "Yes! All PrimeRides vehicles are authorized commercial self-drive rentals with state toll taxes paid and full expressway clearance.",
      },
      {
        question: "How is security deposit refunded?",
        answer:
          "Zero-hassle automated refunds! Your security deposit is credited back to your original payment method after vehicle return inspection.",
      },
      {
        question: "What documents are required?",
        answer:
          "Original Driving License (valid for Light Motor Vehicle) and government identity proof (Aadhaar or Passport). Verification is instant via our portal.",
      },
      {
        question: "Is fuel included in rental?",
        answer:
          "Rentals are provided on a like-to-like fuel policy. Return the vehicle with the same fuel level as dispatched to avoid refuel service charges.",
      },
    ],
  },
};

export interface FaqChatbotConfig {
  enabled: boolean;
  launcherLabel: string;
  botName: string;
  subtitle: string;
  welcomeMessage: string;
  whatsappCtaLabel: string;
  whatsappNumber: string;
  whatsappPrefillPrefix: string;
  askAnotherLabel: string;
}

export const DEFAULT_FAQ_CHATBOT_CONFIG: FaqChatbotConfig = {
  enabled: true,
  launcherLabel: "Quick FAQs",
  botName: "PrimeRides Assistant",
  subtitle: "Instant FAQ Answers & WhatsApp Desk",
  welcomeMessage:
    "Hi! Welcome to PrimeRides. Tap any question below for an instant answer, or connect with us directly on WhatsApp.",
  whatsappCtaLabel: "Chat on WhatsApp",
  whatsappNumber: "",
  whatsappPrefillPrefix: "Hi PrimeRides, I checked the FAQ and need help with:",
  askAnotherLabel: "Ask another question",
};


