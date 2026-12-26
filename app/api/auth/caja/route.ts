import { NextRequest, NextResponse } from "next/server";
import { getPosUser } from "@/lib/auth/pos";
import { auth } from "@/lib/auth/server";

export async function GET(request: NextRequest) {
  try {
    if (await getPosUser()) return NextResponse.redirect(new URL("/caja", request.url));
    await auth.signOut();
    return NextResponse.redirect(new URL("/caja/ingresar?error=no_autorizado", request.url));
  } catch {
    return NextResponse.redirect(new URL("/caja/ingresar?error=oauth", request.url));
  }
}
