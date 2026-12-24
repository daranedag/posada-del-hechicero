import { reconcilePayment, verifySignature } from "@/lib/mercado-pago";
import { revalidateTag } from "next/cache";
import { publicCacheTags } from "@/lib/data/public-cache";

export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const id = new URL(request.url).searchParams.get("data.id");
  const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;
  const signature = request.headers.get("x-signature");
  const requestId = request.headers.get("x-request-id");
  if (!secret) {
    console.error("[Mercado Pago webhook] signing secret not configured");
    return Response.json({ ok: false }, { status: 503 });
  }
  if (!verifySignature(signature, requestId, id, secret)) {
    if (process.env.VERCEL_ENV === "preview" && verifySignature(signature, requestId, id, secret, true)) {
      console.info("[Mercado Pago webhook] valid literal-ID signature (preview compatibility)");
    } else {
      console.warn("[Mercado Pago webhook] signature rejected", {
        hasSignature: Boolean(signature), hasRequestId: Boolean(requestId), hasDataId: Boolean(id),
        idHasUppercase: Boolean(id && id !== id.toLowerCase()),
      });
      return Response.json({ ok: false }, { status: 401 });
    }
  }
  try {
    // Do not trust the notification body or the browser return parameters.
    await reconcilePayment(id!);
    revalidateTag(publicCacheTags.products, { expire: 0 });
    revalidateTag(publicCacheTags.singles, { expire: 0 });
    return Response.json({ ok: true });
  } catch {
    console.error("[Mercado Pago webhook] verified notification could not be reconciled");
    return Response.json({ ok: false }, { status: 503 });
  }
}
