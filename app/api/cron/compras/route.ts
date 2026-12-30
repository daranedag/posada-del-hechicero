import { cronAuthorized } from "@/lib/instagram-integration";
import { sendDailyCashReports, sendPeriodReports } from "@/lib/data/cash-report";
import { reconcileOpenOrders } from "@/lib/mercado-pago";
import { revalidateTag } from "next/cache";
import { publicCacheTags } from "@/lib/data/public-cache";
import { pruneShopRateLimits } from "@/lib/data/shop-rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) return Response.json({ ok: false }, { status: 503 });
  if (!cronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) return Response.json({ ok: false }, { status: 401 });
  await sendDailyCashReports().catch(() => console.error("[caja] Resumen diario pendiente"));
  await sendPeriodReports();
  try {
    const result = await reconcileOpenOrders();
    await pruneShopRateLimits().catch(() => console.error("[Compras] Limpieza de límites pendiente"));
    if (result.checked) {
      revalidateTag(publicCacheTags.products, { expire: 0 });
      revalidateTag(publicCacheTags.singles, { expire: 0 });
    }
    return Response.json(result);
  }
  catch { return Response.json({ ok: false }, { status: 503 }); }
}
