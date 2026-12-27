import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/server/db/client";
import { createAccessToken } from "@/server/auth/jwt";
import { hashPassword } from "@/server/auth/passwords";
import {
  hasLocationAccess,
  getLocationScopeWhere,
  doesLeadMatchCityTerms,
  ADMIN_PERMISSIONS,
} from "@/server/auth/rbac";
import {
  getAdminRouteRule,
  normalizeAllowedLocationIds,
  hasAdminPermissionClient,
} from "@/lib/adminRbac";
import { PUT as updateCar } from "@/app/api/v1/admin/cars/[id]/route";
import { PATCH as updateBookingStatus } from "@/app/api/v1/admin/bookings/[id]/status/route";
import { PATCH as updateLocation } from "@/app/api/v1/admin/locations/[id]/route";
import { POST as createStaff } from "@/app/api/v1/admin/staff/route";
import { PATCH as patchStaff, DELETE as deleteStaff } from "@/app/api/v1/admin/staff/[id]/route";
import { GET as getNotifications, PUT as putNotifications } from "@/app/api/v1/admin/notifications/route";
import { getNotificationSettingsAsync, saveNotificationSettingsAsync } from "@/server/settings";

describe("Admin RBAC & Location-Wise Hub Scope Enforcement", () => {
  const createdAdminIds: number[] = [];
  let hubA: { id: number; name: string; city: string };
  let hubB: { id: number; name: string; city: string };
  let scopedCarB: { id: number; location_id: number | null } | null = null;
  let scopedBookingB: { id: number; location_id: number | null } | null = null;
  let scopedStaffId: number;
  let multiAdminId: number;
  let scopedStaffToken: string;
  let multiAdminToken: string;

  beforeAll(async () => {
    const locations = await prisma.location.findMany({
      where: { deleted_at: null, is_active: true },
      orderBy: { id: "asc" },
      take: 2,
    });
    expect(locations.length).toBeGreaterThanOrEqual(2);
    hubA = { id: locations[0].id, name: locations[0].name, city: locations[0].city };
    hubB = { id: locations[1].id, name: locations[1].name, city: locations[1].city };

    scopedCarB = await prisma.car.findFirst({
      where: { deleted_at: null, location_id: hubB.id },
      select: { id: true, location_id: true },
    });
    scopedBookingB = await prisma.booking.findFirst({
      where: {
        OR: [
          { location_id: hubB.id },
          { car: { location_id: hubB.id } },
        ],
      },
      select: { id: true, location_id: true },
    });

    const pwdHash = await hashPassword("TempPass#2026");

    const scopedStaff = await prisma.adminUser.create({
      data: {
        username: `rbac_hub_a_${Date.now()}`,
        email: `rbac_hub_a_${Date.now()}@primerides.test`,
        name: "Hub A Manager",
        password: pwdHash,
        role: "staff",
        permissions: [
          ADMIN_PERMISSIONS.FLEET_MANAGE,
          ADMIN_PERMISSIONS.BOOKINGS_MANAGE,
          ADMIN_PERMISSIONS.ADMINS_MANAGE,
        ],
        allowed_location_ids: [hubA.id],
        is_active: true,
      },
    });
    createdAdminIds.push(scopedStaff.id);
    scopedStaffId = scopedStaff.id;
    scopedStaffToken = await createAccessToken({
      id: scopedStaff.id,
      username: scopedStaff.username,
      type: "admin",
      role: scopedStaff.role,
    });

    const multiAdmin = await prisma.adminUser.create({
      data: {
        username: `rbac_global_${Date.now()}`,
        email: `rbac_global_${Date.now()}@primerides.test`,
        name: "Global Operations",
        password: pwdHash,
        role: "staff",
        permissions: [
          ADMIN_PERMISSIONS.FLEET_MANAGE,
          ADMIN_PERMISSIONS.CONTENT_MANAGE,
        ],
        allowed_location_ids: null as any,
        is_active: true,
      },
    });
    createdAdminIds.push(multiAdmin.id);
    multiAdminId = multiAdmin.id;
    multiAdminToken = await createAccessToken({
      id: multiAdmin.id,
      username: multiAdmin.username,
      type: "admin",
      role: multiAdmin.role,
    });
  });

  afterAll(async () => {
    await prisma.adminUser.deleteMany({
      where: {
        OR: [
          { username: { startsWith: "rbac_" } },
          { username: { startsWith: "escalate_" } },
        ],
      },
    });
    if (createdAdminIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { actor_type: "admin", actor_id: { in: createdAdminIds } },
      });
      await prisma.adminUser.deleteMany({
        where: { id: { in: createdAdminIds } },
      });
    }
  });

  it("evaluates location scope helpers and route rules accurately", () => {
    expect(hasLocationAccess({ role: "superadmin", allowedLocationIds: [1] }, 999)).toBe(true);
    expect(hasLocationAccess({ role: "staff", allowedLocationIds: null }, 999)).toBe(true);
    expect(hasLocationAccess({ role: "staff", allowedLocationIds: [hubA.id] }, hubA.id)).toBe(true);
    expect(hasLocationAccess({ role: "staff", allowedLocationIds: [hubA.id] }, hubB.id)).toBe(false);
    expect(hasLocationAccess({ role: "staff", allowedLocationIds: [hubA.id] }, null)).toBe(false);

    expect(getLocationScopeWhere({ role: "superadmin", allowedLocationIds: null })).toEqual({});
    expect(getLocationScopeWhere({ role: "staff", allowedLocationIds: [hubA.id] })).toEqual({
      location_id: { in: [hubA.id] },
    });

    expect(normalizeAllowedLocationIds("[5, 2, 5]", "staff")).toEqual([2, 5]);
    expect(normalizeAllowedLocationIds([1, 2], "superadmin")).toBeNull();
    expect(doesLeadMatchCityTerms("Delhi NCR Airport", ["delhi", "new delhi"])).toBe(true);
    expect(doesLeadMatchCityTerms("Lucknow Gomti Nagar", ["delhi"])).toBe(false);

    const notifRule = getAdminRouteRule("/admin/notifications");
    expect(notifRule?.permissions).toContain(ADMIN_PERMISSIONS.CONTENT_MANAGE);
    expect(notifRule?.permissions).toContain(ADMIN_PERMISSIONS.ADMINS_MANAGE);
    expect(
      hasAdminPermissionClient(
        { role: "staff", permissions: [ADMIN_PERMISSIONS.CONTENT_MANAGE] },
        notifRule?.permissions
      )
    ).toBe(true);
    expect(
      hasAdminPermissionClient(
        { role: "staff", permissions: [ADMIN_PERMISSIONS.BOOKINGS_VIEW] },
        notifRule?.permissions
      )
    ).toBe(false);
  });

  it("blocks cross-hub car edits (403) while respecting assigned hub access", async () => {
    if (!scopedCarB) return;
    const req = new NextRequest(`http://localhost:3000/api/v1/admin/cars/${scopedCarB.id}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${scopedStaffToken}` },
      body: JSON.stringify({ name: "Unauthorized Cross-Hub Edit" }),
    });
    const res = await updateCar(req, { params: Promise.resolve({ id: String(scopedCarB.id) }) });
    expect(res.status).toBe(403);
  });

  it("blocks cross-hub booking status changes (403)", async () => {
    if (!scopedBookingB) return;
    const req = new NextRequest(
      `http://localhost:3000/api/v1/admin/bookings/${scopedBookingB.id}/status`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${scopedStaffToken}` },
        body: JSON.stringify({ status: "cancelled" }),
      }
    );
    const res = await updateBookingStatus(req, {
      params: Promise.resolve({ id: String(scopedBookingB.id) }),
    });
    expect(res.status).toBe(403);
  });

  it("blocks cross-hub location modifications (403)", async () => {
    const req = new NextRequest(`http://localhost:3000/api/v1/admin/locations/${hubB.id}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${scopedStaffToken}` },
      body: JSON.stringify({ is_active: true }),
    });
    const res = await updateLocation(req, { params: Promise.resolve({ id: String(hubB.id) }) });
    expect(res.status).toBe(403);
  });

  it("prevents hub-scoped staff managers from escalating into global or external-hub staff accounts", async () => {
    const reqExternal = new NextRequest("http://localhost:3000/api/v1/admin/staff", {
      method: "POST",
      headers: { Authorization: `Bearer ${scopedStaffToken}` },
      body: JSON.stringify({
        name: "Escalated User",
        email: `escalate_${Date.now()}@primerides.test`,
        username: `escalate_${Date.now()}`,
        password: "Password#123",
        permissions: [ADMIN_PERMISSIONS.FLEET_MANAGE],
        allowedLocationIds: [hubB.id],
      }),
    });
    const resExternal = await createStaff(reqExternal);
    expect(resExternal.status).toBe(403);

    const reqGlobal = new NextRequest("http://localhost:3000/api/v1/admin/staff", {
      method: "POST",
      headers: { Authorization: `Bearer ${scopedStaffToken}` },
      body: JSON.stringify({
        name: "Escalated Global User",
        email: `escalate_global_${Date.now()}@primerides.test`,
        username: `escalate_global_${Date.now()}`,
        password: "Password#123",
        permissions: [ADMIN_PERMISSIONS.FLEET_MANAGE],
        allowedLocationIds: null,
      }),
    });
    const resGlobal = await createStaff(reqGlobal);
    expect(resGlobal.status).toBe(403);

    // Ensure non-admins.manage user cannot create staff either
    const reqNoPerm = new NextRequest("http://localhost:3000/api/v1/admin/staff", {
      method: "POST",
      headers: { Authorization: `Bearer ${multiAdminToken}` },
      body: JSON.stringify({
        name: "No Perm",
        email: `noperm_${Date.now()}@primerides.test`,
        username: `noperm_${Date.now()}`,
        password: "Password#123",
        permissions: [ADMIN_PERMISSIONS.FLEET_MANAGE],
      }),
    });
    const resNoPerm = await createStaff(reqNoPerm);
    expect(resNoPerm.status).toBe(403);
  });

  it("blocks scoped staff managers from editing/deleting global/external-hub staff or elevating own permissions", async () => {
    const reqEditGlobal = new NextRequest(`http://localhost:3000/api/v1/admin/staff/${multiAdminId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${scopedStaffToken}` },
      body: JSON.stringify({ name: "Cross Hub Tamper" }),
    });
    const resEditGlobal = await patchStaff(reqEditGlobal, {
      params: Promise.resolve({ id: String(multiAdminId) }),
    });
    expect(resEditGlobal.status).toBe(403);

    const reqDelGlobal = new NextRequest(`http://localhost:3000/api/v1/admin/staff/${multiAdminId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${scopedStaffToken}` },
    });
    const resDelGlobal = await deleteStaff(reqDelGlobal, {
      params: Promise.resolve({ id: String(multiAdminId) }),
    });
    expect(resDelGlobal.status).toBe(403);

    const reqSelfPerms = new NextRequest(`http://localhost:3000/api/v1/admin/staff/${scopedStaffId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${scopedStaffToken}` },
      body: JSON.stringify({
        permissions: [ADMIN_PERMISSIONS.ADMINS_MANAGE, ADMIN_PERMISSIONS.PAYMENTS_MANAGE],
      }),
    });
    const resSelfPerms = await patchStaff(reqSelfPerms, {
      params: Promise.resolve({ id: String(scopedStaffId) }),
    });
    expect(resSelfPerms.status).toBe(403);
  });

  it("persists announcementBar, mobilePush, and mobileApp cleanly in Notifications API", async () => {
    const before = await getNotificationSettingsAsync();
    try {
      const reqGet = new NextRequest("http://localhost:3000/api/v1/admin/notifications", {
        method: "GET",
        headers: { Authorization: `Bearer ${multiAdminToken}` },
      });
      const resGet = await getNotifications(reqGet);
      expect(resGet.status).toBe(200);

      const reqPut = new NextRequest("http://localhost:3000/api/v1/admin/notifications", {
        method: "PUT",
        headers: { Authorization: `Bearer ${multiAdminToken}` },
        body: JSON.stringify({
          announcementBar: {
            ...before.announcementBar,
            badgeText: "VERIFIED_BADGE_TEST",
          },
          mobilePush: {
            ...(before.mobilePush || {}),
            enabled: false,
            sendOnRefund: true,
          },
          mobileApp: {
            ...(before.mobileApp || {}),
            latestVersion: "1.2.3",
          },
        }),
      });
      const resPut = await putNotifications(reqPut);
      expect(resPut.status).toBe(200);
      const payload = await resPut.json();
      expect(payload.data?.announcementBar?.badgeText).toBe("VERIFIED_BADGE_TEST");
      expect(payload.data?.mobilePush?.enabled).toBe(false);
      expect(payload.data?.mobileApp?.latestVersion).toBe("1.2.3");
    } finally {
      await saveNotificationSettingsAsync(before);
    }
  });
});
