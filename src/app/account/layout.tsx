import React from "react";
import { getCurrentCustomer } from "@/server/auth/customer";
import CustomerShell from "@/components/account/CustomerShell";

export const dynamic = "force-dynamic";

export default async function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const customer = await getCurrentCustomer();
  const serializedCustomer = customer ? JSON.parse(JSON.stringify(customer)) : null;

  return (
    <>
      <link rel="stylesheet" href="/nexlink/libs/fontawesome/css/all.min.css" />
      <link rel="stylesheet" href="/nexlink/libs/flaticon/css/uicons-regular-rounded.css" />
      <link rel="stylesheet" href="/nexlink/css/styles.css" />
      <CustomerShell customer={serializedCustomer}>
        {children}
      </CustomerShell>
    </>
  );
}
