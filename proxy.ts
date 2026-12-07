import { auth } from "@/lib/auth/server";

export default auth.middleware({
  loginUrl: "/admin/login",
  publicRoutes: ["/admin/login", "/api/tournaments", "/api/mi-posada", "/api/cron/instagram"],
});

export const config = {
  matcher: ["/admin/:path*", "/api/:path*"],
};
