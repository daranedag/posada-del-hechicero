import Link from "next/link";
import { BarChart3, Wallet } from "lucide-react";
import { PosTerminal } from "@/components/pos-terminal";
import { requireAdmin } from "@/lib/auth/admin";
import type { OpenCash } from "@/lib/cash";
import type { CreditOption } from "@/lib/credit";
import { getOpenCash } from "@/lib/data/cash";
import { listCreditOptions } from "@/lib/data/credit";
import { listPosCatalog, listTodaySales } from "@/lib/data/pos";
import { assignBarcodeAction, createSaleAction, lookupBarcodeAction, voidSaleAction } from "./actions";
import type { PosCatalogItem, PosSale } from "@/lib/pos";

export const metadata = { title: "Caja", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AdminPos() {
  await requireAdmin();
  let catalog: PosCatalogItem[] = [], sales: PosSale[] = [], cash: OpenCash | null = null, credits: CreditOption[] = [], dbError = false;
  try {
    [catalog, sales, cash, credits] = await Promise.all([listPosCatalog(), listTodaySales(), getOpenCash(), listCreditOptions()]);
  } catch {
    dbError = true;
  }
  const withoutStock = catalog.filter(item => item.stock === null).length;
  return (
    <div className="grid gap-6 p-4 sm:p-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl">Caja</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Ventas en la tienda física. Usan el mismo stock que la tienda online: lo que se vende aquí deja de estar disponible en la web al instante.
          </p>
        </div>
        <div className="flex flex-wrap gap-2"><Link href="/admin/caja/cierres" prefetch={false} className="pdh-button-secondary h-10 px-4"><Wallet aria-hidden="true" className="size-4" /> {cash ? "Caja abierta" : "Abrir caja"}</Link>
        <Link href="/admin/caja/ventas" prefetch={false} className="pdh-button-secondary h-10 px-4"><BarChart3 aria-hidden="true" className="size-4" /> Reporte de ventas</Link></div>
      </header>
      {dbError ? <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-950 dark:border-red-900 dark:bg-red-950/40 dark:text-red-100">
        No se pudo cargar la caja. Si es la primera vez, falta aplicar la migración de caja en la base de datos.</p>
        : <>
          {!cash && <p className="text-sm text-muted-foreground">La caja está cerrada: puedes vender igual, pero esa venta no entrará en ningún cierre.</p>}
          {withoutStock > 0 && <p className="text-sm text-muted-foreground">{withoutStock === 1 ? "1 producto todavía no tiene" : `${withoutStock} productos todavía no tienen`} stock cargado. Se pueden vender igual; cárgalo en «Llegadas y conteo».</p>}
          <PosTerminal catalog={catalog} todaySales={sales} credits={credits} actions={{ sell: createSaleAction, void: voidSaleAction, assign: assignBarcodeAction, lookup: lookupBarcodeAction }} />
        </>}
    </div>
  );
}
