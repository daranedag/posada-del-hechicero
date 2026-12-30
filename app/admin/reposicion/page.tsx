import Link from "next/link";
import { Download } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { requireAdmin } from "@/lib/auth/admin";
import { getRestock } from "@/lib/data/restock";
import { parseRestock, restockCost, restockPeriods, restockText, type RestockDays, type RestockLine } from "@/lib/restock";
import { clp } from "@/lib/shop";

export const metadata = { title: "Qué reponer", robots: { index: false } };
export const dynamic = "force-dynamic";

const chip = (active: boolean) => `rounded-full border px-4 py-2 text-sm font-semibold ${active ? "border-primary bg-primary text-primary-foreground" : "border-input hover:bg-secondary"}`;

export default async function RestockPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const { days, group } = parseRestock(await searchParams);
  let all: RestockLine[] = [], failed = false;
  try { all = await getRestock(days); } catch { failed = true; }
  const groups = [...new Set(all.map(line => line.group))], lines = group ? all.filter(line => line.group === group) : all, cost = restockCost(lines);
  const href = (path: string, next: { days?: RestockDays; group?: string }) => `${path}?${new URLSearchParams({ dias: next.days ?? days, ...((next.group ?? group) ? { tipo: next.group ?? group } : {}) })}`;
  return <div className="grid gap-6 p-4 sm:p-8">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-4xl">Qué reponer</h1><p className="mt-1 max-w-3xl text-sm text-muted-foreground">Lo que falta para volver a tener lo que vendiste en los últimos {restockPeriods[days]}, o el mínimo que pusiste en Stock si es mayor.</p></div>
      {lines.length > 0 && <div className="flex flex-wrap gap-2"><CopyButton key={`${days}${group}`} text={restockText(lines)} label="Copiar lista" />
        <a href={href("/admin/reposicion/exportar", {})} className="pdh-button-secondary h-10 px-4"><Download aria-hidden="true" className="size-4" /> Excel (CSV)</a></div>}
    </header>
    <nav aria-label="Ventas de los últimos" className="flex flex-wrap gap-2">{(["7", "14", "30", "60"] as const).map(key => <Link key={key} href={href("/admin/reposicion", { days: key })} prefetch={false} aria-current={key === days ? "page" : undefined} className={chip(key === days)}>{restockPeriods[key]}</Link>)}</nav>
    {failed ? <p role="alert" className="text-sm text-destructive">No se pudo cargar la lista.</p> : <>
      {(groups.length > 1 || group) && <nav aria-label="Tipo de producto" className="flex flex-wrap gap-2">
        <Link href={`/admin/reposicion?dias=${days}`} prefetch={false} aria-current={group ? undefined : "page"} className={chip(!group)}>Todo ({all.length})</Link>
        {groups.map(name => <Link key={name} href={href("/admin/reposicion", { group: name })} prefetch={false} aria-current={name === group ? "page" : undefined} className={chip(name === group)}>{name} ({all.filter(line => line.group === name).length})</Link>)}</nav>}
      {lines.length ? <>
        <p className="pdh-panel p-4"><span className="text-xs font-semibold text-muted-foreground">Costo estimado, con IVA</span><span className="block text-2xl font-bold tabular-nums">{clp(cost.total)}</span>
          {cost.missing > 0 && <span className="text-sm text-muted-foreground">No incluye {cost.missing === 1 ? "1 producto" : `${cost.missing} productos`} sin costo cargado.</span>}</p>
        <div className="pdh-panel overflow-x-auto p-0"><table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground"><tr><th className="p-3 font-semibold">Producto</th><th className="p-3 text-right font-semibold">Vendidos</th><th className="p-3 text-right font-semibold">Quedan</th><th className="p-3 text-right font-semibold">Comprar</th></tr></thead>
          <tbody>{lines.map(line => <tr key={line.id} className="border-t border-border"><td className="p-3"><b className="break-words">{line.name}</b><span className="block text-xs text-muted-foreground">{line.group}</span></td>
            <td className="p-3 text-right tabular-nums">{line.sold}</td><td className={`p-3 text-right tabular-nums ${line.stock === 0 ? "font-semibold text-destructive" : ""}`}>{line.stock}</td><td className="p-3 text-right text-base font-bold tabular-nums">{line.suggested}</td></tr>)}</tbody></table></div>
      </> : <p className="pdh-panel p-5 text-sm text-muted-foreground">No falta nada según estas ventas.</p>}
      <p className="text-sm text-muted-foreground">No incluye cartas sueltas ni lo que se agotó sin ventas en este período: eso está en <Link href="/admin/stock?ver=reponer" prefetch={false} className="font-semibold text-link hover:underline">Stock → Por reponer</Link>.</p>
    </>}
  </div>;
}
