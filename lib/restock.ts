import type { PosCatalogItem, PosSale } from "@/lib/pos";

export const restockPeriods = { "7": "7 días", "14": "14 días", "30": "30 días", "60": "60 días" } as const;
export type RestockDays = keyof typeof restockPeriods;
export interface RestockLine { id: string; name: string; group: string; barcode: string | null; stock: number; sold: number; suggested: number; cost: number | null }

/** Unidades vendidas por producto. Las anuladas no cuentan. */
export function soldUnits(sales: PosSale[]) {
  const units = new Map<string, number>();
  for (const sale of sales) if (sale.status === "completed")
    for (const item of sale.items) if (item.type === "product" && item.id) units.set(item.id, (units.get(item.id) ?? 0) + item.quantity);
  return units;
}

/** Qué comprar para volver a tener lo que se vendió en el período, o el mínimo del producto si es mayor. Sin proyecciones: solo ventas reales. */
export function restockList(catalog: PosCatalogItem[], sold: Map<string, number>, costs: Map<string, number>): RestockLine[] {
  return catalog.flatMap(item => {
    if (item.type !== "product" || item.stock === null) return [];
    const units = sold.get(item.id) ?? 0, suggested = Math.max(units, item.minStock ?? 0) - item.stock;
    if (suggested <= 0) return [];
    return [{ id: item.id, name: item.name, group: item.detail || "Otros", barcode: item.barcode, stock: item.stock, sold: units, suggested, cost: costs.get(item.id) ?? null }];
  }).sort((a, b) => a.group.localeCompare(b.group, "es") || b.sold - a.sold || a.name.localeCompare(b.name, "es"));
}

/** Costo estimado del pedido; `missing` = productos sin costo cargado. */
export const restockCost = (lines: RestockLine[]) => lines.reduce((sum, line) => ({ total: sum.total + (line.cost ?? 0) * line.suggested, missing: sum.missing + Number(line.cost === null) }), { total: 0, missing: 0 });

/** Texto para pegar en WhatsApp o correo. No lleva costos. */
export const restockText = (lines: RestockLine[]) => lines.map(line => `${line.suggested} × ${line.name}`).join("\n");

export function parseRestock(params: Record<string, string | string[] | undefined>) {
  const one = (key: string) => { const value = params[key]; return (Array.isArray(value) ? value[0] : value ?? "").trim(); };
  const days = one("dias");
  return { days: (days in restockPeriods ? days : "30") as RestockDays, group: one("tipo").slice(0, 120) };
}
