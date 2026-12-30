import { cartSchema } from "@/lib/shop";
import { quoteCart, shopVisitor } from "@/lib/data/shop";
import { shopEnabledForQuote } from "@/lib/data/shop-settings";
import { checkShopRateLimit, checkoutIp } from "@/lib/data/shop-rate-limit";

export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin || !request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Solicitud no permitida." }, { status: 403 });
  try {
    const limit = await checkShopRateLimit("quote-ip", checkoutIp(request));
    if (limit) return limit;
    const body = await request.text();
    if (body.length > 10000) return Response.json({ error: "Carro demasiado grande." }, { status: 413 });
    const parsed = cartSchema.safeParse(JSON.parse(body));
    if (!parsed.success) return Response.json({ error: "Revisa los productos y cantidades." }, { status: 400 });
    const [visitor, quote, enabled] = await Promise.all([shopVisitor(true), quoteCart(parsed.data), shopEnabledForQuote()]);
    return Response.json({ quote, enabled,
      account: visitor.identity ? { name: visitor.identity.name, email: visitor.identity.email } : null }, { headers: { "Cache-Control": "private, no-store" } });
  } catch { return Response.json({ error: "No pudimos consultar el carro. Intenta nuevamente." }, { status: 503 }); }
}
