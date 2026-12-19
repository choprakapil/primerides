import React from "react";
import { redirect } from "next/navigation";
import { getCurrentCustomer } from "@/server/auth/customer";
import DocumentsManagerClient from "@/components/account/DocumentsManagerClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export default async function CustomerDocumentsPage() {
  const customer = await getCurrentCustomer();
  if (!customer) {
    redirect("/account/login?callbackUrl=/account/documents");
  }

  return (
    <div className="pt-2 pt-md-3 pb-3">
      {/* Page Header */}
      <div className="app-page-head d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="app-page-title mb-1.5" style={{ fontSize: "clamp(20px, 2.2vw, 24px)", lineHeight: 1.25 }}>
            KYC &amp; Driving License Verification
          </h1>
          <p className="app-page-subtitle mb-0">
            Upload your driving license and ID for fast curbside vehicle handover.
          </p>
        </div>

        <span
          className="badge rounded-pill"
          style={{ background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", fontWeight: 700, fontSize: "12px" }}
        >
          <i className="fa-solid fa-shield-halved text-success"></i>
          <span>256-Bit Encrypted Storage</span>
        </span>
      </div>

      <DocumentsManagerClient />
    </div>
  );
}
