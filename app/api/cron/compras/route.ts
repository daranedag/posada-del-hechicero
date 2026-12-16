import { cronAuthorized } from "@/lib/instagram-integration";
import { reconcileOpenOrders } from "@/lib/mercado-pago";
import { revalidateTag } from "next/cache";
import { publicCacheTags } from "@/lib/data/public-cache";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) return Response.json({ ok: false }, { status: 503 });
  if (!cronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) return Response.json({ ok: false }, { status: 401 });
  try {
    const result = await reconcileOpenOrders();
    if (result.checked) {
      revalidateTag(publicCacheTags.products, { expire: 0 });
      revalidateTag(publicCacheTags.singles, { expire: 0 });
    }
    return Response.json(result);
  }
  catch { return Response.json({ ok: false }, { status: 503 }); }
}
