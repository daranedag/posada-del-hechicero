import { NextRequest, NextResponse } from "next/server";
import { getAdminUser } from "@/lib/auth/admin";
import { getPosUser } from "@/lib/auth/pos";
import { auth } from "@/lib/auth/server";

export async function GET(request: NextRequest) {
  const admin = await getAdminUser();
  if (!admin) {
    // Un vendedor que entró por el acceso de administración va a su caja.
    if (await getPosUser().catch(() => null)) return NextResponse.redirect(new URL("/caja", request.url));
    await auth.signOut();
    return NextResponse.redirect(new URL("/admin/login?error=no_autorizado", request.url));
  }
  return NextResponse.redirect(new URL("/admin", request.url));
}
