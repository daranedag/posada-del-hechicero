import { getAdminUser } from "@/lib/auth/admin";
import { getRestock } from "@/lib/data/restock";
import { chileDay, toCsv } from "@/lib/pos";
import { parseRestock } from "@/lib/restock";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request) {
  if (!(await getAdminUser())) return new Response("No autorizado.", { status: 401, headers });
  const { days, group } = parseRestock(Object.fromEntries(new URL(request.url).searchParams));
  try {
    const lines = (await getRestock(days)).filter(line => !group || line.group === group);
    return new Response(toCsv([["Código de barras", "Producto", "Tipo", "Vendidos", "Quedan", "Comprar", "Costo con IVA (CLP)", "Costo total (CLP)"],
      ...lines.map(line => [line.barcode ?? "", line.name, line.group, line.sold, line.stock, line.suggested, line.cost ?? "", line.cost === null ? "" : line.cost * line.suggested])]),
    { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="posada-reponer-${chileDay()}.csv"` } });
  } catch { return new Response("No se pudo generar el archivo. Inténtalo nuevamente.", { status: 503, headers }); }
}
