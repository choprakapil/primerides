import { describe, it, expect } from "vitest";
import {
  BOOKING_STATUS_CONFIG,
  ALL_BOOKING_STATUSES,
  isValidBookingStatus,
  getBookingStatusMeta,
  getBookingFilterTabs,
  getPaymentStatusMeta,
  getKycStatusMeta,
  CAR_STATUS_CONFIG,
} from "@/shared/domain";
import { canTransitionBooking } from "@/shared/domain/transitions";

describe("PrimeRides Centralized Domain Status Registry", () => {
  it("includes all 6 core booking statuses including expired", () => {
    expect(ALL_BOOKING_STATUSES).toEqual([
      "pending",
      "confirmed",
      "active",
      "completed",
      "cancelled",
      "expired",
    ]);

    expect(isValidBookingStatus("expired")).toBe(true);
    expect(isValidBookingStatus("pending")).toBe(true);
    expect(isValidBookingStatus("confirmed")).toBe(true);
    expect(isValidBookingStatus("invalid_status")).toBe(false);
  });

  it("provides complete metadata for 'expired' status", () => {
    const expiredMeta = getBookingStatusMeta("expired");
    expect(expiredMeta.key).toBe("expired");
    expect(expiredMeta.label).toBe("Expired");
    expect(expiredMeta.isTerminal).toBe(true);
    expect(expiredMeta.releasesFleet).toBe(true);
    expect(expiredMeta.showInFilterTabs).toBe(true);
    expect(expiredMeta.badgeClass).toContain("zinc");
  });

  it("generates single-line filter tabs containing All and Expired", () => {
    const tabs = getBookingFilterTabs();
    const tabKeys = tabs.map((t) => t.key);

    expect(tabKeys).toContain("all");
    expect(tabKeys).toContain("pending");
    expect(tabKeys).toContain("confirmed");
    expect(tabKeys).toContain("active");
    expect(tabKeys).toContain("completed");
    expect(tabKeys).toContain("cancelled");
    expect(tabKeys).toContain("expired");

    expect(tabKeys).toEqual([
      "all",
      "pending",
      "confirmed",
      "active",
      "completed",
      "cancelled",
      "expired",
    ]);
  });

  it("handles fallback gracefully for unknown booking statuses", () => {
    const fallback = getBookingStatusMeta("some_random_status");
    expect(fallback.key).toBe("pending");
    expect(fallback.label).toBe("SOME_RANDOM_STATUS");
    expect(fallback.showInFilterTabs).toBe(false);
  });

  it("validates allowed booking state transitions properly", () => {
    // Pending can go to confirmed, cancelled, or expired
    expect(canTransitionBooking("pending", "confirmed").allowed).toBe(true);
    expect(canTransitionBooking("pending", "cancelled").allowed).toBe(true);
    expect(canTransitionBooking("pending", "expired").allowed).toBe(true);
    expect(canTransitionBooking("pending", "completed").allowed).toBe(false);

    // Confirmed can go to active or cancelled
    expect(canTransitionBooking("confirmed", "active").allowed).toBe(true);
    expect(canTransitionBooking("confirmed", "cancelled").allowed).toBe(true);
    expect(canTransitionBooking("confirmed", "completed").allowed).toBe(false);

    // Active can go to completed or cancelled
    expect(canTransitionBooking("active", "completed").allowed).toBe(true);
    expect(canTransitionBooking("active", "cancelled").allowed).toBe(true);

    // Expired is terminal unless admin override
    expect(canTransitionBooking("expired", "confirmed").allowed).toBe(false);
    expect(canTransitionBooking("expired", "confirmed", true).allowed).toBe(true);
  });

  it("returns proper payment status metadata", () => {
    expect(getPaymentStatusMeta("captured").isPaid).toBe(true);
    expect(getPaymentStatusMeta("successful").isPaid).toBe(true);
    expect(getPaymentStatusMeta("pending").isPaid).toBe(false);
    expect(getPaymentStatusMeta("scheduled_at_handover").label).toBe("Pay at Handover");
  });

  it("returns proper KYC status metadata", () => {
    expect(getKycStatusMeta("verified", true).isHandoverEligible).toBe(true);
    expect(getKycStatusMeta("pending", false).isHandoverEligible).toBe(false);
    expect(getKycStatusMeta("rejected", false).isHandoverEligible).toBe(false);
  });
});

