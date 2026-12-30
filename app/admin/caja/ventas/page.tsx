import Link from "next/link";
import { ChevronDown, Download, ScanBarcode } from "lucide-react";
import { PosVoidSale } from "@/components/pos-terminal";
import { PrintVoucherButton } from "@/components/voucher-print";
import { voidSaleAction } from "../actions";
import { requireAdmin } from "@/lib/auth/admin";
import { listSellers } from "@/lib/data/pos";
import { emptySalesReport, getSalesReport, reportPageSize } from "@/lib/data/pos-report";
import { marginPercent } from "@/lib/margin";
import { formatChileDate } from "@/lib/dates";
import {
  parsePosFilter, posFilterQuery, posRangePresets, reportChannels, reportPaymentMethods, salePaymentLabel,
  type ReportChannel, type ReportPaymentMethod,
} from "@/lib/pos";
import { orderNumber } from "@/lib/shop";

export const metadata = { title: "Reporte de ventas", robots: { index: false } };
export const dynamic = "force-dynamic";

const clp = (n: number) => new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" }).format(n);
const day = (value: string) => `${value.slice(8)}-${value.slice(5, 7)}-${value.slice(0, 4)}`;
const field = "h-10 rounded-lg border border-input bg-background px-3 text-sm";

export default async function AdminPosSales({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const params = await searchParams;
  const filter = parsePosFilter(params);
  const view = params.vista === "productos" ? "productos" : "boletas";
  const page = Math.min(100000, Math.max(1, Math.trunc(Number(params.pagina) || 1)));
  let report = emptySalesReport(filter), sellers: string[] = [], dbError = false;
  try {
    [report, sellers] = await Promise.all([getSalesReport(filter, view === "boletas" ? page : undefined), listSellers()]);
  } catch { dbError = true; }
  const { sales, summary, margin, saleCount, hasCosts } = report, percent = marginPercent(margin);
  const pages = Math.max(1, Math.ceil(saleCount/reportPageSize));
  const peak = Math.max(1, ...summary.series.map(point => point.total));
  const href = (extra: Record<string, string>) => `/admin/caja/ventas?${posFilterQuery(filter, extra)}`;
  const kpis = [
    ["Total vendido", clp(summary.total)],
    ["Ventas", String(summary.count)],
    ["Ticket promedio", clp(summary.average)],
    ["Unidades", String(summary.units)],
    ["Descuentos", clp(summary.discounts)],
  ];

  return (
    <div className="grid gap-6 p-4 sm:p-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl">Reporte de ventas</h1>
          <p className="mt-1 text-sm text-muted-foreground">{filter.from === filter.to ? day(filter.from) : `${day(filter.from)} al ${day(filter.to)}`}
            {filter.hourFrom || filter.hourTo ? ` · ${filter.hourFrom || "00:00"} a ${filter.hourTo || "23:59"}` : ""}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/caja" prefetch={false} className="pdh-button-secondary h-10 px-4"><ScanBarcode aria-hidden="true" className="size-4" /> Ir a la caja</Link>
          <a href={`/admin/caja/ventas/exportar?${posFilterQuery(filter, { vista: view })}`} className="pdh-button-secondary h-10 px-4"><Download aria-hidden="true" className="size-4" /> Exportar a Excel (CSV)</a>
        </div>
      </header>

      <nav aria-label="Tramos" className="flex flex-wrap gap-2">
        {posRangePresets.map(([key, label]) => <Link key={key} prefetch={false} href={`/admin/caja/ventas?${posFilterQuery({ ...filter, preset: key }, { vista: view })}`}
          aria-current={filter.preset === key ? "page" : undefined}
          className={`rounded-full border px-4 py-2 text-sm font-semibold ${filter.preset === key ? "border-primary bg-primary text-primary-foreground" : "border-input hover:bg-secondary"}`}>{label}</Link>)}
      </nav>

      <details className="pdh-panel p-4" open={filter.preset === "personalizado" || !!(filter.hourFrom || filter.hourTo || filter.channel || filter.payment || filter.seller || filter.query || filter.voided)}>
        <summary className="flex cursor-pointer items-center gap-2 font-semibold">Tramo personalizado y filtros <ChevronDown aria-hidden="true" className="size-4" /></summary>
        <form method="get" className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input type="hidden" name="vista" value={view} />
          <label className="grid gap-1 text-sm font-semibold">Desde<input type="date" name="desde" defaultValue={filter.from} required className={field} /></label>
          <label className="grid gap-1 text-sm font-semibold">Hasta<input type="date" name="hasta" defaultValue={filter.to} required className={field} /></label>
          <label className="grid gap-1 text-sm font-semibold">Desde la hora<input type="time" name="hora-desde" defaultValue={filter.hourFrom} className={field} /></label>
          <label className="grid gap-1 text-sm font-semibold">Hasta la hora<input type="time" name="hora-hasta" defaultValue={filter.hourTo} className={field} /></label>
          <label className="grid gap-1 text-sm font-semibold">Dónde se vendió
            <select name="canal" defaultValue={filter.channel} className={field}>
              <option value="">Local y online</option>
              {(Object.keys(reportChannels) as ReportChannel[]).map(key => <option key={key} value={key}>{reportChannels[key]}</option>)}
            </select></label>
          <label className="grid gap-1 text-sm font-semibold">Medio de pago
            <select name="pago" defaultValue={filter.payment} className={field}>
              <option value="">Todos</option>
              {(Object.keys(reportPaymentMethods) as ReportPaymentMethod[]).map(method => <option key={method} value={method}>{reportPaymentMethods[method]}</option>)}
            </select></label>
          <label className="grid gap-1 text-sm font-semibold">Vendedor
            <select name="vendedor" defaultValue={filter.seller} className={field}>
              <option value="">Todos</option>
              {sellers.map(seller => <option key={seller} value={seller}>{seller}</option>)}
            </select></label>
          <label className="grid gap-1 text-sm font-semibold">Producto o N° de boleta<input name="buscar" defaultValue={filter.query} maxLength={80} className={field} /></label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold"><input type="checkbox" name="anuladas" value="1" defaultChecked={filter.voided} className="size-4" /> Mostrar anuladas</label>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <button className="pdh-button-primary h-10 px-5">Aplicar</button>
            <Link href="/admin/caja/ventas" prefetch={false} className="pdh-button-secondary h-10 px-5">Limpiar</Link>
          </div>
        </form>
      </details>

      {dbError ? <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-950 dark:border-red-900 dark:bg-red-950/40 dark:text-red-100">No se pudieron cargar las ventas.</p> : <>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {kpis.map(([label, value]) => <div key={label} className="pdh-panel p-4"><dt className="text-xs font-semibold text-muted-foreground">{label}</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{value}</dd></div>)}
        </dl>
        <dl className="grid grid-cols-2 gap-3">
          {(Object.keys(reportChannels) as ReportChannel[]).map(key => <div key={key} className="pdh-panel flex flex-wrap items-baseline justify-between gap-2 p-4">
            <dt className="text-sm font-semibold">{reportChannels[key]} <span className="font-normal text-muted-foreground">({summary.channels[key].count})</span></dt>
            <dd className="text-xl font-bold tabular-nums">{clp(summary.channels[key].total)}</dd></div>)}
        </dl>
        {hasCosts && summary.count > 0 && <section aria-label="Ganancia" className="pdh-panel flex flex-wrap items-baseline justify-between gap-2 p-4">
          <h2 className="text-sm font-semibold">Ganancia bruta <span className="font-normal text-muted-foreground">(venta menos costo)</span></h2>
          <p className="text-2xl font-bold tabular-nums">{margin.revenue > 0 ? clp(margin.profit) : "Sin datos"}{percent !== null && <span className="text-base font-semibold text-muted-foreground"> · {percent} %</span>}</p>
          <p className="basis-full text-sm text-muted-foreground">{margin.revenue > 0 && `Costo de lo vendido: ${clp(margin.cost)}. No descuenta comisiones, sueldos ni otros gastos.`}{margin.unknown > 0 && ` No incluye ${clp(margin.unknown)} de productos sin costo cargado.`}</p>
        </section>}
        {view === "boletas" && (summary.channels.tienda.count + summary.voidedCount > 5000 || summary.channels.online.count + summary.voidedCount > 5000) && <p className="text-sm text-muted-foreground">El CSV detallado mantiene el límite de 5.000 ventas por canal; acota el tramo para exportar todos los detalles. Los totales y la navegación incluyen el tramo completo.</p>}
        {summary.voidedCount > 0 && <p className="text-sm text-muted-foreground">{summary.voidedCount} ventas anuladas o reembolsadas por {clp(summary.voidedTotal)} (no suman en los totales).</p>}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]">
          <section className="pdh-panel p-4 sm:p-5">
            <h2 className="text-xl">Ventas por {summary.bucket === "hora" ? "hora" : summary.bucket === "dia" ? "día" : "mes"}</h2>
            {summary.count ? <ol className="mt-4 grid gap-1.5">
              {summary.series.map(point => <li key={point.key} className="grid grid-cols-[3.5rem_minmax(0,1fr)_6.5rem] items-center gap-3 text-sm">
                <span className="tabular-nums text-muted-foreground">{point.label}</span>
                <span className="h-5 rounded bg-secondary" aria-hidden="true"><span className="block h-5 rounded bg-primary" style={{ width: `${(point.total / peak) * 100}%` }} /></span>
                <span className="text-right tabular-nums"><b>{clp(point.total)}</b> <span className="text-xs text-muted-foreground">({point.count})</span></span>
              </li>)}
            </ol> : <p className="mt-3 text-sm text-muted-foreground">No hay ventas en este tramo.</p>}
          </section>
          <section className="pdh-panel p-4 sm:p-5">
            <h2 className="text-xl">Medios de pago</h2>
            <ul className="mt-4 grid gap-2 text-sm">
              {summary.payments.length ? summary.payments.map(pay => <li key={pay.method} className="flex justify-between gap-3 border-b border-border pb-2">
                <span>{reportPaymentMethods[pay.method]} <span className="text-muted-foreground">({pay.count})</span></span>
                <b className="tabular-nums">{clp(pay.total)}</b></li>) : <li className="text-muted-foreground">Sin ventas.</li>}
            </ul>
          </section>
        </div>

        <section className="grid gap-3">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Detalle">
            {(["boletas", "productos"] as const).map(tab => <Link key={tab} role="tab" aria-selected={view === tab} prefetch={false} href={href({ vista: tab })}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${view === tab ? "bg-primary text-primary-foreground" : "border border-input hover:bg-secondary"}`}>
              {tab === "boletas" ? `Ventas (${saleCount})` : `Productos vendidos (${summary.products.length})`}</Link>)}
          </div>
          {view === "boletas" ? <ul className="grid gap-2">
            {sales.map(sale => <li key={sale.id} className={`pdh-panel p-0 ${sale.status === "voided" ? "opacity-70" : ""}`}>
              <details>
                <summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 text-sm">
                  <span className="min-w-0"><b>{sale.order_id ? `Online ${orderNumber(sale.order_id)}` : `N° ${sale.number}`}</b> · {formatChileDate(sale.created_at)} · {salePaymentLabel(sale)}
                    {sale.receipt_number ? ` · Boleta ${sale.receipt_number}` : ""}{sale.seller_name ? ` · ${sale.seller_name}` : ""}
                    {sale.status === "voided" && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-900 dark:bg-red-950 dark:text-red-200">Anulada</span>}</span>
                  <b className={`tabular-nums ${sale.status === "voided" ? "line-through" : ""}`}>{clp(sale.total_clp)}</b>
                </summary>
                <div className="border-t border-border px-4 pb-4 pt-3 text-sm">
                  <table className="w-full">
                    <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-1 font-semibold">Producto</th><th className="py-1 text-right font-semibold">Cant.</th><th className="py-1 text-right font-semibold">Precio</th><th className="py-1 text-right font-semibold">Total</th></tr></thead>
                    <tbody>{sale.items.map((item, index) => <tr key={index} className="border-t border-border">
                      <td className="py-1.5 pr-2">{item.name}{item.type === "free" ? " (ítem libre)" : ""}</td>
                      <td className="py-1.5 text-right tabular-nums">{item.quantity}</td>
                      <td className="py-1.5 text-right tabular-nums">{clp(item.unit_price_clp)}</td>
                      <td className="py-1.5 text-right tabular-nums">{clp(item.quantity * item.unit_price_clp)}</td></tr>)}</tbody>
                  </table>
                  {sale.discount_clp > 0 && <p className="mt-2 text-right">Descuento: −{clp(sale.discount_clp)}</p>}
                  {sale.note && <p className="mt-2 text-muted-foreground">Nota: {sale.note}</p>}
                  {sale.order_id ? <Link href={`/admin/pedidos?filtro=todos&pedido=${sale.order_id}`} prefetch={false} className="mt-2 inline-block text-xs font-semibold text-link hover:underline">Ver el pedido</Link>
                    : <><PrintVoucherButton sale={sale} /><PosVoidSale sale={sale} voidAction={voidSaleAction} /></>}
                </div>
              </details>
            </li>)}
            {!sales.length && <li className="text-sm text-muted-foreground">No hay ventas con estos filtros.</li>}
            {pages > 1 && <li className="flex flex-wrap items-center justify-between gap-3 text-sm">
              {page > 1 && <Link href={href({ vista: view, pagina: String(Math.min(pages,page-1)) })} prefetch={false} className="pdh-button-secondary px-3 py-2">Anterior</Link>}
              <span>Página {page} de {pages} · {saleCount} ventas</span>
              {page < pages && <Link href={href({ vista: view, pagina: String(page+1) })} prefetch={false} className="pdh-button-secondary px-3 py-2">Siguiente</Link>}
            </li>}
          </ul> : <div className="pdh-panel overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground"><tr><th className="p-3 font-semibold">Producto</th><th className="p-3 text-right font-semibold">Unidades</th><th className="p-3 text-right font-semibold">Venta (antes de descuentos)</th><th className="p-3 text-right font-semibold">Ganancia</th></tr></thead>
              <tbody>{summary.products.map(product => <tr key={product.key} className="border-t border-border">
                <td className="p-3">{product.name}{product.type === "free" ? " (ítem libre)" : ""}</td>
                <td className="p-3 text-right tabular-nums">{product.units}</td>
                <td className="p-3 text-right tabular-nums">{clp(product.total)}</td>
                <td className="p-3 text-right tabular-nums">{(line => line ? <>{clp(line.profit)} <span className="text-xs text-muted-foreground">({marginPercent(line) ?? 0} %)</span></> : <span className="text-muted-foreground">Sin costo</span>)(margin.products.get(product.key))}</td></tr>)}
                {!summary.products.length && <tr><td colSpan={4} className="p-3 text-muted-foreground">No hay productos vendidos en este tramo.</td></tr>}</tbody>
            </table>
          </div>}
        </section>
      </>}
    </div>
  );
}
