import { checkoutSchema } from "@/lib/shop";
import { requestOrder, ShopError, shopVisitor } from "@/lib/data/shop";
import { sendRequestConfirmation, shopEnabled } from "@/lib/mercado-pago";
import { checkShopRateLimit, checkoutIp } from "@/lib/data/shop-rate-limit";

export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin || !request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Solicitud no permitida." }, { status: 403 });
  try {
    if (!await shopEnabled()) return Response.json({ error: "Las compras online no están disponibles en este momento." }, { status: 503 });
    const ipLimit = await checkShopRateLimit("confirm-ip", checkoutIp(request));
    if (ipLimit) return ipLimit;
    const body = await request.text();
    if (body.length > 50000) return Response.json({ error: "Solicitud demasiado grande." }, { status: 413 });
    const parsed = checkoutSchema.safeParse(JSON.parse(body));
    if (!parsed.success) return Response.json({ error: "Revisa tu información y acepta las condiciones vigentes." }, { status: 400 });
    const visitor = await shopVisitor();
    if (!visitor.guestHash || (parsed.data.registered && !visitor.identity))
      return Response.json({ error: "No pudimos verificar tu sesión. Vuelve al carro." }, { status: 401 });
    const recipient = parsed.data.registered ? visitor.identity!.email : parsed.data.email;
    const emailLimit = await checkShopRateLimit("confirm-email", recipient);
    if (emailLimit) return emailLimit;
    const order = await requestOrder(parsed.data, visitor);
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
