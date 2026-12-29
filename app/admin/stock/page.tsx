import { Download, PackagePlus } from "lucide-react";
import Link from "next/link";
import { saveCostAction, saveMinStockAction } from "@/app/admin/stock/actions";
import { requireAdmin } from "@/lib/auth/admin";
import { InlineNumber } from "@/components/inline-number";
import { listPosCatalog } from "@/lib/data/pos";
import { listCurrentCosts } from "@/lib/data/product-costs";
import type { PosCatalogItem } from "@/lib/pos";
import { filterStock, parseStockView, stockViews, summarizeStock, type StockView } from "@/lib/stock-view";

export const metadata = { title: "Stock", robots: { index: false } };
export const dynamic = "force-dynamic";

const clp = (n: number) => new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" }).format(n);
const shown = 200;

export default async function StockPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const { view, query } = parseStockView(await searchParams);
  let catalog: PosCatalogItem[] = [], failed = false;
  let costs = new Map<string, number>();
  try { [catalog, costs] = await Promise.all([listPosCatalog(), listCurrentCosts()]); } catch { failed = true; }
  const summary = summarizeStock(catalog), items = filterStock(catalog, view, query);
  const href = (path: string, next: StockView) => `${path}?${new URLSearchParams({ ver: next, ...(query ? { q: query } : {}) })}`;
  return <div className="grid gap-6 p-4 sm:p-8">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-4xl">Stock</h1><p className="mt-1 text-sm text-muted-foreground">Lo que queda ahora, en el local y en la web.</p></div>
      <div className="flex flex-wrap gap-2">
        <Link href="/admin/entradas" prefetch={false} className="pdh-button-primary h-10 px-4"><PackagePlus aria-hidden="true" className="size-4" /> Llegadas y conteo</Link>
        <a href={href("/admin/stock/exportar", view)} className="pdh-button-secondary h-10 px-4"><Download aria-hidden="true" className="size-4" /> Excel (CSV)</a>
      </div>
    </header>
    {failed ? <p role="alert" className="text-sm text-destructive">No se pudo cargar el stock.</p> : <>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="pdh-panel p-4"><dt className="text-xs font-semibold text-muted-foreground">Unidades en el local</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{summary.units.toLocaleString("es-CL")}</dd></div>
        <div className="pdh-panel p-4"><dt className="text-xs font-semibold text-muted-foreground">Valor a precio de venta</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{clp(summary.value)}</dd></div>
      </dl>
      {summary.counts["sin-cargar"] > 0 && <p className="text-sm text-muted-foreground">Estos totales no incluyen los productos sin stock cargado ({summary.counts["sin-cargar"]}).</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filtro" className="flex flex-wrap gap-2">{(Object.keys(stockViews) as StockView[]).map(key => <Link key={key} href={href("/admin/stock", key)} prefetch={false} aria-current={view === key ? "page" : undefined}
          className={`rounded-full border px-4 py-2 text-sm font-semibold ${view === key ? "border-primary bg-primary text-primary-foreground" : "border-input hover:bg-secondary"}`}>{stockViews[key]} ({summary.counts[key]})</Link>)}</nav>
        <form method="get" className="flex gap-2"><input type="hidden" name="ver" value={view} /><input type="search" name="q" defaultValue={query} maxLength={80} placeholder="Nombre o código" aria-label="Buscar" className="h-10 rounded-lg border border-input bg-background px-3 text-sm" /><button className="pdh-button-secondary h-10 px-4">Buscar</button></form>
      </div>
      {view === "reponer" && <p className="text-sm text-muted-foreground">Productos agotados o que llegaron a su mínimo. Cambia el mínimo en la columna de la derecha; vacío avisa solo al agotarse. No incluye cartas sueltas.</p>}
      <div className="pdh-panel overflow-x-auto p-0"><table className="w-full text-sm">
        <thead className="text-left text-xs text-muted-foreground"><tr><th className="p-3 font-semibold">Producto</th><th className="p-3 text-right font-semibold">Para vender</th><th className="p-3 text-right font-semibold">Apartado web</th><th className="p-3 text-right font-semibold">Precio</th><th className="p-3 text-right font-semibold">Costo con IVA</th><th className="p-3 text-right font-semibold">Mínimo</th></tr></thead>
        <tbody>{items.slice(0, shown).map(item => <tr key={`${item.type}:${item.id}`} className="border-t border-border">
          <td className="p-3"><b>{item.name}</b><span className="block text-xs text-muted-foreground">{item.detail}{item.published ? "" : " · oculto en la web"}</span></td>
          <td className={`p-3 text-right font-semibold tabular-nums ${item.stock === 0 ? "text-destructive" : ""}`}>{item.stock ?? "Sin cargar"}</td><td className="p-3 text-right tabular-nums">{item.reserved || "—"}</td><td className="p-3 text-right tabular-nums">{item.price === null ? "Sin precio" : clp(item.price)}</td>
          <td className="p-3 text-right">{item.type === "product" ? <InlineNumber key={costs.get(item.id)} id={item.id} label={`Costo de ${item.name}`} value={costs.get(item.id) ?? null} digits={8} wide save={saveCostAction} /> : "—"}</td>
          <td className="p-3 text-right">{item.type === "product" ? <InlineNumber key={item.minStock} id={item.id} label={`Mínimo de ${item.name}`} value={item.minStock ?? null} digits={5} save={saveMinStockAction} /> : "—"}</td></tr>)}
          {!items.length && <tr><td colSpan={6} className="p-3 text-muted-foreground">No hay productos aquí.</td></tr>}</tbody></table></div>
      {items.length > shown && <p className="text-sm text-muted-foreground">Se muestran {shown} de {items.length}. Busca por nombre o descarga el Excel para ver todos.</p>}
    </>}
  </div>;
}
