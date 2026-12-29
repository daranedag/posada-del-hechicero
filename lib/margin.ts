import { posLineTotal, type PosSale } from "@/lib/pos";

export const maxCost = 99_999_999;
/** Historial por producto, del más antiguo al más nuevo. */
export type CostHistory = Map<string, { from: string; cost: number | null }[]>;

/** Costo vigente en esa fecha. Las ventas anteriores al primer costo cargado usan ese primero. */
export function costAt(history: CostHistory, productId: string, at: string): number | null {
  const entries = history.get(productId);
  if (!entries?.length) return null;
  const time = Date.parse(at);
  let current = entries[0];
  for (const entry of entries) if (Date.parse(entry.from) <= time) current = entry;
  return current.cost;
}

export interface Margin { revenue: number; cost: number; profit: number }
export interface MarginSummary extends Margin {
  /** Vendido sin costo conocido: queda fuera de la ganancia. */
  unknown: number;
  products: Map<string, Margin>;
}

/** Ganancia bruta: lo cobrado (con el descuento repartido entre las líneas) menos el costo. Las anuladas no suman. */
export function summarizeMargin(sales: PosSale[], history: CostHistory): MarginSummary {
  const products = new Map<string, Margin>();
  let revenue = 0, cost = 0, unknown = 0;
  for (const sale of sales) {
    if (sale.status !== "completed") continue;
    const share = sale.subtotal_clp > 0 ? sale.total_clp / sale.subtotal_clp : 1;
    for (const item of sale.items) {
      const paid = posLineTotal(item) * share;
      const unit = item.type === "product" && item.id ? costAt(history, item.id, sale.created_at) : null;
      if (unit === null) { unknown += paid; continue; }
      const spent = unit * item.quantity, key = `product:${item.id}`;
      const line = products.get(key) ?? { revenue: 0, cost: 0, profit: 0 };
      line.revenue += paid; line.cost += spent; line.profit += paid - spent; products.set(key, line);
      revenue += paid; cost += spent;
    }
  }
  const round = (value: Margin): Margin => ({ revenue: Math.round(value.revenue), cost: value.cost, profit: Math.round(value.profit) });
  return { ...round({ revenue, cost, profit: revenue - cost }), unknown: Math.round(unknown), products: new Map([...products].map(([key, value]) => [key, round(value)])) };
}

export const marginPercent = ({ revenue, profit }: Margin) => revenue > 0 ? Math.round((profit / revenue) * 100) : null;
