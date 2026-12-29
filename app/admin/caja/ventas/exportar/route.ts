import { getAdminUser } from "@/lib/auth/admin";
import { listSalesInRange } from "@/lib/data/pos";
import { listCostHistory } from "@/lib/data/product-costs";
import { marginPercent, summarizeMargin } from "@/lib/margin";
import { parsePosFilter, reportPaymentMethods, salePayments, reportChannels, summarizePosSales, toCsv } from "@/lib/pos";
import { orderNumber } from "@/lib/shop";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff" };
const chileDateTime = (iso: string) => new Intl.DateTimeFormat("es-CL", {
  timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
}).format(new Date(iso));

export async function GET(request: Request) {
  if (!(await getAdminUser())) return new Response("No autorizado.", { status: 401, headers });
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const filter = parsePosFilter(params);
  try {
    const sales = await listSalesInRange(filter);
    let rows: (string | number)[][];
    let name: string;
    if (params.vista === "productos") {
      const { products } = summarizePosSales(sales, filter.from, filter.to);
      const margins = summarizeMargin(sales, await listCostHistory()).products;
      rows = [["Producto", "Tipo", "Unidades", "Venta antes de descuentos (CLP)", "Costo (CLP)", "Ganancia bruta (CLP)", "Margen %"],
        ...products.map(p => [p.name, p.type === "free" ? "Ítem libre" : p.type === "pokemon-single" ? "Carta Pokémon" : "Producto", p.units, p.total,
          ...(line => line ? [line.cost, line.profit, marginPercent(line) ?? ""] : ["", "", ""])(margins.get(p.key))])];
      name = "productos";
    } else {
      rows = [["N° venta", "Canal", "Fecha", "Estado", "Medio de pago", "N° boleta", "Vendedor", "Producto", "Cantidad", "Precio unitario", "Total línea", "Subtotal venta", "Descuento venta", "Total venta", "Nota", "Motivo anulación"]];
      for (const sale of sales) sale.items.forEach((item, index) => rows.push([
        sale.order_id ? orderNumber(sale.order_id) : sale.number, reportChannels[sale.channel], chileDateTime(sale.created_at), sale.status === "voided" ? "Anulada" : "Completada",
        salePayments(sale).map(part => salePayments(sale).length > 1 ? `${reportPaymentMethods[part.method]} ${part.amount}` : reportPaymentMethods[part.method]).join(" + "), sale.receipt_number, sale.seller_name,
        item.name, item.quantity, item.unit_price_clp, item.quantity * item.unit_price_clp,
        index === 0 ? sale.subtotal_clp : "", index === 0 ? sale.discount_clp : "", index === 0 ? sale.total_clp : "",
        index === 0 ? sale.note : "", index === 0 ? sale.void_reason : "",
      ]));
      name = "ventas";
    }
    return new Response(toCsv(rows), { headers: {
      ...headers,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="posada-${name}-${filter.from}_${filter.to}.csv"`,
    } });
  } catch {
    return new Response("No se pudo generar el archivo. Inténtalo nuevamente.", { status: 503, headers });
  }
}
