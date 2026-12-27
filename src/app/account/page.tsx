import React from "react";
import { redirect } from "next/navigation";
import { getCurrentCustomer } from "@/server/auth/customer";
import { prisma } from "@/server/db/client";
import { computeBookingPaymentSummary } from "@/server/payments/accounting";
import { getSiteSettingsAsync, getContactConfigAsync } from "@/server/settings";
import CustomerDashboardOverview from "@/components/account/CustomerDashboardOverview";

export const dynamic = "force-dynamic";

export default async function AccountDashboardPage() {
  const customer = await getCurrentCustomer();
  if (!customer) {
    redirect("/account/login");
  }

  // Fetch real customer stats, bookings & live CMS concierge contacts
  const [bookings, verifiedDLCount, settledPaymentRows, siteSettings, contactCfg] = await Promise.all([
    prisma.booking.findMany({
      where: { customer_id: customer.id, deleted_at: null },
      include: {
        car: true,
        location: true,
        rental_plan: true,
      },
      orderBy: { created_at: "desc" },
    }),
    prisma.identityDocument.count({
      where: {
        customer_id: customer.id,
        deleted_at: null,
        type: { contains: "driving_license" },
        status: "verified",
      },
    }),
    prisma.payment.findMany({
      where: {
        booking: {
          customer_id: customer.id,
          deleted_at: null,
          // Expired/cancelled booking totals are not customer spend. Any
          // captured money for those records is handled separately by the
          // payment/refund workflows and must not inflate this dashboard card.
          status: { notIn: ["expired", "cancelled"] },
        },
      },
      select: {
        id: true,
        booking_id: true,
        transaction_ref: true,
        gateway: true,
        amount: true,
        currency: true,
        status: true,
        payment_method: true,
        metadata: true,
        created_at: true,
      },
    }),
    getSiteSettingsAsync(),
    getContactConfigAsync(),
  ]);

  const totalSpent = computeBookingPaymentSummary(settledPaymentRows, 0).netPaid;
  const activeTrips = bookings.filter((b) => b.status === "active").length;
  const activeBooking = bookings.find((b) => b.status === "active") || null;

  const sanitizedBookings = bookings.map((b) => ({
    id: b.id,
    booking_code: b.booking_code,
    total_amount: Number(b.total_amount),
    pricing_tier_name: (b as any).rental_plan?.name || undefined,
    status: b.status,
    start_date: b.start_date.toISOString(),
    end_date: b.end_date.toISOString(),
    car: b.car
      ? {
          name: b.car.name,
          fuel_type: b.car.fuel_type,
          transmission: b.car.transmission,
          image_url: b.car.primary_image,
          images: b.car.gallery_images,
        }
      : null,
    location: b.location ? { name: b.location.name, city: b.location.city } : null,
  }));

  const sanitizedActiveBooking = activeBooking ? {
    id: activeBooking.id,
    booking_code: activeBooking.booking_code,
    total_amount: Number(activeBooking.total_amount),
    pricing_tier_name: (activeBooking as any).rental_plan?.name || undefined,
    status: activeBooking.status,
    start_date: activeBooking.start_date.toISOString(),
    end_date: activeBooking.end_date.toISOString(),
    car: activeBooking.car
      ? {
          name: activeBooking.car.name,
          fuel_type: activeBooking.car.fuel_type,
          transmission: activeBooking.car.transmission,
          image_url: activeBooking.car.primary_image,
          images: activeBooking.car.gallery_images,
        }
      : null,
    location: activeBooking.location ? { name: activeBooking.location.name, city: activeBooking.location.city } : null,
  } : null;

  return (
    <div className="pt-2 pt-md-3 pb-3">
      <div className="app-page-head mb-4 d-flex align-items-center justify-content-between flex-wrap gap-2">
        <div>
          <h1 className="app-page-title mb-1.5" style={{ fontSize: "clamp(20px, 2.2vw, 24px)", lineHeight: 1.25 }}>
            Welcome back, {customer.fullName}
          </h1>
          <p className="app-page-subtitle mb-0">
            Manage your luxury reservations, verify driving license, and monitor travel privileges.
          </p>
        </div>
      </div>

      <CustomerDashboardOverview
        customer={customer}
        activeBooking={sanitizedActiveBooking}
        recentBookings={sanitizedBookings}
        stats={{
          totalBookings: bookings.length,
          activeTrips,
          totalSpent,
          hasVerifiedDL: verifiedDLCount > 0,
        }}
        concierge={{
          phone: contactCfg.phone || siteSettings.phone || "+91 8800003301",
          whatsappRaw: contactCfg.whatsapp || siteSettings.whatsappRaw || siteSettings.phoneRaw || "918800003301",
          emergencyPhone: siteSettings.emergencyPhone || siteSettings.phone || "+91 8800003301",
          offices: (contactCfg.offices || []).map((o) => ({
            title: o.title,
            phones: o.phones || [],
            address: o.address,
          })),
        }}
      />
    </div>
  );
}
