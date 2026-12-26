import "server-only";
import { queryDatabase } from "@/lib/db/server";
import { shopClientIp, shopLimitHash, shopLimits, shopLimitSql, type ShopLimitScope } from "@/lib/shop-rate-limit";

export async function checkShopRateLimit(scope: ShopLimitScope, value: string) {
  const { seconds, limit } = shopLimits[scope];
  const key = shopLimitHash(scope, value, process.env.CRON_SECRET ?? "");
  const { rows } = await queryDatabase("admin", shopLimitSql, [scope, key, seconds, limit]);
  return rows.length ? null : Response.json({ error: "Demasiadas solicitudes. Espera un momento antes de volver a intentar." },
    { status: 429, headers: { "Retry-After": String(seconds), "Cache-Control": "private, no-store" } });
}

export const checkoutIp = (request: Request) => shopClientIp(request.headers, process.env.VERCEL === "1");

export async function pruneShopRateLimits() {
  await queryDatabase("admin", "DELETE FROM public.pdh_shop_rate_limits WHERE (scope,key_hash) IN (SELECT scope,key_hash FROM public.pdh_shop_rate_limits WHERE expires_at<=now() ORDER BY expires_at LIMIT 5000) AND expires_at<=now()");
}
