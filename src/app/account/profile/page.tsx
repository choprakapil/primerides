import React from "react";
import { redirect } from "next/navigation";
import { getCurrentCustomer } from "@/server/auth/customer";
import { prisma } from "@/server/db/client";
import ProfileSecurityClient from "@/components/account/ProfileSecurityClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export default async function CustomerProfilePage() {
  const customer = await getCurrentCustomer();
  if (!customer) {
    redirect("/account/login?callbackUrl=/account/profile");
  }

  const dbCustomer = await prisma.customerUser.findUnique({
    where: { id: customer.id },
    select: { password: true },
  });
  const hasPassword = Boolean(dbCustomer?.password);
  const serializedCustomer = JSON.parse(JSON.stringify(customer));

  return (
    <div className="pt-2 pt-md-3 pb-3">
      {/* Page Header */}
      <div className="app-page-head d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="app-page-title mb-1.5" style={{ fontSize: "clamp(20px, 2.2vw, 24px)", lineHeight: 1.25 }}>
            Profile &amp; Security
          </h1>
          <p className="app-page-subtitle mb-0">
            Update your profile photo, display name, email, and Argon2id account password.
          </p>
        </div>

        <span
          className="badge rounded-pill"
          style={{ background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", fontWeight: 700, fontSize: "12px" }}
        >
          <i className="fi fi-rr-lock"></i>
          <span>Argon2id Encrypted</span>
        </span>
      </div>

      <ProfileSecurityClient customer={serializedCustomer} hasPassword={hasPassword} />
    </div>
  );
}
