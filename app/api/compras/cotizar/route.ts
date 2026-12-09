import { cartSchema } from "@/lib/shop";
import { quoteCart, shopVisitor } from "@/lib/data/shop";
import { shopEnabled } from "@/lib/mercado-pago";

export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin || !request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Solicitud no permitida." }, { status: 403 });
  try {
    const body = await request.text();
    if (body.length > 10000) return Response.json({ error: "Carro demasiado grande." }, { status: 413 });
    const parsed = cartSchema.safeParse(JSON.parse(body));
    if (!parsed.success) return Response.json({ error: "Revisa los productos y cantidades." }, { status: 400 });
    const visitor = await shopVisitor(true);
    return Response.json({ quote: await quoteCart(parsed.data), enabled: shopEnabled(),
      account: visitor.identity ? { name: visitor.identity.name, email: visitor.identity.email } : null }, { headers: { "Cache-Control": "private, no-store" } });
  } catch { return Response.json({ error: "No pudimos consultar el carro. Intenta nuevamente." }, { status: 503 }); }
}
