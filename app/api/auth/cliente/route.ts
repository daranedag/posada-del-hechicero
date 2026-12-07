import { NextRequest, NextResponse } from "next/server";
import { getCustomerIdentity } from "@/lib/auth/customer";
import { safeCustomerReturn } from "@/lib/mi-posada";

export async function GET(request: NextRequest) {
  const next = safeCustomerReturn(request.nextUrl.searchParams.get("next"));
  const failure = new URL("/mi-posada/ingresar", request.url);
  failure.searchParams.set("next", next);
  try {
    if (await getCustomerIdentity()) return NextResponse.redirect(new URL(next, request.url));
    failure.searchParams.set("error", "verificar");
  } catch {
    failure.searchParams.set("error", "oauth_callback");
  }
  return NextResponse.redirect(failure);
}
