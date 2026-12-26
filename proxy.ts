import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth/server";

const adminProxy = auth.middleware({
  loginUrl: "/admin/login",
  publicRoutes: ["/admin/login"],
});
// La caja tiene su propio ingreso; cada página y acción comprueba además el rol.
const posProxy = auth.middleware({
  loginUrl: "/caja/ingresar",
  publicRoutes: ["/caja/ingresar"],
});

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  return pathname === "/caja" || pathname.startsWith("/caja/") ? posProxy(request) : adminProxy(request);
}

export const config = {
  // These exact API routes verify their own session, origin or cron secret.
  // Keep OAuth callbacks, admin and any future API protected by default.
  matcher: ["/admin/:path*", "/caja/:path*", "/api/((?!mi-posada(?:/jugador)?/?$|tournaments/[^/]+/submit/?$|cron/(?:instagram|compras)/?$|compras/(?:cotizar|confirmar|webhook)/?$).*)"],
};
