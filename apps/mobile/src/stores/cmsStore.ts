import { Linking } from "react-native";
import { create } from "zustand";
import { api } from "../services/api";

export interface PromoOffer {
  id: number;
  code: string;
  description: string;
  discountType: string;
  discountValue: number;
  minBookingAmount: number;
  maxDiscountAmount: number | null;
}

export interface PolicySummary {
  id: string;
  slug: string;
  title: string;
  description?: string;
  contentHtml: string;
}

export interface ReviewItem {
  id: number | string;
  name: string;
  trip: string;
  img?: string;
  text: string;
  rating: number;
}

export interface BlogSummary {
  id: number | string;
  slug: string;
  title: string;
  categoryName: string;
  summary: string;
  content: string;
  featuredImage?: string;
  readTime?: string;
  publishedAt?: string;
}

export interface MobileAppStatusConfig {
  androidStoreUrl: string;
  iosStoreUrl: string;
  minSupportedVersion: string;
  latestVersion: string;
  forceUpdate: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export interface SavedAddressItem {
  id: string;
  label: string;
  address: string;
  city?: string;
}

function cleanWaDigits(raw?: string | null, fallback = "918800003301"): string {
  const digits = String(raw || "").replace(/[^0-9]/g, "");
  if (!digits) return fallback;
  return digits.length === 10 ? `91${digits}` : digits;
}

interface CmsState {
  loaded: boolean;
  brandName: string;
  tagline: string;
  phone: string;
  phoneRaw: string;
  whatsappDigits: string;
  gstRatePercentage: number;
  defaultChauffeurRatePerDay: number;
  minAdvancePercentage: number;
  commercialTerms: {
    title?: string;
    points: string[];
  };
  faqChatbot: {
    botName?: string;
    subtitle?: string;
    whatsappNumber?: string;
    whatsappPrefillPrefix?: string;
  };
  weddingChauffeur: {
    enabled?: boolean;
    eyebrow?: string;
    title?: string;
    subtitle?: string;
    ctaText?: string;
    whatsappNumber?: string;
    whatsappMessage?: string;
  } | null;
  destinationsItems: Array<{
    city?: string;
    whatsappNumber?: string;
    whatsappMessage?: string;
  }>;
  hubMetaBySlug: Record<string, { whatsappNumber?: string; whatsappBtnText?: string }>;
  policies: PolicySummary[];
  promotions: PromoOffer[];
  reviews: ReviewItem[];
  blogs: BlogSummary[];
  mobileApp: MobileAppStatusConfig | null;
  unreadNotifCount: number;
  selectedPromoCode: string | null;
  setUnreadNotifCount: (count: number) => void;
  setSelectedPromoCode: (code: string | null) => void;
  loadCms: () => Promise<void>;
}

export const useCmsStore = create<CmsState>((set) => ({
  loaded: false,
  brandName: "Prime Rides",
  tagline: "Delhi NCR & Lucknow Fleet",
  phone: "+91 88000 03301",
  phoneRaw: "+918800003301",
  whatsappDigits: "918800003301",
  gstRatePercentage: 18,
  defaultChauffeurRatePerDay: 1500,
  minAdvancePercentage: 20,
  commercialTerms: {
    title: "Key Commercial Terms",
    points: [
      "Original valid Driving License & Aadhaar/Passport required prior to vehicle handover.",
      "Refundable security deposit is returned to original payment mode after return inspection.",
      "Fuel is like-to-like; extra KM beyond selected plan are billed per extra KM rate.",
      "All-India commercial permit & FASTag active across all hubs.",
    ],
  },
  faqChatbot: {},
  weddingChauffeur: null,
  destinationsItems: [],
  hubMetaBySlug: {},
  policies: [],
  promotions: [],
  reviews: [],
  blogs: [],
  mobileApp: null,
  unreadNotifCount: 0,
  selectedPromoCode: null,
  setUnreadNotifCount: (count: number) => set({ unreadNotifCount: count }),
  setSelectedPromoCode: (code: string | null) => set({ selectedPromoCode: code }),

  async loadCms() {
    try {
      const [settingsRes, blogsRes, reviewsRes] = await Promise.all([
        api.cms.getSettings(),
        api.cms.getBlogs(),
        api.cms.getTestimonials(),
      ]);

      const updates: Partial<CmsState> = { loaded: true };

      if (settingsRes.success && settingsRes.data) {
        const d = settingsRes.data;
        const site = d.site || {};
        updates.brandName = site.brandName || "Prime Rides";
        updates.tagline = site.tagline || "Delhi NCR & Lucknow Fleet";
        updates.phone = site.phone || "+91 88000 03301";
        updates.phoneRaw = site.phoneRaw || "+918800003301";
        updates.whatsappDigits = cleanWaDigits(
          site.whatsappRaw || site.whatsapp || site.phoneRaw
        );
        if (typeof site.gstRatePercentage === "number") {
          updates.gstRatePercentage = site.gstRatePercentage;
        }
        if (typeof site.defaultChauffeurRatePerDay === "number") {
          updates.defaultChauffeurRatePerDay = site.defaultChauffeurRatePerDay;
        }
        if (typeof d.bookingPayment?.minAdvancePercentage === "number") {
          updates.minAdvancePercentage = d.bookingPayment.minAdvancePercentage;
        }
        if (d.commercialTerms) {
          updates.commercialTerms = {
            title: d.commercialTerms.hoverTitle || d.commercialTerms.linkLabel || "Key Commercial Terms",
            points:
              Array.isArray(d.commercialTerms.points) && d.commercialTerms.points.length > 0
                ? d.commercialTerms.points
                : [],
          };
        }
        if (d.faqChatbot) updates.faqChatbot = d.faqChatbot;
        if (d.homepage?.weddingChauffeur) {
          updates.weddingChauffeur = d.homepage.weddingChauffeur;
        }
        if (Array.isArray(d.homepage?.destinations?.items)) {
          updates.destinationsItems = d.homepage.destinations.items;
        }
        if (d.hubMetaBySlug) updates.hubMetaBySlug = d.hubMetaBySlug;
        if (Array.isArray(d.policies)) updates.policies = d.policies;
        if (Array.isArray(d.promotions)) updates.promotions = d.promotions;
        if (d.mobileApp) updates.mobileApp = d.mobileApp;
      }

      if (blogsRes.success && Array.isArray(blogsRes.data)) {
        updates.blogs = blogsRes.data;
      }

      if (reviewsRes.success && reviewsRes.data) {
        const list = Array.isArray(reviewsRes.data)
          ? reviewsRes.data
          : reviewsRes.data.testimonials || [];
        updates.reviews = list.map((t: any) => ({
          id: t.id,
          name: t.client_name || t.name || "Verified Explorer",
          trip: t.role_title || t.trip || "Self-Drive Rental",
          img: t.avatar_url || t.img,
          text: t.comment || t.text || "",
          rating: Number(t.rating || 5),
        }));
      }

      set(updates);
    } catch {
      set({ loaded: true });
    }
  },
}));

export function openWhatsappChat(rawNumber: string | undefined, message: string, fallbackDigits = "918800003301") {
  const digits = cleanWaDigits(rawNumber, fallbackDigits);
  Linking.openURL(
    `https://api.whatsapp.com/send?phone=${digits}&text=${encodeURIComponent(message)}`
  ).catch(() => {});
}
