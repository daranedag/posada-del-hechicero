import { auth } from "@/lib/auth/server";

export default auth.middleware({
  loginUrl: "/admin/login",
  publicRoutes: ["/admin/login"],
});

export const config = {
  // These exact API routes verify their own session, origin or cron secret.
  // Keep OAuth callbacks, admin and any future API protected by default.
  matcher: ["/admin/:path*", "/api/((?!mi-posada(?:/jugador)?/?$|tournaments/[^/]+/submit/?$|cron/(?:instagram|compras)/?$|compras/(?:cotizar|confirmar|webhook)/?$).*)"],
};
