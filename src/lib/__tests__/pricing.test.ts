import { describe, expect, it } from "vitest";
import {
  addMonthsToIsoLocal,
  calculateBookingTariff,
  calculateMonthlyBillingUnits,
  isMonthlyRentalPlan,
} from "@/lib/pricing";

describe("Monthly Rental Pricing Parity", () => {
  it("identifies monthly vs daily rental plans accurately", () => {
    expect(isMonthlyRentalPlan({ plan_type: "monthly", name: "Monthly (5,000 km)", duration_days: 30 })).toBe(true);
    expect(isMonthlyRentalPlan({ plan_type: "monthly_plan", name: "Subscription", duration_days: 30 })).toBe(true);
    expect(isMonthlyRentalPlan({ plan_type: "km_package", name: "300 km Package", duration_days: 1 })).toBe(false);
    expect(isMonthlyRentalPlan(null)).toBe(false);
  });

  it("computes deterministic monthly billing units across exact 30-day steps and calendar spans", () => {
    expect(calculateMonthlyBillingUnits("2026-12-26T10:00", "2027-01-25T10:00")).toBe(1); // 30 days
    expect(calculateMonthlyBillingUnits("2027-01-01T10:00", "2027-02-01T10:00")).toBe(1); // 31 days
    expect(calculateMonthlyBillingUnits("2026-12-26T10:00", "2027-02-24T10:00")).toBe(2); // 60 days
    expect(calculateMonthlyBillingUnits("2027-07-01T10:00", "2027-09-01T10:00")).toBe(2); // 62 days
    expect(calculateMonthlyBillingUnits("2026-12-26T10:00", addMonthsToIsoLocal("2026-12-26T10:00", 5))).toBe(5);
    expect(calculateMonthlyBillingUnits("2026-12-26T10:00", addMonthsToIsoLocal("2026-12-26T10:00", 12))).toBe(12);
  });

  it("multiplies planPrice and freeKm accurately for multi-month bookings without altering daily flat KM packages", () => {
    const start = "2027-01-01T10:00";
    const endThreeMonths = addMonthsToIsoLocal(start, 3);

    const threeMonthTariff = calculateBookingTariff({
      startDate: start,
      endDate: endThreeMonths,
      planPrice: 80000,
      freeKm: 5000,
      securityDeposit: 5000,
      withChauffeur: false,
      gstRatePercentage: 18,
      isMonthlyPlan: true,
    });

    expect(threeMonthTariff.billingUnits).toBe(3);
    expect(threeMonthTariff.unitPlanPrice).toBe(80000);
    expect(threeMonthTariff.planPrice).toBe(240000);
    expect(threeMonthTariff.effectiveFreeKm).toBe(15000);
    expect(threeMonthTariff.gstAmount).toBe(43200);
    expect(threeMonthTariff.grandTotal).toBe(288200);

    const dailyTariff = calculateBookingTariff({
      startDate: start,
      endDate: "2027-01-04T10:00",
      planPrice: 3999,
      freeKm: 300,
      securityDeposit: 5000,
      isMonthlyPlan: false,
    });

    expect(dailyTariff.billingUnits).toBe(1);
    expect(dailyTariff.planPrice).toBe(3999);
    expect(dailyTariff.effectiveFreeKm).toBe(300);
  });
});
