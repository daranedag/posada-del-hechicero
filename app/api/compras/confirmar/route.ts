import { checkoutSchema } from "@/lib/shop";
import { requestOrder, ShopError, shopVisitor } from "@/lib/data/shop";
import { sendRequestConfirmation, shopEnabled } from "@/lib/mercado-pago";

export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin || !request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Solicitud no permitida." }, { status: 403 });
  if (!shopEnabled()) return Response.json({ error: "El pago online todavía no está habilitado." }, { status: 503 });
  try {
    const body = await request.text();
    if (body.length > 50000) return Response.json({ error: "Solicitud demasiado grande." }, { status: 413 });
    const parsed = checkoutSchema.safeParse(JSON.parse(body));
    if (!parsed.success) return Response.json({ error: "Revisa tu información y acepta las condiciones vigentes." }, { status: 400 });
    const order = await requestOrder(parsed.data, await shopVisitor());
    // The order is durable; a failed email must not make the checkout appear failed.
    try { await sendRequestConfirmation(order); }
    catch { console.error("[Pedidos] confirmación de recepción pendiente", { orderId: order.id }); }
    // No payment order or inventory hold exists until an administrator approves.
    return Response.json({ id: order.id }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof ShopError ? error.message : "No pudimos confirmar el pedido. Reintenta sin duplicarlo.", existingOrderId: error instanceof ShopError ? error.existingOrderId : undefined },
      { status: error instanceof ShopError ? error.status : 503 });
  }
}
