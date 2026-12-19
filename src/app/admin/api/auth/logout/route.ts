import { NextResponse } from "next/server";
import { cookies } from "next/headers";

export async function POST() {
  const cookieStore = await cookies();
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
