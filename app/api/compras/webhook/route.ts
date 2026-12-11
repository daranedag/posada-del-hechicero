import { reconcilePayment, verifySignature } from "@/lib/mercado-pago";
import { revalidateTag } from "next/cache";
import { publicCacheTags } from "@/lib/data/public-cache";

export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const id = new URL(request.url).searchParams.get("data.id");
  const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;
  if (!secret) return Response.json({ ok: false }, { status: 503 });
  if (!verifySignature(request.headers.get("x-signature"), request.headers.get("x-request-id"), id, secret))
    return Response.json({ ok: false }, { status: 401 });
  try {
    // Do not trust the notification body or the browser return parameters.
    await reconcilePayment(id!);
    revalidateTag(publicCacheTags.products, { expire: 0 });
    revalidateTag(publicCacheTags.singles, { expire: 0 });
    return Response.json({ ok: true });
  } catch { return Response.json({ ok: false }, { status: 503 }); }
}
