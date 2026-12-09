import { cronAuthorized } from "@/lib/instagram-integration";
import { reconcileOpenOrders } from "@/lib/mercado-pago";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) return Response.json({ ok: false }, { status: 503 });
  if (!cronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) return Response.json({ ok: false }, { status: 401 });
  if (!process.env.MERCADO_PAGO_ACCESS_TOKEN) return Response.json({ ok: true, skipped: true });
  try { return Response.json(await reconcileOpenOrders()); }
  catch { return Response.json({ ok: false }, { status: 503 }); }
}
