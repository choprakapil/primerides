"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "../db/client";
import { createAccessToken, verifyAccessToken, verifyPassword } from "../auth";
import { createRefreshTokenSession } from "../auth/tokens";

const ADMIN_FAIL_WINDOW_MS = 10 * 60 * 1000;
const ADMIN_FAIL_MAX = 8;
const ADMIN_BUCKET_CAP = 5000;
const adminLoginAttempts = new Map<string, { count: number; resetAt: number }>();

function pruneAdminAttempts(now: number) {
  if (adminLoginAttempts.size < ADMIN_BUCKET_CAP) return;
  for (const [k, v] of adminLoginAttempts.entries()) {
    if (v.resetAt <= now) adminLoginAttempts.delete(k);
  }
}

export async function adminLoginAction(formData: FormData) {
  const username = (formData.get("username") as string || "").trim();
  const password = (formData.get("password") as string) || "";

  if (!username || !password) {
    redirect("/admin/login?error=Username and password are required.");
  }

  let clientIp = "unknown";
  let userAgent: string | undefined;
  try {
    const h = await headers();
    clientIp = h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    userAgent = h.get("user-agent") || undefined;
  } catch {}

  const bucketKey = `${clientIp}:${username.toLowerCase()}`;
  const now = Date.now();
  pruneAdminAttempts(now);
  const entry = adminLoginAttempts.get(bucketKey);
  if (entry && entry.resetAt > now && entry.count >= ADMIN_FAIL_MAX) {
    redirect("/admin/login?error=Too many failed admin login attempts. Please wait a few minutes.");
  }

  let success = false;
  try {
    const admin = await prisma.adminUser.findFirst({
      where: {
        OR: [{ username }, { email: username }],
        deleted_at: null,
      },
    });

    if (!admin) {
      const prev = adminLoginAttempts.get(bucketKey);
      adminLoginAttempts.set(
        bucketKey,
        !prev || prev.resetAt <= now ? { count: 1, resetAt: now + ADMIN_FAIL_WINDOW_MS } : { count: prev.count + 1, resetAt: prev.resetAt }
      );
      redirect("/admin/login?error=Invalid username or password.");
    }

    if (!admin.is_active) {
      redirect("/admin/login?error=This admin account has been deactivated.");
    }

    const isValid = await verifyPassword(password, admin.password);
    if (!isValid) {
      const prev = adminLoginAttempts.get(bucketKey);
      adminLoginAttempts.set(
        bucketKey,
        !prev || prev.resetAt <= now ? { count: 1, resetAt: now + ADMIN_FAIL_WINDOW_MS } : { count: prev.count + 1, resetAt: prev.resetAt }
      );
      redirect("/admin/login?error=Invalid username or password.");
    }

    adminLoginAttempts.delete(bucketKey);

    const session = await createRefreshTokenSession({
      userId: admin.id,
      userType: "admin",
      ipAddress: clientIp,
      userAgent,
    });

    const token = await createAccessToken(
      {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        username: admin.username,
        role: admin.role,
        type: "admin",
        sessionId: session.sessionId,
      },
      86400 * 7 // 7-day cookie session
    );

    const cookieStore = await cookies();
    cookieStore.set("primerides_admin_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });

    success = true;
  } catch (err: any) {
    if (err?.message?.includes("NEXT_REDIRECT")) throw err;
    redirect(`/admin/login?error=${encodeURIComponent(err.message || "Login failed")}`);
  }

  if (success) {
    redirect("/admin");
  }
}

export async function adminLogoutAction() {
  const cookieStore = await cookies();
  const token = cookieStore.get("primerides_admin_token")?.value;
  if (token) {
    const payload = await verifyAccessToken(token).catch(() => null);
    if (payload?.sessionId) {
      await prisma.session.updateMany({
        where: { id: payload.sessionId, user_type: "admin" },
        data: { is_revoked: true },
      }).catch(() => {});
    }
  }
  cookieStore.delete("primerides_admin_token");
  redirect("/admin/login");
}
