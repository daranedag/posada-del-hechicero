import { getAdminUser } from "@/lib/auth/admin";
import { listPosCatalog } from "@/lib/data/pos";
import { listCurrentCosts } from "@/lib/data/product-costs";
import { chileDay, toCsv } from "@/lib/pos";
import { filterStock, parseStockView } from "@/lib/stock-view";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request) {
  if (!(await getAdminUser())) return new Response("No autorizado.", { status: 401, headers });
  const { view, query } = parseStockView(Object.fromEntries(new URL(request.url).searchParams));
  try {
    const [catalog, costs] = await Promise.all([listPosCatalog(), listCurrentCosts()]);
    const items = filterStock(catalog, view, query);
    return new Response(toCsv([["Código de barras", "Producto", "Detalle", "Para vender", "Apartado web", "Precio (CLP)", "Valor (CLP)", "Costo con IVA (CLP)", "Mínimo"],
      ...items.map(item => [item.barcode ?? "", item.name, item.detail, item.stock ?? "Sin cargar", item.reserved, item.price ?? "", ((item.stock ?? 0) + item.reserved) * (item.price ?? 0), costs.get(item.id) ?? "", item.minStock ?? ""])]),
    { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="posada-stock-${chileDay()}.csv"` } });
  } catch { return new Response("No se pudo generar el archivo. Inténtalo nuevamente.", { status: 503, headers }); }
}
