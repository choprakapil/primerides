import { prisma } from "../db/client";
import { notifyBookingConfirmed, notifyBookingCancelled } from "@/server/notifications";
import { createRazorpayRefund } from "@/server/payments/razorpay";
import { recordForensicEvent } from "@/server/logging/forensic";
import {
  allocateRefundAcrossCapturedPayments,
  computeBookingPaymentSummary,
  roundCurrency,
} from "@/server/payments/accounting";
import { lockBookingForUpdate } from "@/server/payments/transaction-locks";
import { calculateGst, SAC_CODE } from "@/server/invoicing/gst";
import { generateSequentialBookingCode } from "@/server/invoicing/sequence";
import { getSiteSettings, getSiteSettingsAsync } from "@/server/settings";
import { getPhoneOrEmailCandidates } from "@/server/auth/customer";
import {
  calculateMonthlyBillingUnits,
  isMonthlyRentalPlan,
  normalizeRentalMode,
  resolveEffectiveChauffeurRate,
} from "@/lib/pricing";
import { formatIstDateTime } from "@/lib/dates";

export interface CreateBookingInput {
  fullName: string;
  phone: string;
  email?: string;
  carId: number;
  rentalPlanId?: number;
  locationId?: number;
  startDate: string | Date;
  endDate: string | Date;
  pickupLocation?: string;
  dropLocation?: string;
  withChauffeur?: boolean;
  customerId?: number | null;
  source?: string;
  platform?: "web" | "android" | "ios";
  notes?: string;
  idempotencyKey?: string;
  couponCode?: string;
  skipInitialNotification?: boolean;
}

export interface BookingResult {
  success: boolean;
  booking?: any;
  error?: string;
  statusCode?: number;
}

/**
 * Executes atomic booking creation following the PrimeRides KM-Plan & Location Specification:
 * 1. Validate inputs and date ranges.
 * 2. Verify car existence, active location, and selected RentalPlan.
 * 3. Check for overlapping active bookings for the specific car.
 * 4. Perform server-side price calculation based on the selected KM / Monthly plan.
 * 4b. Calculate GST (18% on taxable value: rental + chauffeur - discount; deposit excluded).
 * 5. Run atomic Prisma transaction:
 *    - Create Booking row with location_id and rental_plan_id
 *    - Create immutable PriceSnapshot with plan details, GST breakdown (CGST/SGST), SAC 996601
 *    - Create BookingStatusHistory audit trail
 */
export async function createBookingSafe(input: CreateBookingInput): Promise<BookingResult> {
  const {
    fullName,
    phone,
    email,
    carId,
    rentalPlanId,
    locationId,
    startDate,
    endDate,
    pickupLocation,
    dropLocation,
    withChauffeur = false,
    customerId,
    source = "web",
    platform,
    notes,
    idempotencyKey,
    couponCode,
  } = input;

  // 1. Validate Required Fields
  if (!fullName?.trim() || !phone?.trim() || !carId || !startDate || !endDate) {
    return {
      success: false,
      error: "Full name, phone number, vehicle selection, start date, and end date are required.",
      statusCode: 400,
    };
  }

  const start = new Date(startDate);
  const end = new Date(endDate);
  const now = new Date();

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return { success: false, error: "Invalid start or end date format.", statusCode: 400 };
  }

  if (start < new Date(now.getTime() - 5 * 60 * 1000)) {
    return { success: false, error: "Pickup date cannot be in the past.", statusCode: 400 };
  }

  if (end <= start) {
    return { success: false, error: "Return date must be after pickup date.", statusCode: 400 };
  }

  // 2. Fetch Car, Location & Rental Plans
  const car = await prisma.car.findUnique({
    where: { id: carId },
    include: {
      category: true,
      location: true,
      rental_plans: { where: { is_active: true } },
    },
  });

  if (!car || car.deleted_at || !car.is_available) {
    return {
      success: false,
      error: "The requested vehicle is currently unavailable or does not exist.",
      statusCode: 404,
    };
  }

  // Verify location if explicitly passed
  if (locationId && car.location_id && car.location_id !== locationId) {
    return {
      success: false,
      error: "The selected vehicle is not available in the requested location.",
      statusCode: 400,
    };
  }

  // 3. Select Rental Plan (reject explicit unknown/inactive rentalPlanId rather than silently swapping)
  let selectedPlan = rentalPlanId
    ? car.rental_plans.find((p) => p.id === rentalPlanId)
    : car.rental_plans[0];

  if (rentalPlanId && !selectedPlan) {
    return {
      success: false,
      error: "Selected rental plan is invalid or inactive for this vehicle.",
      statusCode: 400,
    };
  }

  if (!selectedPlan) {
    return {
      success: false,
      error: "No active rental plans found for this vehicle.",
      statusCode: 400,
    };
  }

  // 3b. Enforce Vehicle Rental Mode Policy ('self_drive' | 'chauffeur' | 'both')
  const carRentalMode = normalizeRentalMode((car as any).rental_mode);
  if (carRentalMode === "self_drive" && withChauffeur) {
    return {
      success: false,
      error: "This vehicle is configured for Self-Drive rentals only.",
      statusCode: 400,
    };
  }
  if (carRentalMode === "chauffeur" && !withChauffeur) {
    return {
      success: false,
      error: "This vehicle is configured for Chauffeur-Driven rentals only.",
      statusCode: 400,
    };
  }
  const effectiveWithChauffeur =
    carRentalMode === "chauffeur" ? true : carRentalMode === "self_drive" ? false : Boolean(withChauffeur);

  // 4. Server-Side Price, Discount & GST Calculation
  const siteSettings = await getSiteSettingsAsync().catch(() => getSiteSettings());
  const monthlyPlanSelected = isMonthlyRentalPlan(selectedPlan);
  const billingUnits = monthlyPlanSelected ? calculateMonthlyBillingUnits(start, end) : 1;
  const unitPlanPrice = Number(selectedPlan.price);
  const planPrice = roundCurrency(unitPlanPrice * billingUnits);
  const securityDeposit = Number(selectedPlan.security_deposit ?? car.security_deposit ?? 5000);
  const freeKm = selectedPlan.free_km * billingUnits;
  const extraKmRate = Number(selectedPlan.extra_km_rate || 7);

  const diffMs = end.getTime() - start.getTime();
  const totalHours = Math.ceil(diffMs / (1000 * 60 * 60));
  const calculatedDays = Math.max(1, Math.ceil(totalHours / 24));
  const chauffeurRatePerDay = resolveEffectiveChauffeurRate(
    (car as any).chauffeur_rate_per_day != null ? Number((car as any).chauffeur_rate_per_day) : null,
    siteSettings.defaultChauffeurRatePerDay
  );
  const chauffeurFee = effectiveWithChauffeur ? calculatedDays * chauffeurRatePerDay : 0;
  const grossAmount = planPrice + chauffeurFee;

  let appliedCoupon: any = null;
  let discountAmount = 0;

  const normalizeBookingPlatform = (p?: string, s?: string): "web" | "android" | "ios" => {
    const raw = (p || s || "web").trim().toLowerCase();
    if (raw === "android" || raw.startsWith("android")) return "android";
    if (raw === "ios" || raw.startsWith("ios")) return "ios";
    return "web";
  };
  const resolvedClientPlatform = normalizeBookingPlatform(platform, source);

  if (couponCode && couponCode.trim()) {
    const couponValidation = await validateCoupon(couponCode.trim(), grossAmount, {
      customerId,
      phone,
      platform: resolvedClientPlatform,
    });
    if (!couponValidation.valid) {
      recordForensicEvent({
        category: "BOOKING",
        action: "BOOKING_COUPON_REJECTED",
        severity: "warn",
        actorType: customerId ? "customer" : "system",
        actorId: customerId ?? null,
        actorLabel: phone,
        summary: `Coupon "${couponCode.trim()}" rejected at booking creation (${resolvedClientPlatform}): ${couponValidation.error}`,
      });
      return {
        success: false,
        error: couponValidation.error || "Invalid coupon code.",
        statusCode: 400,
      };
    }
    appliedCoupon = couponValidation.coupon;
    discountAmount = couponValidation.discountAmount || 0;
  }

  // Issue #15: Dynamically fetch configurable GSTIN, tax rate, SAC code and corporate name from Site Settings
  const configuredGstRate = typeof siteSettings.gstRatePercentage === "number" ? siteSettings.gstRatePercentage : 18;
  const configuredGstin = siteSettings.gstNumber || "07AABCP1234F1Z5";
  const configuredSacCode = siteSettings.sacCode || SAC_CODE;
  const configuredLegalName = siteSettings.legalCorporateName || "PrimeRides Mobility Solutions Private Limited";

  // GST Calculation (using admin-configured rate; deposit excluded)
  const gstBreakdown = calculateGst({
    rentalAmount: planPrice,
    chauffeurFee,
    discountAmount,
    securityDeposit,
    isInterState: false, // PrimeRides operates intra-state (Delhi NCR / Lucknow within UP/Delhi)
    gstRateOverride: configuredGstRate,
  });

  // Total = taxable amount + GST + security deposit (GST-inclusive grand total)
  const netTotalAmount = gstBreakdown.grandTotal;

  // 5. Atomic Concurrency Lock & Transaction
  try {
    const result = await prisma.$transaction(
      async (tx) => {
        // A. Pessimistic Row Lock on Car Record
        // In MySQL InnoDB, acquiring an exclusive FOR UPDATE lock on the car record forces
        // all concurrent transactions for this vehicle to serialize, ensuring the overlapping
        // count check is 100% consistent and immune to REPEATABLE READ snapshot phantom reads.
        const lockedCars = await tx.$queryRaw<
          Array<{
            id: number;
            fleet_count: number;
            name: string;
            is_available: boolean;
            deleted_at: Date | null;
          }>
        >`SELECT id, fleet_count, name, is_available, deleted_at FROM tbl_cars WHERE id = ${carId} FOR UPDATE`;

        if (!lockedCars || lockedCars.length === 0 || lockedCars[0].deleted_at || !lockedCars[0].is_available) {
          throw new Error("Vehicle is currently unavailable for booking.");
        }

        const lockedCar = lockedCars[0];
        const totalFleet = lockedCar.fleet_count || 1;

        // B. Check for Idempotency (verify caller ownership to prevent cross-account IDOR replay)
        if (idempotencyKey) {
          const existing = await tx.booking.findUnique({
            where: { idempotency_key: idempotencyKey },
            include: { price_snapshot: true, car: true, location: true, rental_plan: true },
          });
          if (existing) {
            if (customerId && existing.customer_id && existing.customer_id !== customerId) {
              throw Object.assign(
                new Error("Idempotency key belongs to another customer reservation."),
                { statusCode: 409 }
              );
            }
            return existing;
          }
        }

        // C. Check for Overlapping Bookings against Car Fleet Count (Multi-unit inventory)
        const overlappingCount = await tx.booking.count({
          where: {
            car_id: carId,
            deleted_at: null,
            status: { in: ["pending", "confirmed", "active"] },
            AND: [
              { start_date: { lt: end } },
              { end_date: { gt: start } },
            ],
          },
        });

        if (overlappingCount >= totalFleet) {
          throw new Error(
            `All ${totalFleet} units of ${lockedCar.name} are already reserved for the selected dates in ${car.location?.name || "this location"}. Please choose alternative dates.`
          );
        }

        // D. Generate Sequential Booking/Invoice Code (GST Rule 46 compliant)
        const bookingCode = await generateSequentialBookingCode(tx, start);

        // E. Concurrency Row-Lock & Re-Validation on Applied Coupon (Issue #11 & #12)
        if (appliedCoupon) {
          const [lockedCoupon]: any = await tx.$queryRaw`
            SELECT id, code, is_active, usage_limit, used_count, min_booking_amount, per_user_limit, new_users_only, applicable_platforms, valid_from, valid_until, deleted_at
            FROM tbl_coupons
            WHERE id = ${appliedCoupon.id}
            FOR UPDATE
          `;

          if (!lockedCoupon || !lockedCoupon.is_active || lockedCoupon.deleted_at) {
            throw new Error("COUPON_INACTIVE: This promotional coupon is no longer active.");
          }

          const now = new Date();
          if (lockedCoupon.valid_from && now < new Date(lockedCoupon.valid_from)) {
            throw new Error("COUPON_NOT_STARTED: This promotional coupon is not yet active.");
          }
          if (lockedCoupon.valid_until && now > new Date(lockedCoupon.valid_until)) {
            throw new Error("COUPON_EXPIRED: This promotional coupon has expired.");
          }

          const lockedMinAmt = Number(lockedCoupon.min_booking_amount || 0);
          if (lockedMinAmt > 0 && grossAmount < lockedMinAmt) {
            throw new Error(`COUPON_MIN_AMOUNT: Minimum booking value of ₹${lockedMinAmt.toLocaleString("en-IN")} required.`);
          }

          // 1. Platform verification
          const rawPlatforms = lockedCoupon.applicable_platforms || "web,android,ios";
          const allowedPlatforms = rawPlatforms.split(",").map((p: string) => p.trim().toLowerCase());
          const targetPlatform = resolvedClientPlatform;
          if (!allowedPlatforms.includes(targetPlatform)) {
            const platformLabel = targetPlatform === "android" ? "Android App" : targetPlatform === "ios" ? "iOS App" : "Website";
            throw new Error(`COUPON_PLATFORM_RESTRICTED: This promo code is not eligible on ${platformLabel}.`);
          }

          // 2. Concurrency Usage Limit guard (Issue #11)
          if (lockedCoupon.usage_limit && lockedCoupon.used_count >= lockedCoupon.usage_limit) {
            throw new Error("COUPON_LIMIT_EXCEEDED: This promotional coupon has reached its maximum redemption limit.");
          }

          const phoneCandidates = phone ? getPhoneOrEmailCandidates(phone).phoneCandidates : [];
          // 3. New Users Only guard
          if (lockedCoupon.new_users_only && (customerId || phoneCandidates.length > 0)) {
            const priorCount = await tx.booking.count({
              where: {
                OR: [
                  ...(customerId ? [{ customer_id: customerId }] : []),
                  ...(phoneCandidates.length > 0 ? [{ phone: { in: phoneCandidates } }] : []),
                ],
                status: { notIn: ["cancelled", "expired"] },
              },
            });
            if (priorCount > 0) {
              throw new Error("COUPON_NEW_USERS_ONLY: This promo coupon is exclusively reserved for first-time customers.");
            }
          }

          // 4. Per-User Limit guard
          if (lockedCoupon.per_user_limit && (customerId || phoneCandidates.length > 0)) {
            const userCount = await tx.booking.count({
              where: {
                coupon_id: lockedCoupon.id,
                OR: [
                  ...(customerId ? [{ customer_id: customerId }] : []),
                  ...(phoneCandidates.length > 0 ? [{ phone: { in: phoneCandidates } }] : []),
                ],
                status: { notIn: ["cancelled", "expired"] },
              },
            });
            if (userCount >= lockedCoupon.per_user_limit) {
              throw new Error(`COUPON_USER_LIMIT_EXCEEDED: You have already used this coupon the maximum allowed times (${lockedCoupon.per_user_limit}).`);
            }
          }
        }

      // A. Create Booking with Coupon & Discount
      const createdBooking = await tx.booking.create({
        data: {
          booking_code: bookingCode,
          customer_id: customerId || null,
          full_name: fullName.trim(),
          phone: phone.trim(),
          email: email?.trim() || null,
          location_id: car.location_id,
          car_id: car.id,
          car_name: car.name,
          rental_plan_id: selectedPlan.id,
          start_date: start,
          end_date: end,
          pickup_location: pickupLocation || car.location?.name || "Hub Pickup",
          drop_location: dropLocation || car.location?.name || "Hub Drop",
          with_chauffeur: effectiveWithChauffeur,
          base_amount: planPrice,
          chauffeur_fee: chauffeurFee,
          security_deposit: securityDeposit,
          discount_amount: discountAmount,
          coupon_id: appliedCoupon?.id || null,
          coupon_code: appliedCoupon?.code || null,
          total_amount: netTotalAmount,
          status: "pending",
          source,
          notes,
          idempotency_key: idempotencyKey || null,
        },
      });

      // B. Create Immutable Price Snapshot with Plan Details, Discount & GST Breakdown
      const effectivePlanName =
        monthlyPlanSelected && billingUnits > 1
          ? `${selectedPlan.name} (${billingUnits} Months)`
          : selectedPlan.name;

      await tx.priceSnapshot.create({
        data: {
          booking_id: createdBooking.id,
          car_id: car.id,
          rental_plan_id: selectedPlan.id,
          plan_name: effectivePlanName,
          plan_price: planPrice,
          free_km: freeKm,
          extra_km_rate: extraKmRate,
          chauffeur_rate_per_day: chauffeurRatePerDay,
          security_deposit: securityDeposit,
          tax_amount: gstBreakdown.totalGst,
          discount_amount: discountAmount,
          coupon_code: appliedCoupon?.code || null,
          calculated_days: calculatedDays,
          calculated_hours: totalHours,
          total_calculated: netTotalAmount,
          currency: "INR",
          snapshot_data: {
            carName: car.name,
            brand: car.brand,
            category: car.category?.name,
            locationName: car.location?.name,
            locationCity: car.location?.city,
            planName: effectivePlanName,
            planType: selectedPlan.plan_type,
            unitPlanPrice,
            billingUnits,
            isMonthlyPlan: monthlyPlanSelected,
            rentalMode: carRentalMode,
            withChauffeur: effectiveWithChauffeur,
            chauffeurRatePerDay,
            chauffeurFee,
            grossAmount,
            discountAmount,
            couponCode: appliedCoupon?.code || null,
            // GST Breakdown (Indian Tax Compliance - Issue #15 Configurable Tax Settings)
            legalCorporateName: configuredLegalName,
            sacCode: configuredSacCode,
            gstin: configuredGstin,
            taxInvoiceAddress: siteSettings.taxInvoiceAddress || "Indira Gandhi International Airport, Terminal 3 VIP Valet, New Delhi 110037",
            taxInvoiceState: siteSettings.taxInvoiceState || "07 - Delhi",
            taxableAmount: gstBreakdown.taxableAmount,
            gstRate: configuredGstRate,
            cgstRate: gstBreakdown.cgstRate,
            cgstAmount: gstBreakdown.cgstAmount,
            sgstRate: gstBreakdown.sgstRate,
            sgstAmount: gstBreakdown.sgstAmount,
            igstRate: gstBreakdown.igstRate,
            igstAmount: gstBreakdown.igstAmount,
            totalGst: gstBreakdown.totalGst,
            isInterState: gstBreakdown.isInterState,
            // Totals
            netTotalAmount,
            grandTotal: gstBreakdown.grandTotal,
            appliedAt: new Date().toISOString(),
          },
        },
      });

      // C. Increment Coupon Usage Count if coupon was applied
      if (appliedCoupon) {
        await tx.coupon.update({
          where: { id: appliedCoupon.id },
          data: { used_count: { increment: 1 } },
        });
      }

      // D. Record Booking Status History
      await tx.bookingStatusHistory.create({
        data: {
          booking_id: createdBooking.id,
          from_status: "none",
          to_status: "pending",
          changed_by_user_id: customerId || null,
          changed_by_role: customerId ? "customer" : "guest",
          reason: `Initial booking submission under ${selectedPlan.name}${appliedCoupon ? ` (Coupon: ${appliedCoupon.code} applied)` : ""}`,
        },
      });

      return createdBooking;
    }, { timeout: 15000, maxWait: 10000 });

    // Asynchronous notification dispatch (errors caught so user flow is uninterrupted)
    if (!input.skipInitialNotification) {
      notifyBookingConfirmed({
        customerId: result.customer_id ?? customerId ?? undefined,
        customerName: result.full_name || "Valued Customer",
        customerEmail: result.email || null,
        customerPhone: result.phone || "",
        bookingCode: result.booking_code || "PR-PENDING",
        carName: result.car_name || "Vehicle",
        startDate: result.start_date,
        endDate: result.end_date,
        totalAmount: Number(result.total_amount || 0),
        pickupLocation: result.pickup_location,
        bookingStatus: result.status,
        paymentStatus: result.status === "confirmed" ? "captured" : "pending",
      }).catch((e) => console.error("[Notification:BookingConfirmed] Failed to dispatch:", e));
    }

    recordForensicEvent({
      category: "BOOKING",
      action: "BOOKING_CREATED",
      actorType: customerId ? "customer" : "admin",
      actorId: customerId ?? null,
      actorLabel: phone,
      entity: "Booking",
      entityId: result.id,
      bookingCode: result.booking_code,
      amount: netTotalAmount,
      summary: `Reservation ${result.booking_code} created on ${resolvedClientPlatform} for ₹${netTotalAmount}${appliedCoupon ? ` (Coupon ${appliedCoupon.code})` : ""}`,
    });

    return {
      success: true,
      booking: result,
      statusCode: 201,
    };
  } catch (err: any) {
    recordForensicEvent({
      category: "ERROR",
      action: "BOOKING_CREATE_FAILED",
      severity: "critical",
      actorType: customerId ? "customer" : "system",
      actorId: customerId ?? null,
      actorLabel: phone,
      entity: "Car",
      entityId: carId,
      summary: `Booking create failed for car #${carId}: ${err?.message || "Unknown error"}`,
    });
    if (idempotencyKey && (err.code === "P2002" || err.message?.includes("idempotency_key"))) {
      const existing = await prisma.booking.findUnique({
        where: { idempotency_key: idempotencyKey },
        include: { price_snapshot: true, car: true, location: true, rental_plan: true },
      });
      if (existing) {
        return {
          success: true,
          booking: existing,
          statusCode: 200,
        };
      }
    }

    const isCouponConflict = err.message?.includes("COUPON_LIMIT_EXCEEDED");
    const isCouponError = typeof err.message === "string" && err.message.startsWith("COUPON_");
    let userError = err.message || "Failed to create booking";
    if (isCouponError) {
      userError = err.message.replace(/^COUPON_[A-Z_]+:\s*/, "");
    }
    const isConflict = err.message?.includes("already reserved") || err.message?.includes("unavailable") || isCouponConflict;
    return {
      success: false,
      error: userError,
      statusCode: isConflict ? 409 : isCouponError ? 400 : 500,
    };
  }
}

export async function getCustomerBookings(customerId: number, limit = 50, skip = 0) {
  return await prisma.booking.findMany({
    where: {
      customer_id: customerId,
      deleted_at: null,
    },
    include: {
      car: true,
      location: true,
      rental_plan: true,
      price_snapshot: true,
      status_history: { orderBy: { created_at: "desc" } },
      payments: true,
    },
    orderBy: { created_at: "desc" },
    take: limit,
    skip,
  });
}

export async function getCustomerPaymentsPaginated(
  customerId: number,
  page = 1,
  limit = 20
) {
  const safeLimit = Math.min(50, Math.max(1, Math.floor(limit) || 20));
  const safePage = Math.max(1, Math.floor(page) || 1);
  const skip = (safePage - 1) * safeLimit;
  const where = {
    booking: {
      customer_id: customerId,
      deleted_at: null,
    },
  };

  const [payments, totalCount] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: {
        booking: {
          include: {
            car: true,
            location: true,
            rental_plan: true,
          },
        },
      },
      orderBy: { created_at: "desc" },
      take: safeLimit,
      skip,
    }),
    typeof prisma.payment.count === "function"
      ? prisma.payment.count({ where })
      : Promise.resolve(0),
  ]);

  const effectiveTotal = Math.max(totalCount, skip + payments.length);
  const totalPages = Math.max(1, Math.ceil(effectiveTotal / safeLimit));

  return {
    payments,
    pagination: {
      page: safePage,
      limit: safeLimit,
      totalCount: effectiveTotal,
      totalPages,
    },
  };
}

export async function getCustomerPayments(customerId: number, limit = 50, skip = 0) {
  return await prisma.payment.findMany({
    where: {
      booking: {
        customer_id: customerId,
        deleted_at: null,
      },
    },
    include: {
      booking: {
        include: {
          car: true,
          location: true,
          rental_plan: true,
        },
      },
    },
    orderBy: { created_at: "desc" },
    take: limit,
    skip,
  });
}

export async function getCustomerPortalStats(customerId: number) {
  const [totalTrips, activeBookings, verifiedDoc] = await Promise.all([
    prisma.booking.count({
      where: {
        customer_id: customerId,
        deleted_at: null,
      },
    }),
    prisma.booking.count({
      where: {
        customer_id: customerId,
        deleted_at: null,
        status: { in: ["pending", "confirmed", "active"] },
      },
    }),
    prisma.identityDocument.findFirst({
      where: {
        customer_id: customerId,
        type: { in: ["driving_license_front", "driving_license_back"] },
        status: "verified",
        deleted_at: null,
      },
    }),
  ]);

  return {
    totalTrips,
    activeBookings,
    hasVerifiedDL: !!verifiedDoc,
  };
}

export async function getCustomerUnpaidBookings(customerId: number, limit = 20, skip = 0) {
  const bookings = await prisma.booking.findMany({
    where: {
      customer_id: customerId,
      deleted_at: null,
      status: { in: ["pending", "confirmed", "active", "completed"] },
    },
    include: {
      car: {
        include: {
          category: true,
          location: true,
        },
      },
      location: true,
      rental_plan: true,
      price_snapshot: true,
      payments: true,
    },
    orderBy: { created_at: "desc" },
    take: limit,
    skip,
  });

  const mapped = bookings.map((b) => {
    const paymentSummary = computeBookingPaymentSummary(b.payments || [], b.total_amount);

    return {
      ...b,
      totalPaid: paymentSummary.netPaid,
      isPaid: paymentSummary.isFullyPaid,
      outstandingBalance: paymentSummary.outstandingBalance,
      paymentSummary,
    };
  });

  return mapped;
}

/**
 * Computes true lifetime outstanding balance across ALL non-deleted open/completed bookings
 * with positive balance due for a customer without any pagination/take limit truncation.
 */
export async function getCustomerOutstandingSummary(customerId: number) {
  const bookings = await prisma.booking.findMany({
    where: {
      customer_id: customerId,
      deleted_at: null,
      status: { in: ["pending", "confirmed", "active", "completed"] },
    },
    select: {
      id: true,
      total_amount: true,
      payments: {
        select: {
          id: true,
          amount: true,
          status: true,
          payment_method: true,
          gateway: true,
          metadata: true,
          transaction_ref: true,
          created_at: true,
        },
      },
    },
  });

  let totalOutstandingBalance = 0;
  let unpaidCount = 0;

  for (const b of bookings) {
    const summary = computeBookingPaymentSummary(b.payments || [], b.total_amount);
    if (!summary.isFullyPaid && summary.outstandingBalance > 0.01) {
      totalOutstandingBalance = roundCurrency(
        totalOutstandingBalance + summary.outstandingBalance
      );
      unpaidCount += 1;
    }
  }

  return {
    totalOutstandingBalance,
    unpaidCount,
  };
}

/**
 * Fetches paginated unpaid (pending/confirmed with positive outstanding balance) bookings
 * AND exact lifetime outstanding totals without N+1 queries or hardcoded 200-row truncation.
 */
export async function getCustomerUnpaidBookingsPaginated(
  customerId: number,
  page = 1,
  limit = 10
) {
  const safeLimit = Math.min(50, Math.max(1, Math.floor(limit) || 10));
  const safePage = Math.max(1, Math.floor(page) || 1);
  const skip = (safePage - 1) * safeLimit;

  // Query 1: Lightweight scan of all open/completed candidate bookings to compute accurate lifetime totals & ordered unpaid IDs
  const candidateBookings = await prisma.booking.findMany({
    where: {
      customer_id: customerId,
      deleted_at: null,
      status: { in: ["pending", "confirmed", "active", "completed"] },
    },
    select: {
      id: true,
      total_amount: true,
      created_at: true,
      payments: {
        select: {
          id: true,
          amount: true,
          status: true,
          payment_method: true,
          gateway: true,
          metadata: true,
          transaction_ref: true,
          created_at: true,
        },
      },
    },
    orderBy: { created_at: "desc" },
  });

  let totalOutstandingBalance = 0;
  const unpaidSummariesById = new Map<
    number,
    {
      totalPaid: number;
      isPaid: boolean;
      outstandingBalance: number;
      paymentSummary: ReturnType<typeof computeBookingPaymentSummary>;
      hasPendingUtrVerification: boolean;
      pendingUtrRef: string | null;
    }
  >();
  const unpaidIds: number[] = [];

  for (const b of candidateBookings) {
    const paymentSummary = computeBookingPaymentSummary(b.payments || [], b.total_amount);
    if (!paymentSummary.isFullyPaid && paymentSummary.outstandingBalance > 0.01) {
      totalOutstandingBalance = roundCurrency(
        totalOutstandingBalance + paymentSummary.outstandingBalance
      );
      unpaidIds.push(b.id);
      const pendingUtr = (b.payments || []).find(
        (p) => p.status === "pending_verification" && p.payment_method !== "refund"
      );
      unpaidSummariesById.set(b.id, {
        totalPaid: paymentSummary.netPaid,
        isPaid: paymentSummary.isFullyPaid,
        outstandingBalance: paymentSummary.outstandingBalance,
        paymentSummary,
        hasPendingUtrVerification: Boolean(pendingUtr),
        pendingUtrRef: pendingUtr?.transaction_ref || null,
      });
    }
  }

  const totalCount = unpaidIds.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / safeLimit));
  const pageIds = unpaidIds.slice(skip, skip + safeLimit);

  if (pageIds.length === 0) {
    return {
      unpaidBookings: [],
      pagination: {
        page: safePage,
        limit: safeLimit,
        totalCount,
        totalPages,
      },
      totalOutstandingBalance,
      unpaidCount: totalCount,
    };
  }

  // Query 2: Single batched fetch of full booking details only for the current page IDs (zero N+1)
  const pageRows = await prisma.booking.findMany({
    where: {
      id: { in: pageIds },
    },
    include: {
      car: {
        include: {
          category: true,
          location: true,
        },
      },
      location: true,
      rental_plan: true,
      price_snapshot: true,
      payments: true,
    },
    orderBy: { created_at: "desc" },
  });

  const orderIndex = new Map<number, number>(pageIds.map((id, idx) => [id, idx]));
  pageRows.sort((a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0));

  const unpaidBookings = pageRows.map((b) => {
    const computed =
      unpaidSummariesById.get(b.id) ||
      (() => {
        const paymentSummary = computeBookingPaymentSummary(b.payments || [], b.total_amount);
        const pendingUtr = (b.payments || []).find(
          (p) => p.status === "pending_verification" && p.payment_method !== "refund"
        );
        return {
          totalPaid: paymentSummary.netPaid,
          isPaid: paymentSummary.isFullyPaid,
          outstandingBalance: paymentSummary.outstandingBalance,
          paymentSummary,
          hasPendingUtrVerification: Boolean(pendingUtr),
          pendingUtrRef: pendingUtr?.transaction_ref || null,
        };
      })();

    return {
      ...b,
      ...computed,
    };
  });

  return {
    unpaidBookings,
    pagination: {
      page: safePage,
      limit: safeLimit,
      totalCount,
      totalPages,
    },
    totalOutstandingBalance,
    unpaidCount: totalCount,
  };
}

export interface ValidateCouponContext {
  customerId?: number | null;
  phone?: string;
  platform?: "web" | "android" | "ios" | string;
}

export interface ValidateCouponResult {
  valid: boolean;
  error?: string;
  coupon?: {
    id: number;
    code: string;
    description: string | null;
    discount_type: string;
    discount_value: number;
    min_booking_amount: number;
    max_discount_amount: number | null;
    applicable_platforms?: string;
    show_in_slider?: boolean;
    new_users_only?: boolean;
    per_user_limit?: number | null;
  };
  discountAmount?: number;
  discountType?: string;
  discountValue?: number;
  netPayableAmount?: number;
}

export interface CancelBookingResult {
  success: boolean;
  error?: string;
  statusCode?: number;
  refundAmount?: number;
  penaltyAmount?: number;
  refundPolicyTier?: string;
  refundGatewayRef?: string;
}

/**
 * cancelBookingForCustomer
 *
 * Safely cancels a booking on behalf of the customer:
 * - Only allows cancellation of `pending` or `confirmed` bookings.
 * - Active, completed, or already-cancelled bookings cannot be self-cancelled.
 * - Enforces tiered refund policy:
 *   • > 24 hours before pickup: 100% rental refund + 100% security deposit
 *   • 12 - 24 hours before pickup: 50% rental refund + 100% security deposit
 *   • < 12 hours before pickup: 0% rental refund + 100% security deposit
 * - Executes real Razorpay refund API call via `createRazorpayRefund`.
 * - Records cancellation in `tbl_cancellations` and refund transaction in `tbl_payments`.
 * - Records the status transition in `tbl_booking_status_history`.
 */
export async function cancelBookingForCustomer(
  bookingId: number,
  customerId: number,
  reason?: string
): Promise<CancelBookingResult> {
  const cleanReason = reason?.trim() || "Customer self-cancelled via account portal.";

  // Phase 1: Lock booking row, evaluate tiered refund policy, allocate across captured payments,
  // and commit durable "pending" refund lock(s) BEFORE calling external gateway.
  const reservation = await prisma.$transaction(async (tx) => {
    // Fail-closed (WS1): booking row lock is mandatory.
    await lockBookingForUpdate(tx, bookingId);

    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        customer_id: true,
        status: true,
        booking_code: true,
        full_name: true,
        email: true,
        phone: true,
        car_name: true,
        start_date: true,
        total_amount: true,
        security_deposit: true,
        coupon_id: true,
        deleted_at: true,
        payments: {
          orderBy: { created_at: "asc" },
        },
      },
    });

    if (!booking || booking.deleted_at) {
      return { error: "Booking not found.", statusCode: 404 as const };
    }

    if (booking.customer_id !== customerId) {
      return {
        error: "You are not authorised to cancel this booking.",
        statusCode: 403 as const,
      };
    }

    const cancellableStatuses = ["pending", "confirmed"];
    if (!cancellableStatuses.includes(booking.status)) {
      return {
        error:
          booking.status === "active"
            ? "Your trip is already underway and cannot be self-cancelled. Please contact support."
            : booking.status === "cancelled"
              ? "This reservation has already been cancelled."
              : "This reservation cannot be cancelled at its current stage. Please contact support.",
        statusCode: 422 as const,
      };
    }

    const allPayments = booking.payments || [];
    const inFlightCancelRefund = allPayments.some(
      (p) => p.payment_method === "refund" && p.status === "pending"
    );
    if (inFlightCancelRefund) {
      return {
        error: "A refund is already being processed for this reservation.",
        statusCode: 409 as const,
      };
    }

    const now = new Date();
    const pickupTime = new Date(booking.start_date);
    const hoursUntilPickup = (pickupTime.getTime() - now.getTime()) / (1000 * 60 * 60);

    const summary = computeBookingPaymentSummary(allPayments, booking.total_amount);
    const totalPaid = summary.netPaid;

    let refundAmount = 0;
    let penaltyAmount = 0;
    let refundPolicyTier = "no_payment_captured";

    if (totalPaid > 0) {
      const bookingTotal = Math.max(totalPaid, Number(booking.total_amount || 0));
      const deposit = Math.min(Number(booking.security_deposit || 0), bookingTotal);
      const rentalChargeTotal = Math.max(0, roundCurrency(bookingTotal - deposit));
      // Attribute payments proportionally across rental-first vs deposit for fair partial-advance forfeiture
      const rentalPaidPortion = Math.min(totalPaid, rentalChargeTotal);
      const depositPaidPortion = Math.max(0, roundCurrency(totalPaid - rentalPaidPortion));

      if (hoursUntilPickup >= 24) {
        refundAmount = totalPaid;
        penaltyAmount = 0;
        refundPolicyTier = "100% full refund (>24h)";
      } else if (hoursUntilPickup >= 12) {
        const rentalRefund = roundCurrency(rentalPaidPortion * 0.5);
        refundAmount = roundCurrency(rentalRefund + depositPaidPortion);
        penaltyAmount = Math.max(0, roundCurrency(totalPaid - refundAmount));
        refundPolicyTier = "50% cancellation fee (12-24h)";
      } else {
        refundAmount = Math.min(totalPaid, depositPaidPortion);
        penaltyAmount = Math.max(0, roundCurrency(totalPaid - refundAmount));
        refundPolicyTier = "100% cancellation fee on rental (<12h), remaining deposit refunded";
      }

      // Never refund more than current unencumbered refundable balance
      refundAmount = Math.min(refundAmount, summary.remainingRefundableBalance);
    }

    // Zero-refund path: complete cancellation atomically inside Phase 1
    if (refundAmount <= 0) {
      await tx.booking.update({
        where: { id: bookingId },
        data: { status: "cancelled" },
      });

      if (booking.coupon_id) {
        await tx.coupon.updateMany({
          where: { id: booking.coupon_id, used_count: { gt: 0 } },
          data: { used_count: { decrement: 1 } },
        });
      }

      await tx.cancellation.upsert({
        where: { booking_id: bookingId },
        create: {
          booking_id: bookingId,
          reason: cleanReason,
          cancelled_by: "customer",
          refund_amount: 0,
          penalty_amount: penaltyAmount,
          processed_at: new Date(),
        },
        update: {
          reason: cleanReason,
          cancelled_by: "customer",
          refund_amount: 0,
          penalty_amount: penaltyAmount,
          processed_at: new Date(),
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          booking_id: bookingId,
          from_status: booking.status,
          to_status: "cancelled",
          changed_by_role: "customer",
          changed_by_user_id: customerId,
          reason: `Cancelled (${refundPolicyTier}). No refundable payment recorded.`,
        },
      });

      return {
        error: null as null,
        completedWithoutGateway: true as const,
        booking,
        refundAmount: 0,
        penaltyAmount,
        refundPolicyTier,
        hoursUntilPickup,
        reservedChunks: [] as Array<{
          lockPaymentId: number;
          internalRefundRef: string;
          attemptRef: string;
          capturedPaymentId: number;
          originalPaymentRef: string;
          amount: number;
        }>,
      };
    }

    // Allocate across captured payments & create durable "pending" refund lock rows
    const allocationResult = allocateRefundAcrossCapturedPayments(allPayments, refundAmount);
    if (!allocationResult.ok) {
      return { error: allocationResult.error, statusCode: 400 as const };
    }

    const reservedChunks: Array<{
      lockPaymentId: number;
      internalRefundRef: string;
      attemptRef: string;
      capturedPaymentId: number;
      originalPaymentRef: string;
      gateway: string;
      isRazorpayGateway: boolean;
      amount: number;
    }> = [];

    const ts = Date.now();
    for (let i = 0; i < allocationResult.allocations.length; i++) {
      const chunk = allocationResult.allocations[i];
      const ref = chunk.originalPaymentRef.trim();
      const gw = (chunk.gateway || "razorpay").trim().toLowerCase();
      const isRazorpayGateway =
        gw === "razorpay" &&
        ref.startsWith("pay_") &&
        !ref.startsWith("pay_sim_") &&
        !ref.startsWith("pay_test_");
      const internalRefundRef = isRazorpayGateway
        ? `rfnd_cust_${bookingId}_${i}_${ts}_${Math.random().toString(36).slice(2, 7)}`
        : `RFND_OFF_C_${ts}_${chunk.capturedPaymentId}_${i}`;
      const attemptRef = internalRefundRef;
      const offlineGateway = gw === "cash" || gw === "admin_pos" || gw === "upi" ? gw : "offline";

      const lockRow = await tx.payment.create({
        data: {
          booking_id: bookingId,
          amount: chunk.amount,
          currency: chunk.currency || "INR",
          status: isRazorpayGateway ? "pending" : "pending",
          gateway: isRazorpayGateway ? "razorpay" : offlineGateway,
          transaction_ref: internalRefundRef,
          payment_method: "refund",
          metadata: {
            internalRefundRef,
            refundAttemptRef: attemptRef,
            refundAttemptRefs: [attemptRef],
            refundRetryCount: 0,
            initiated_by: "customer_cancellation",
            refund_mode: isRazorpayGateway ? "razorpay" : "offline",
            customer_id: customerId,
            refundPolicyTier,
            original_payment_id: chunk.capturedPaymentId,
            original_payment_ref: ref,
            originalPaymentRef: ref,
            hoursUntilPickup: Math.round(hoursUntilPickup * 10) / 10,
            penaltyAmount,
            lock_created_at: new Date().toISOString(),
          },
        },
      });

      reservedChunks.push({
        lockPaymentId: lockRow.id,
        internalRefundRef,
        attemptRef,
        capturedPaymentId: chunk.capturedPaymentId,
        originalPaymentRef: ref,
        gateway: isRazorpayGateway ? "razorpay" : offlineGateway,
        isRazorpayGateway,
        amount: chunk.amount,
      });
    }

    return {
      error: null as null,
      completedWithoutGateway: false as const,
      booking,
      refundAmount,
      penaltyAmount,
      refundPolicyTier,
      hoursUntilPickup,
      reservedChunks,
    };
  });

  if (reservation.error !== null) {
    return {
      success: false,
      error: reservation.error,
      statusCode: reservation.statusCode,
    };
  }

  const {
    booking,
    refundAmount,
    penaltyAmount,
    refundPolicyTier,
    reservedChunks,
    completedWithoutGateway,
  } = reservation;

  let refundGatewayRef: string | undefined;

  if (!completedWithoutGateway && reservedChunks.length > 0) {
    // Phase 2: Execute external Razorpay refund calls OUTSIDE DB lock (offline chunks queued cleanly)
    const outcomes: Array<{
      chunk: (typeof reservedChunks)[number];
      ok: boolean;
      gatewayRefund?: Awaited<ReturnType<typeof createRazorpayRefund>>;
      offlineQueued?: boolean;
      errorMessage?: string;
    }> = [];

    for (const chunk of reservedChunks) {
      if (!chunk.isRazorpayGateway) {
        // Offline / Cash / POS / UPI collections cannot hit Razorpay API; queue as pending Finance payout
        outcomes.push({ chunk, ok: true, offlineQueued: true });
        continue;
      }
      try {
        const gatewayRefund = await createRazorpayRefund({
          paymentId: chunk.originalPaymentRef,
          amountInRupees: chunk.amount,
          notes: {
            bookingCode: booking.booking_code,
            bookingId: String(booking.id),
            internalRefundRef: chunk.internalRefundRef,
            refundAttemptRef: chunk.attemptRef,
            originalPaymentRef: chunk.originalPaymentRef,
            reason: cleanReason,
            tier: refundPolicyTier,
          },
        });
        outcomes.push({ chunk, ok: true, gatewayRefund });
      } catch (gatewayErr: any) {
        console.error("[Refund:GatewayError] Razorpay refund failed:", gatewayErr);
        outcomes.push({
          chunk,
          ok: false,
          errorMessage: gatewayErr?.message || "Unknown error from payment gateway",
        });
      }
    }

    const anyFailed = outcomes.some((o) => !o.ok);
    const anySucceeded = outcomes.some((o) => o.ok);

    // Phase 3: Reconcile gateway results under booking lock
    await prisma.$transaction(async (tx) => {
      await lockBookingForUpdate(tx, bookingId);
      let processedSum = 0;
      let pendingSum = 0;

      for (const outcome of outcomes) {
        const currentLock = await tx.payment.findUnique({
          where: { id: outcome.chunk.lockPaymentId },
        });

        if (currentLock?.status === "refunded") {
          processedSum = roundCurrency(processedSum + Number(currentLock.amount || outcome.chunk.amount));
          continue;
        }

        if (!outcome.ok) {
          await tx.payment.update({
            where: { id: outcome.chunk.lockPaymentId },
            data: {
              status: "failed",
              metadata: {
                ...(currentLock?.metadata && typeof currentLock.metadata === "object"
                  ? (currentLock.metadata as object)
                  : {}),
                failed_error: outcome.errorMessage,
                failed_at: new Date().toISOString(),
              },
            },
          });
          continue;
        }

        if (outcome.offlineQueued) {
          pendingSum = roundCurrency(pendingSum + outcome.chunk.amount);
          await tx.payment.update({
            where: { id: outcome.chunk.lockPaymentId },
            data: {
              status: "pending",
              metadata: {
                ...(currentLock?.metadata && typeof currentLock.metadata === "object"
                  ? (currentLock.metadata as object)
                  : {}),
                offline_payout_queued_at: new Date().toISOString(),
                initiated_at: new Date().toISOString(),
              },
            },
          });
          continue;
        }

        if (!outcome.gatewayRefund) continue;

        const gw = outcome.gatewayRefund;
        if (gw.mappedStatus === "refunded") {
          processedSum = roundCurrency(processedSum + outcome.chunk.amount);
        } else if (gw.mappedStatus === "pending") {
          pendingSum = roundCurrency(pendingSum + outcome.chunk.amount);
        }

        const existingSameRef = await tx.payment.findUnique({
          where: { transaction_ref: gw.id },
        });
        if (existingSameRef && existingSameRef.id !== outcome.chunk.lockPaymentId) {
          await tx.payment.delete({ where: { id: outcome.chunk.lockPaymentId } }).catch(() => null);
          continue;
        }

        await tx.payment.update({
          where: { id: outcome.chunk.lockPaymentId },
          data: {
            status: gw.mappedStatus,
            transaction_ref: gw.id,
            metadata: {
              ...(currentLock?.metadata && typeof currentLock.metadata === "object"
                ? (currentLock.metadata as object)
                : {}),
              gatewayRefundId: gw.id,
              gateway_refund_status: gw.status,
              needs_investigation: gw.needsInvestigation,
              ...(gw.mappedStatus === "refunded"
                ? { refunded_at: new Date().toISOString() }
                : { initiated_at: new Date().toISOString() }),
            },
          },
        });
      }

      if (!anyFailed || anySucceeded) {
        await tx.booking.update({
          where: { id: bookingId },
          data: { status: "cancelled" },
        });

        if (booking.coupon_id) {
          await tx.coupon.updateMany({
            where: { id: booking.coupon_id, used_count: { gt: 0 } },
            data: { used_count: { decrement: 1 } },
          });
        }

        await tx.cancellation.upsert({
          where: { booking_id: bookingId },
          create: {
            booking_id: bookingId,
            reason: cleanReason,
            cancelled_by: "customer",
            refund_amount: roundCurrency(processedSum + pendingSum),
            penalty_amount: penaltyAmount,
            processed_at: pendingSum === 0 && !anyFailed ? new Date() : null,
          },
          update: {
            reason: cleanReason,
            cancelled_by: "customer",
            refund_amount: roundCurrency(processedSum + pendingSum),
            penalty_amount: penaltyAmount,
            processed_at: pendingSum === 0 && !anyFailed ? new Date() : null,
          },
        });

        const refs = outcomes
          .filter((o) => o.ok)
          .map((o) => o.gatewayRefund?.id || o.chunk.internalRefundRef)
          .join(", ");

        await tx.bookingStatusHistory.create({
          data: {
            booking_id: bookingId,
            from_status: booking.status,
            to_status: "cancelled",
            changed_by_role: "customer",
            changed_by_user_id: customerId,
            reason: anyFailed
              ? `Cancelled (${refundPolicyTier}). Partial refund processed/initiated (${refs}); remaining chunk requires manual finance payout.`
              : `Cancelled (${refundPolicyTier}). Refund of ₹${roundCurrency(processedSum + pendingSum).toLocaleString("en-IN")} ${
                  pendingSum > 0 ? "initiated (pending settlement/payout)" : "processed"
                } via ${refs}. Cancellation penalty: ₹${penaltyAmount}.`,
          },
        });
      }
    });

    if (anyFailed && !anySucceeded) {
      const firstErr = outcomes.find((o) => !o.ok)?.errorMessage || "Unknown error";
      return {
        success: false,
        error: `Payment refund failed at payment gateway: ${firstErr}. Please contact support.`,
        statusCode: 502,
      };
    }

    refundGatewayRef = outcomes
      .filter((o) => o.ok)
      .map((o) => o.gatewayRefund?.id || o.chunk.internalRefundRef)
      .join(", ");
  }

  // Phase 4: Dispatch notification only after successful cancellation commit
  notifyBookingCancelled({
    customerId: booking.customer_id ?? undefined,
    customerName: booking.full_name || "Valued Customer",
    customerEmail: booking.email || null,
    customerPhone: booking.phone || "",
    bookingCode: booking.booking_code || "PR-CANCELLED",
    carName: booking.car_name || "Vehicle",
  }).catch((e) => console.error("[Notification:BookingCancelled] Failed to dispatch:", e));

  return {
    success: true,
    refundAmount,
    penaltyAmount,
    refundPolicyTier,
    refundGatewayRef,
  };
}

export async function validateCoupon(
  code: string,
  bookingAmount: number,
  context?: ValidateCouponContext
): Promise<ValidateCouponResult> {
  if (!code || !code.trim()) {
    return { valid: false, error: "Coupon code is required." };
  }

  const coupon = await prisma.coupon.findUnique({
    where: { code: code.trim().toUpperCase() },
  });

  if (!coupon || !coupon.is_active || coupon.deleted_at) {
    return { valid: false, error: "Invalid, expired, or inactive coupon code." };
  }

  const now = new Date();
  if (coupon.valid_from && now < coupon.valid_from) {
    return { valid: false, error: "This promo coupon is not yet active." };
  }

  const couponData = coupon as any;

  if (coupon.valid_until && now > coupon.valid_until) {
    return { valid: false, error: "This promo coupon has expired." };
  }

  // 1. Platform eligibility check
  const rawPlatforms = couponData.applicable_platforms || "web,android,ios";
  const allowedPlatforms = rawPlatforms.split(",").map((p: string) => p.trim().toLowerCase());
  const clientPlatform = (context?.platform || "web").trim().toLowerCase();
  if (!allowedPlatforms.includes(clientPlatform)) {
    const isMobileOnly = !allowedPlatforms.includes("web") && (allowedPlatforms.includes("android") || allowedPlatforms.includes("ios"));
    if (isMobileOnly) {
      return { valid: false, error: "This coupon is exclusively valid on the PrimeRides Mobile App (Android & iOS). Download our app to redeem." };
    }
    const platformName = clientPlatform === "android" ? "Android App" : clientPlatform === "ios" ? "iOS App" : "Website";
    return { valid: false, error: `This promo coupon is not valid on ${platformName}.` };
  }

  // 2. Global platform redemption limit
  if (coupon.usage_limit && coupon.used_count >= coupon.usage_limit) {
    return { valid: false, error: "This promo coupon has reached its maximum redemption limit." };
  }

  const normalizedPhoneCandidates = context?.phone
    ? getPhoneOrEmailCandidates(context.phone).phoneCandidates
    : [];

  // 3. New users only check
  if (couponData.new_users_only && (context?.customerId || normalizedPhoneCandidates.length > 0)) {
    const priorCount = await prisma.booking.count({
      where: {
        OR: [
          ...(context?.customerId ? [{ customer_id: context.customerId }] : []),
          ...(normalizedPhoneCandidates.length > 0 ? [{ phone: { in: normalizedPhoneCandidates } }] : []),
        ],
        status: { notIn: ["cancelled", "expired"] },
      },
    });
    if (priorCount > 0) {
      return { valid: false, error: "This promo coupon is exclusively reserved for first-time customers on their first booking." };
    }
  }

  // 4. Per-user limit check
  if (couponData.per_user_limit && (context?.customerId || normalizedPhoneCandidates.length > 0)) {
    const userCount = await prisma.booking.count({
      where: {
        coupon_id: coupon.id,
        OR: [
          ...(context?.customerId ? [{ customer_id: context.customerId }] : []),
          ...(normalizedPhoneCandidates.length > 0 ? [{ phone: { in: normalizedPhoneCandidates } }] : []),
        ],
        status: { notIn: ["cancelled", "expired"] },
      },
    });
    if (userCount >= couponData.per_user_limit) {
      return {
        valid: false,
        error: `You have already redeemed this coupon the maximum allowed times (${couponData.per_user_limit}).`,
      };
    }
  }

  const minAmt = Number(coupon.min_booking_amount || 0);
  if (bookingAmount < minAmt) {
    return {
      valid: false,
      error: `Minimum booking value of ₹${minAmt.toLocaleString("en-IN")} required to apply this coupon.`,
    };
  }

  let discount = 0;
  const val = Number(coupon.discount_value);
  if (coupon.discount_type === "percentage") {
    discount = Math.round((bookingAmount * val) / 100);
    const maxCap = coupon.max_discount_amount ? Number(coupon.max_discount_amount) : null;
    if (maxCap && discount > maxCap) {
      discount = maxCap;
    }
  } else {
    discount = Math.min(val, bookingAmount);
  }

  const netPayable = Math.max(0, bookingAmount - discount);

  return {
    valid: true,
    coupon: {
      id: coupon.id,
      code: coupon.code,
      description: coupon.description,
      discount_type: coupon.discount_type,
      discount_value: val,
      min_booking_amount: minAmt,
      max_discount_amount: coupon.max_discount_amount ? Number(coupon.max_discount_amount) : null,
      applicable_platforms: couponData.applicable_platforms,
      show_in_slider: couponData.show_in_slider,
      new_users_only: couponData.new_users_only,
      per_user_limit: couponData.per_user_limit,
    },
    discountAmount: discount,
    discountType: coupon.discount_type,
    discountValue: val,
    netPayableAmount: netPayable,
  };
}

export interface ExtendBookingParams {
  bookingId: number;
  newEndDate: string | Date;
  customerId?: number;
  adminActor?: { id: number; name: string };
  reason?: string;
}

export async function extendBookingSafe(params: ExtendBookingParams) {
  const { bookingId, newEndDate: newEndDateInput, customerId, adminActor, reason } = params;

  const targetDate = new Date(newEndDateInput);
  if (isNaN(targetDate.getTime())) {
    return { success: false, error: "Invalid new return date format.", statusCode: 400 };
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      car: true,
      rental_plan: true,
      price_snapshot: true,
      customer: true,
    },
  });

  if (!booking || booking.deleted_at) {
    return { success: false, error: "Booking not found.", statusCode: 404 };
  }

  // Authorization check: If customerId is provided, enforce ownership
  if (customerId && booking.customer_id !== customerId) {
    return { success: false, error: "Unauthorized. You cannot extend another customer's booking.", statusCode: 403 };
  }

  // State guard: Can only extend active or confirmed trips
  if (booking.status !== "active" && booking.status !== "confirmed") {
    return {
      success: false,
      error: `Cannot extend booking with status "${booking.status}". Only active or confirmed rentals can be extended.`,
      statusCode: 400,
    };
  }

  const currentEndDate = new Date(booking.end_date);
  if (targetDate.getTime() <= currentEndDate.getTime()) {
    return {
      success: false,
      error: `New return date must be strictly after the current scheduled return date (${formatIstDateTime(currentEndDate)}).`,
      statusCode: 400,
    };
  }

  const siteSettings = await getSiteSettingsAsync().catch(() => getSiteSettings());
  const configuredGstRate =
    typeof siteSettings.gstRatePercentage === "number" ? siteSettings.gstRatePercentage : 18;
  const globalChauffeurRate = resolveEffectiveChauffeurRate(
    null,
    siteSettings.defaultChauffeurRatePerDay
  );

  // Concurrency-safe extension transaction
  try {
    const result = await prisma.$transaction(
      async (tx) => {
        // 0. Lock the booking itself first so concurrent extensions cannot double-charge
        await lockBookingForUpdate(tx, bookingId);
        const freshBooking = await tx.booking.findUnique({
          where: { id: bookingId },
          include: {
            car: true,
            rental_plan: true,
            price_snapshot: true,
          },
        });
        if (!freshBooking || freshBooking.deleted_at) {
          throw new Error("Booking not found.");
        }
        if (freshBooking.status !== "active" && freshBooking.status !== "confirmed") {
          throw new Error(`Cannot extend booking with status "${freshBooking.status}".`);
        }

        const freshEndDate = new Date(freshBooking.end_date);
        if (targetDate.getTime() <= freshEndDate.getTime()) {
          throw Object.assign(
            new Error(`New return date must be strictly after ${formatIstDateTime(freshEndDate)}.`),
            { statusCode: 400 }
          );
        }

        // 1. Lock vehicle row to prevent concurrent booking race conditions
        const [lockedCar]: any[] = await tx.$queryRaw`
          SELECT id, fleet_count, name, is_available, deleted_at, chauffeur_rate_per_day 
          FROM tbl_cars 
          WHERE id = ${freshBooking.car_id} 
          FOR UPDATE
        `;

        if (!lockedCar || lockedCar.deleted_at) {
          throw new Error("Vehicle associated with this booking is no longer available.");
        }

        // 2. Count overlapping bookings during the extension window (freshEndDate to targetDate)
        const overlappingCount = await tx.booking.count({
          where: {
            car_id: freshBooking.car_id,
            id: { not: freshBooking.id },
            deleted_at: null,
            status: { in: ["pending", "confirmed", "active"] },
            AND: [
              { start_date: { lt: targetDate } },
              { end_date: { gt: freshEndDate } },
            ],
          },
        });

        const totalFleet = lockedCar.fleet_count || 1;
        if (overlappingCount >= totalFleet) {
          const err: any = new Error(
            `Vehicle ${lockedCar.name} is reserved for another customer immediately following your current return slot. Extension cannot be accommodated.`
          );
          err.statusCode = 409;
          throw err;
        }

        // 3. Compute extension charges using configured CMS GST & chauffeur rate
        const extensionDurationMs = targetDate.getTime() - freshEndDate.getTime();
        const additionalDays = Math.max(1, Math.ceil(extensionDurationMs / (24 * 60 * 60 * 1000)));

        const planDurationDays = Math.max(1, Number(freshBooking.rental_plan?.duration_days || 1));
        const proratedPlanDailyRate =
          freshBooking.rental_plan?.price
            ? roundCurrency(Number(freshBooking.rental_plan.price) / planDurationDays)
            : 2500;
        const dailyRate =
          Number(freshBooking.car?.price_per_day || 0) > 0
            ? Number(freshBooking.car!.price_per_day)
            : proratedPlanDailyRate;
        const chauffeurRate = freshBooking.with_chauffeur
          ? resolveEffectiveChauffeurRate(lockedCar.chauffeur_rate_per_day, globalChauffeurRate)
          : 0;
        const additionalRental = roundCurrency(dailyRate * additionalDays);
        const additionalChauffeur = roundCurrency(chauffeurRate * additionalDays);
        const additionalTaxable = roundCurrency(additionalRental + additionalChauffeur);
        const additionalGst = roundCurrency((additionalTaxable * configuredGstRate) / 100);
        const additionalTotal = roundCurrency(additionalTaxable + additionalGst);
        const nextTotalAmount = roundCurrency(Number(freshBooking.total_amount || 0) + additionalTotal);

        // 4. Update booking + keep PriceSnapshot mathematically consistent for invoices
        const updatedBooking = await tx.booking.update({
          where: { id: freshBooking.id },
          data: {
            end_date: targetDate,
            base_amount: { increment: additionalRental },
            chauffeur_fee: { increment: additionalChauffeur },
            total_amount: nextTotalAmount,
            updated_at: new Date(),
          },
        });

        if (freshBooking.price_snapshot) {
          const snapObj =
            freshBooking.price_snapshot.snapshot_data &&
            typeof freshBooking.price_snapshot.snapshot_data === "object"
              ? { ...(freshBooking.price_snapshot.snapshot_data as Record<string, any>) }
              : {};
          const prevTaxable = Number(snapObj.taxableAmount ?? freshBooking.base_amount ?? 0);
          const prevTotalGst = Number(freshBooking.price_snapshot.tax_amount ?? snapObj.totalGst ?? 0);
          const isInterState = Boolean(snapObj.isInterState);
          const nextTaxable = roundCurrency(prevTaxable + additionalTaxable);
          const nextTotalGst = roundCurrency(prevTotalGst + additionalGst);
          const nextCgst = isInterState ? 0 : roundCurrency(nextTotalGst / 2);
          const nextSgst = isInterState ? 0 : roundCurrency(nextTotalGst - nextCgst);
          const nextIgst = isInterState ? nextTotalGst : 0;

          snapObj.taxableAmount = nextTaxable;
          snapObj.totalGst = nextTotalGst;
          snapObj.cgstAmount = nextCgst;
          snapObj.sgstAmount = nextSgst;
          snapObj.igstAmount = nextIgst;
          snapObj.gstRate = configuredGstRate;
          snapObj.chauffeurFee = roundCurrency(Number(snapObj.chauffeurFee || 0) + additionalChauffeur);
          snapObj.grandTotal = nextTotalAmount;

          await tx.priceSnapshot.update({
            where: { id: freshBooking.price_snapshot.id },
            data: {
              calculated_days: (freshBooking.price_snapshot.calculated_days || 0) + additionalDays,
              plan_price: roundCurrency(Number(freshBooking.price_snapshot.plan_price || 0) + additionalRental),
              free_km:
                Number(freshBooking.price_snapshot.free_km || 0) +
                Math.round(
                  (Number(freshBooking.rental_plan?.free_km || 300) / planDurationDays) * additionalDays
                ),
              tax_amount: nextTotalGst,
              total_calculated: nextTotalAmount,
              snapshot_data: snapObj,
            },
          });
        }

        // 5. Record booking status history
        await tx.bookingStatusHistory.create({
          data: {
            booking_id: freshBooking.id,
            from_status: freshBooking.status,
            to_status: freshBooking.status,
            changed_by_user_id: adminActor ? adminActor.id : customerId || null,
            changed_by_role: adminActor ? "admin" : "customer",
            reason: `Rental extended to ${formatIstDateTime(targetDate)} (+${additionalDays} day${additionalDays > 1 ? "s" : ""}). Additional fee: ₹${additionalTotal.toLocaleString("en-IN")}${reason ? ` (${reason})` : ""}`,
          },
        });

        // 6. Record audit log if modified by admin
        if (adminActor) {
          await tx.auditLog.create({
            data: {
              actor_id: adminActor.id,
              action: "EXTEND_BOOKING",
              entity: "Booking",
              entity_id: freshBooking.id,
              after_state: {
                previousEndDate: freshEndDate.toISOString(),
                newEndDate: targetDate.toISOString(),
                additionalDays,
                additionalTotal,
                reason: reason || "Admin extension",
              },
            },
          });
        }

        return {
          booking: updatedBooking,
          additionalDays,
          additionalRental,
          additionalChauffeur,
          additionalGst,
          additionalTotal,
          newEndDate: targetDate,
        };
      },
      { timeout: 15000, maxWait: 10000 }
    );

    return {
      success: true,
      data: result,
      message: `Booking successfully extended to ${formatIstDateTime(result.newEndDate)}. Additional fee: ₹${result.additionalTotal.toLocaleString("en-IN")}.`,
      statusCode: 200,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || "Failed to extend booking.",
      statusCode: err.statusCode || 500,
    };
  }
}

