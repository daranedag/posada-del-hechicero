import { ChevronDown } from "lucide-react";
import { assignBarcodeAction } from "@/app/admin/caja/actions";
import { StockEntryForm } from "@/components/stock-entry-form";
import { requireAdmin } from "@/lib/auth/admin";
import { listPosCatalog } from "@/lib/data/pos";
import { listStockEntries } from "@/lib/data/stock-entries";
import { formatChileDate } from "@/lib/dates";
import type { PosCatalogItem } from "@/lib/pos";
import { stockEntryKinds, type StockEntry } from "@/lib/stock-entries";
import { saveStockEntryAction } from "./actions";

export const metadata = { title: "Entrada de mercadería", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function StockEntriesPage() {
  await requireAdmin();
  let catalog: PosCatalogItem[] = [], entries: StockEntry[] = [], failed = false;
  try { [catalog, entries] = await Promise.all([listPosCatalog(), listStockEntries()]); } catch { failed = true; }
  return (
    <div className="grid gap-6 p-4 sm:p-8">
      <header>
        <h1 className="text-4xl">Entrada de mercadería</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Escanea lo que llega o cuenta lo que tienes. El stock se actualiza en la caja y en la web al guardar.</p>
      </header>
      {failed ? <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-950 dark:border-red-900 dark:bg-red-950/40 dark:text-red-100">No se pudo cargar esta página. Puede faltar aplicar la migración de entradas.</p> : <>
        <StockEntryForm catalog={catalog} save={saveStockEntryAction} assign={assignBarcodeAction} />
        <section className="pdh-panel p-4 sm:p-5">
          <h2 className="text-xl">Últimos movimientos</h2>
          <ul className="mt-3 grid gap-2">
            {entries.map(entry => <li key={entry.id} className="rounded-lg border border-border">
              <details>
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <span><b>{stockEntryKinds[entry.kind]} N° {entry.number}</b> · {formatChileDate(entry.created_at)}{entry.user_name ? ` · ${entry.user_name}` : ""}{entry.note ? ` · ${entry.note}` : ""}</span>
                  <span className="flex items-center gap-1 text-muted-foreground">{entry.items.length} {entry.items.length === 1 ? "producto" : "productos"} <ChevronDown aria-hidden="true" className="size-4" /></span>
                </summary>
                <div className="overflow-x-auto border-t border-border px-3 pb-3">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-2 font-semibold">Producto</th><th className="py-2 text-right font-semibold">{entry.kind === "entrada" ? "Llegaron" : "Contaste"}</th><th className="py-2 text-right font-semibold">Antes</th><th className="py-2 text-right font-semibold">Después</th></tr></thead>
                    <tbody>{entry.items.map(item => <tr key={`${item.type}:${item.id}`} className="border-t border-border">
                      <td className="py-1.5 pr-2">{item.name}</td><td className="py-1.5 text-right tabular-nums">{item.quantity}</td>
                      <td className="py-1.5 text-right tabular-nums">{item.before ?? "Sin cargar"}</td><td className="py-1.5 text-right font-semibold tabular-nums">{item.after}</td></tr>)}</tbody>
                  </table>
                </div>
              </details>
            </li>)}
            {!entries.length && <li className="text-sm text-muted-foreground">Todavía no hay movimientos.</li>}
          </ul>
        </section>
      </>}
    </div>
  );
}
