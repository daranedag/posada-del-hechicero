import { revalidatePath } from "next/cache";
import { applyPayment } from "@/lib/data/shop";
import { getPayment, MercadoPagoError } from "@/lib/mercadopago";
import { verifyMercadoPagoSignature } from "@/lib/mercadopago-signature";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Notificaciones de Mercado Pago. La firma se verifica y el estado del pago se lee
// siempre desde la API: el cuerpo de la notificación nunca se usa como verdad.
export async function POST(request: Request) {
  const secret = process.env.MP_WEBHOOK_SECRET?.trim();
  if (!secret) return Response.json({ ok: false }, { status: 503 });
  const url = new URL(request.url);
  const body = await request.text().catch(() => "");
  if (body.length > 20_000) return Response.json({ ok: false }, { status: 413 });
  let payload: { type?: string; action?: string; data?: { id?: string | number } } = {};
  try { payload = body ? JSON.parse(body) : {}; } catch { payload = {}; }
  const type = url.searchParams.get("type") ?? payload.type ?? url.searchParams.get("topic");
  const dataId = url.searchParams.get("data.id") ?? (payload.data?.id !== undefined ? String(payload.data.id) : null);

  if (!verifyMercadoPagoSignature({
    signature: request.headers.get("x-signature"), requestId: request.headers.get("x-request-id"), dataId, secret,
  })) {
    return Response.json({ ok: false }, { status: 401 });
  }
  // Solo interesan los pagos; el resto se confirma para que Mercado Pago no reintente.
  if (type !== "payment" || !dataId) return Response.json({ ok: true });

  try {
    const payment = await getPayment(dataId);
    const orderId = payment.external_reference;
    if (!orderId || !uuid.test(orderId) || payment.currency_id !== "CLP") return Response.json({ ok: true });
    const status = await applyPayment(orderId, String(payment.id), payment.status, payment.transaction_amount);
    if (status === "paid" || status === "cancelled") {
      revalidatePath("/", "layout");
    }
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "SHOP_ORDER") return Response.json({ ok: true });
    // Un error devuelve 500 para que Mercado Pago reintente más tarde.
    console.error("[mercadopago] Webhook:", error instanceof MercadoPagoError ? error.message : error instanceof Error ? error.name : "error");
    return Response.json({ ok: false }, { status: 500 });
  }
}
