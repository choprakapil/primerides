import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentCustomer } from "@/server/auth/customer";
import { getCustomerBookings, getCustomerPortalStats } from "@/server/booking";
import BookingsListClient from "@/components/account/BookingsListClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export default async function CustomerBookingsPage() {
  const customer = await getCurrentCustomer();
  if (!customer) {
    redirect("/account/login?callbackUrl=/account/bookings");
  }

  const [rawBookings, stats] = await Promise.all([
    getCustomerBookings(customer.id),
    getCustomerPortalStats(customer.id),
  ]);

  const bookings = JSON.parse(JSON.stringify(rawBookings));

  return (
    <div className="pt-2 pt-md-3 pb-3">
      {/* Clean Page Header (primary Book New Car CTA lives in the top portal header) */}
      <div className="app-page-head mb-4">
        <h1 className="app-page-title mb-1.5" style={{ fontSize: "clamp(20px, 2.2vw, 24px)", lineHeight: 1.25 }}>
          My Bookings &amp; Trips
        </h1>
        <p className="app-page-subtitle mb-0">
          Track reservation status, pickup details, GST invoices, and trip changes in one place.
        </p>
      </div>

      <Suspense fallback={<div className="p-4 text-muted">Loading reservations...</div>}>
        <BookingsListClient
          bookings={bookings}
          hasVerifiedDL={!!stats.hasVerifiedDL}
        />
      </Suspense>
    </div>
  );
}
