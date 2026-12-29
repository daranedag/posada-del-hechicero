import { searchPosCatalog, type PosCatalogItem } from "@/lib/pos";

export const stockViews = { todos: "Todos", reponer: "Por reponer", "sin-cargar": "Sin cargar" } as const;
export type StockView = keyof typeof stockViews;
/** Igual que el límite de la columna min_stock. */
export const maxMinStock = 99_999;

const matches: Record<StockView, (item: PosCatalogItem) => boolean> = {
  todos: () => true,
  // Sin mínimo propio, solo se avisa al agotarse. Un single suele ser pieza única: agotarse no significa que haya que reponerlo.
  reponer: item => item.type === "product" && item.stock !== null && item.stock <= (item.minStock ?? 0),
  "sin-cargar": item => item.stock === null,
};

export function parseStockView(params: Record<string, string | string[] | undefined>) {
  const one = (key: string) => { const value = params[key]; return (Array.isArray(value) ? value[0] : value ?? "").trim(); };
  const view = one("ver");
  return { view: (view in stockViews ? view : "todos") as StockView, query: one("q").slice(0, 80) };
}

export function filterStock(catalog: PosCatalogItem[], view: StockView, query: string) {
  const items = (query ? searchPosCatalog(catalog, query, catalog.length) : catalog).filter(matches[view]);
  return view === "reponer" ? items.sort((a, b) => a.stock! - b.stock! || a.name.localeCompare(b.name, "es")) : items;
}

/** Unidades físicas (incluye las apartadas) valorizadas a precio de venta. */
export function summarizeStock(catalog: PosCatalogItem[]) {
  return catalog.reduce((sum, item) => {
    const units = (item.stock ?? 0) + item.reserved;
    return { units: sum.units + units, value: sum.value + units * (item.price ?? 0),
      counts: { todos: sum.counts.todos + 1, reponer: sum.counts.reponer + Number(matches.reponer(item)), "sin-cargar": sum.counts["sin-cargar"] + Number(matches["sin-cargar"](item)) } };
  }, { units: 0, value: 0, counts: { todos: 0, reponer: 0, "sin-cargar": 0 } });
}
