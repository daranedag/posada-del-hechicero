import { NextResponse } from "next/server";
import { getCustomerIdentity } from "@/lib/auth/customer";
import { createOrder, savePreference, setOrderStatus, ShopError } from "@/lib/data/shop";
import { createPreference, mercadoPagoConfigured } from "@/lib/mercadopago";
import { checkoutSchema } from "@/lib/shop";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function respond(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

// Ruta pública de compra: solo JSON del mismo origen. Los precios y el stock se toman
// de la base de datos; del navegador solo se usan los IDs, las cantidades y los datos de despacho.
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin !== new URL(request.url).origin || !request.headers.get("content-type")?.startsWith("application/json")) {
    return respond({ error: "Solicitud no permitida." }, 403);
  }
  if (!mercadoPagoConfigured()) return respond({ error: "Los pagos online todavía no están activos. Escríbenos por Instagram." }, 503);
  const body = await request.text().catch(() => "");
  if (body.length > 20_000) return respond({ error: "Solicitud demasiado grande." }, 413);
  let payload: unknown;
  try { payload = JSON.parse(body); } catch { return respond({ error: "Solicitud inválida." }, 400); }
  const parsed = checkoutSchema.safeParse(payload);
  if (!parsed.success) return respond({ error: parsed.error.issues[0]?.message ?? "Revisa los datos antes de pagar." }, 400);

  let userId: string | null = null;
  try { userId = (await getCustomerIdentity())?.id ?? null; } catch { userId = null; }

  let order;
  try {
    order = await createOrder(parsed.data, userId);
  } catch (error) {
    if (error instanceof ShopError) return respond({ error: error.message, code: error.code }, 409);
    console.error("[tienda] No se pudo crear el pedido:", error instanceof Error ? error.name : "error");
    return respond({ error: "No pudimos crear tu pedido. Inténtalo nuevamente." }, 503);
  }

  try {
    const preference = await createPreference({
      orderId: order.id,
      orderNumber: order.number,
      expiresAt: order.expiresAt,
      payer: { name: parsed.data.customer.name, email: parsed.data.customer.email },
      items: order.items.map(item => ({ id: item.productId, title: item.name, quantity: item.quantity, unitPrice: item.unitPrice })),
    });
    await savePreference(order.id, preference.id);
    return respond({ orderId: order.id, number: order.number, url: preference.init_point });
  } catch (error) {
    console.error("[tienda] No se pudo iniciar el pago:", error instanceof Error ? error.message : "error");
    // Sin preferencia no hay forma de pagar: libera el stock reservado.
    await setOrderStatus(order.id, "cancelled", "No se pudo iniciar el pago en Mercado Pago.").catch(() => {});
    return respond({ error: "No pudimos conectar con Mercado Pago. Inténtalo en unos minutos." }, 502);
  }
}
