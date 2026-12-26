import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/server/db/client";
import { verifyAccessToken } from "@/server/auth/jwt";

export async function POST() {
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
  const response = new NextResponse(null, {
    status: 303,
    headers: {
      Location: "/admin/login",
    },
  });
  response.cookies.delete("primerides_admin_token");
  return response;
}
