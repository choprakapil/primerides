import React from "react";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import ForbiddenCard from "@/components/admin/ForbiddenCard";
import DriversManager from "@/components/admin/DriversManager";
import { PageContainer } from "@/components/admin/ui";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata = {
  title: "Chauffeurs & Drivers | PrimeRides Admin",
};

export default async function AdminDriversPage() {
  const admin = await getCurrentAdmin();
  if (
    !admin ||
    !hasAdminPermission(admin, [
      ADMIN_PERMISSIONS.BOOKINGS_VIEW,
      ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
      ADMIN_PERMISSIONS.FLEET_MANAGE,
    ])
  ) {
    return (
      <PageContainer>
        <ForbiddenCard
          permissionRequired="bookings.view, bookings.manage, or fleet.manage"
          moduleName="Chauffeurs & Drivers Roster"
        />
      </PageContainer>
    );
  }

  const canManage = hasAdminPermission(admin, [
    ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
    ADMIN_PERMISSIONS.FLEET_MANAGE,
  ]);

  const drivers = await prisma.driver.findMany({
    where: { deleted_at: null },
    include: {
      _count: {
        select: {
          bookings: {
            where: {
              deleted_at: null,
              status: { in: ["pending", "confirmed", "active"] },
            },
          },
        },
      },
    },
    orderBy: [{ is_active: "desc" }, { is_available: "desc" }, { name: "asc" }],
  });

  const formattedDrivers = drivers.map((d) => ({
    id: d.id,
    name: d.name,
    phone: d.phone,
    email: d.email,
    license_number: d.license_number,
    is_available: d.is_available,
    is_active: d.is_active,
    rating: Number(d.rating),
    active_bookings_count: d._count.bookings,
    created_at: d.created_at.toISOString(),
    updated_at: d.updated_at.toISOString(),
  }));

  return <DriversManager initialDrivers={formattedDrivers} canManage={canManage} />;
}
