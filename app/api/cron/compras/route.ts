import { cronAuthorized } from "@/lib/instagram-integration";
import { sendDailyCashReports, sendPeriodReports } from "@/lib/data/cash-report";
import { reconcileOpenOrders } from "@/lib/mercado-pago";
import { withStockCacheInvalidation } from "@/lib/data/stock-cache";
import { pruneShopRateLimits } from "@/lib/data/shop-rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) return Response.json({ ok: false }, { status: 503 });
  if (!cronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) return Response.json({ ok: false }, { status: 401 });
  await sendDailyCashReports().catch(() => console.error("[caja] Resumen diario pendiente"));
  await sendPeriodReports();
  try {
    const result = await withStockCacheInvalidation(reconcileOpenOrders);
    await pruneShopRateLimits().catch(() => console.error("[Compras] Limpieza de límites pendiente"));
    return Response.json(result);
  }
  catch { return Response.json({ ok: false }, { status: 503 }); }
}
