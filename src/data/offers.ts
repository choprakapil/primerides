export interface OfferItem {
  id: string;
  tag: string;
  title: string;
  discount: string;
  subtext: string;
  code: string;
  carImg: string;
  bgGradient: string;
  textColor: string;
  accentColor: string;
  pillBg: string;
  validUntil?: string;
}

export const OFFERS_DATA: OfferItem[] = [
  {
    id: "weekend",
    tag: "Special Percentage Savings",
    title: "15% Exclusive Prime Member Discount (up to ₹3,500)",
    discount: "15% OFF",
    subtext: "Valid on luxury self-drive fleet in Delhi NCR & Lucknow.",
    code: "PRIME2026",
    carImg: "/assets/img/cars/11.jpg",
    bgGradient: "linear-gradient(135deg, #ea580c 0%, #f97316 45%, #c2410c 100%)",
    textColor: "#ffffff",
    accentColor: "#fef08a",
    pillBg: "rgba(255, 255, 255, 0.95)",
  },
  {
    id: "first-ride",
    tag: "Welcome Deal",
    title: "Flat ₹500 instant discount on any booking above ₹2,500",
    discount: "₹500 FLAT OFF",
    subtext: "Valid on luxury self-drive fleet in Delhi NCR & Lucknow.",
    code: "FLAT500",
    carImg: "/assets/img/cars/7.jpg",
    bgGradient: "linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #111827 100%)",
    textColor: "#ffffff",
    accentColor: "#f59e0b",
    pillBg: "#fef3c7",
  },
  {
    id: "monthly",
    tag: "Special Percentage Savings",
    title: "10% OFF on your first PrimeRides luxury rental (up to ₹2,000)",
    discount: "10% OFF",
    subtext: "Valid on luxury self-drive fleet in Delhi NCR & Lucknow.",
    code: "WELCOME10",
    carImg: "/assets/img/cars/3.jpg",
    bgGradient: "linear-gradient(135deg, #0284c7 0%, #0369a1 50%, #0f172a 100%)",
    textColor: "#ffffff",
    accentColor: "#7dd3fc",
    pillBg: "rgba(255, 255, 255, 0.95)",
  },
];
