import React from "react";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { ALL_PERMISSIONS, normalizeAllowedLocationIds } from "@/lib/adminRbac";
import ForbiddenCard from "@/components/admin/ForbiddenCard";
import { PageContainer, PageHeader } from "@/components/admin/ui";
import StaffManager from "@/components/admin/StaffManager";
import { ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata = {
  title: "Staff & RBAC Administration | PrimeRides Admin",
};

export default async function AdminStaffPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  const admin = await getCurrentAdmin();
  if (!admin || !hasAdminPermission(admin, ADMIN_PERMISSIONS.ADMINS_MANAGE)) {
    return (
      <PageContainer>
        <ForbiddenCard
          permissionRequired="admins.manage"
          moduleName="Staff & RBAC Administration"
        />
      </PageContainer>
    );
  }

  const params = await searchParams;

  const [staffList, locations] = await Promise.all([
    prisma.adminUser.findMany({
      where: { deleted_at: null },
      orderBy: { created_at: "desc" },
    }),
    prisma.location.findMany({
      where: { deleted_at: null },
      select: { id: true, name: true, city: true, slug: true, is_active: true },
      orderBy: [{ sort_order: "asc" }, { id: "asc" }],
    }),
  ]);

  const sanitizedStaffAll = staffList.map((u) => ({
    id: u.id,
    name: u.name,
    username: u.username,
    email: u.email,
    role: u.role,
    permissions: Array.isArray(u.permissions) ? (u.permissions as string[]) : [],
    allowed_location_ids: normalizeAllowedLocationIds((u as any).allowed_location_ids, u.role),
    is_active: u.is_active,
    created_at: u.created_at.toISOString(),
  }));

  const sanitizedStaff =
    admin.role !== "superadmin" && Array.isArray(admin.allowedLocationIds)
      ? sanitizedStaffAll.filter(
          (u) =>
            u.role !== "superadmin" &&
            Array.isArray(u.allowed_location_ids) &&
            u.allowed_location_ids.length > 0 &&
            u.allowed_location_ids.every((id) => admin.allowedLocationIds!.includes(id))
        )
      : sanitizedStaffAll;

  const serializedPermissions = ALL_PERMISSIONS.map((p) => ({
    key: p.key,
    label: p.label,
    description: p.description,
    group: p.group,
  }));

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Security & Governance"
        title="Staff & RBAC Console"
        description="Assign module permissions, restrict staff accounts by rental hub, and manage credentials safely."
        icon={<ShieldCheck className="w-5 h-5 text-[#c59b27]" />}
      />

      <StaffManager
        staffList={sanitizedStaff}
        allPermissions={serializedPermissions}
        locations={locations}
        currentAdminEmail={admin.email}
        currentAdminRole={admin.role}
        currentAdminLocationIds={admin.allowedLocationIds}
        paramsError={params?.error}
        paramsSuccess={params?.success}
      />
    </PageContainer>
  );
}
