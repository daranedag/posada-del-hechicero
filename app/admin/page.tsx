import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CalendarDays, Globe2, Inbox, Layers, ShoppingCart, Wallet, ClipboardList, ChartNoAxesCombined } from "lucide-react";
import { getAdminDashboard, type DailyOrderActivity } from "@/lib/data/admin-dashboard";
import { requireAdmin } from "@/lib/auth/admin";
import { adminTournamentsHref, parseTournamentFilter, parseTournamentPage } from "@/lib/admin-tournament-filters";
import { clp } from "@/lib/shop";

export const metadata = { title: "Administración" };
export const dynamic = "force-dynamic";

const number = new Intl.NumberFormat("es-CL");
const date = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", timeZone: "UTC" });

function DailyActivity({ daily }: { daily: DailyOrderActivity[] }) {
  const max = Math.max(1, ...daily.flatMap(day => [day.requests, day.payments]));
  return <section className="pdh-panel min-w-0 p-5 sm:p-6" aria-labelledby="activity-title">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 id="activity-title" className="text-xl font-bold">Actividad de compras</h2><p className="mt-1 text-sm text-muted-foreground">Últimos 7 días · hora de Chile</p></div>
      <Link href="/admin/pedidos" className="inline-flex items-center gap-1 text-sm font-semibold text-link">Ver pedidos <ArrowRight className="size-4" aria-hidden="true" /></Link>
    </div>
    <div className="mt-5 grid gap-3">
      {daily.map(day => <div key={day.day} className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[4.5rem_minmax(0,1fr)]">
        <time dateTime={day.day} className="text-xs font-semibold text-muted-foreground sm:text-sm">{date.format(new Date(`${day.day}T12:00:00Z`))}</time>
        <div className="grid gap-1.5">
          {([{ label: "Solicitudes", value: day.requests, color: "bg-link" }, { label: "Pagos vigentes", value: day.payments, color: "bg-emerald-600 dark:bg-emerald-400" }]).map(bar => <div key={bar.label} className="flex items-center gap-2" aria-label={`${bar.label}: ${bar.value}`}>
            <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-secondary" aria-hidden="true"><div className={`h-full rounded-full ${bar.color}`} style={{ width: `${bar.value/max*100}%` }} /></div>
            <span className="w-7 shrink-0 text-right text-xs tabular-nums">{bar.value}</span>
          </div>)}
        </div>
      </div>)}
    </div>
    <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground"><span className="flex items-center gap-2"><span className="size-2.5 rounded-sm bg-link" /> Solicitudes</span><span className="flex items-center gap-2"><span className="size-2.5 rounded-sm bg-emerald-600 dark:bg-emerald-400" /> Pagos vigentes</span></div>
  </section>;
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ estado?: string; torneos?: string; pagina?: string }> }) {
  const { estado, torneos, pagina } = await searchParams;
  // Preserve old bookmarked tournament filters and old mutation redirects.
  if (torneos !== undefined || estado?.startsWith("torneo-") || estado === "jugador-error") {
    await requireAdmin();
    const href = adminTournamentsHref(parseTournamentFilter(torneos), parseTournamentPage(pagina));
    redirect(estado ? `${href}&estado=${encodeURIComponent(estado)}` : href);
  }
  const { orders, newMessages } = await getAdminDashboard();
  const preview = process.env.VERCEL_ENV === "preview";
  const cards = [
    { title: "Pedidos por atender", value: orders ? number.format(orders.attention) : "—", description: "Requieren gestión ahora", href: "/admin/pedidos?filtro=por-atender", icon: ShoppingCart, emphasis: true },
    { title: "Solicitudes recibidas", value: orders ? number.format(orders.requests) : "—", description: "Últimos 30 días", href: "/admin/pedidos?filtro=todos", icon: ClipboardList },
    { title: "Monto de pedidos pagados", value: orders ? clp(orders.paidTotal) : "—", description: orders ? `${number.format(orders.paid)} pedidos pagados vigentes · 30 días` : "Últimos 30 días", href: "/admin/pedidos?filtro=paid", icon: Wallet },
    { title: "Consultas nuevas", value: newMessages !== null ? number.format(newMessages) : "—", description: "Por revisar", href: "/admin/consultas", icon: Inbox },
  ];
  return <section className="pdh-container py-8 sm:py-12">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-3xl sm:text-4xl">Inicio</h1><p className="mt-2 text-sm text-muted-foreground">Resumen de la tienda</p></div>
      {preview && <span className="rounded-md border border-copper/40 bg-secondary px-3 py-1.5 text-xs font-semibold text-link">Preview · datos de prueba</span>}
    </header>
    {(!orders || newMessages === null) && <p role="status" className="mt-5 rounded-lg border border-border bg-card p-3 text-sm text-muted-foreground">Algunas métricas no están disponibles por ahora. Puedes seguir administrando la tienda.</p>}
    <div className="mt-6 grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
      {cards.map(({ title, value, description, href, icon: Icon, emphasis }) => <Link href={href} prefetch={false} key={href} className={`group min-w-0 rounded-xl border bg-card p-4 transition hover:border-copper/70 sm:p-5 ${emphasis ? "border-copper/50" : "border-border"}`}>
        <div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold text-muted-foreground">{title}</span><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-link"><Icon className="size-4" aria-hidden="true" /></span></div>
        <p className="mt-3 break-words text-2xl font-bold tabular-nums sm:text-3xl">{value}</p>
        <div className="mt-2 flex items-center justify-between gap-2"><span className="text-xs leading-5 text-muted-foreground">{description}</span><ArrowRight className="size-4 shrink-0 text-link transition group-hover:translate-x-0.5" aria-hidden="true" /></div>
      </Link>)}
    </div>
    <div className="mt-6 grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      {orders ? <DailyActivity daily={orders.daily} /> : <section className="pdh-panel p-5"><h2 className="text-xl font-bold">Actividad de compras</h2><p className="mt-2 text-sm text-muted-foreground">No disponible en este momento.</p></section>}
      <section className="pdh-panel flex min-w-0 flex-col p-5 sm:p-6"><div className="flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-link"><ChartNoAxesCombined className="size-5" aria-hidden="true" /></span><h2 className="text-xl font-bold">Visitas al sitio</h2></div><p className="mt-4 text-sm leading-6 text-muted-foreground">Las visitas públicas se registran en Metricool en producción. El panel aún no tiene acceso a esas estadísticas.</p><a href="https://app.metricool.com/" target="_blank" rel="noreferrer" className="mt-5 inline-flex w-fit items-center gap-2 text-sm font-semibold text-link">Consultar Metricool <ArrowRight aria-hidden="true" className="size-4" /></a></section>
    </div>
    <section className="mt-8" aria-labelledby="shortcuts-title"><h2 id="shortcuts-title" className="text-xl font-bold">Accesos rápidos</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {[{ href: "/admin/juegos-de-mesa", icon: Layers, title: "Inventario y catálogos" }, { href: "/admin/eventos", icon: CalendarDays, title: "Calendario de eventos" }, { href: "/admin/sitio", icon: Globe2, title: "Contenido del sitio" }].map(({ href, icon: Icon, title }) => <Link key={href} href={href} prefetch={false} className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-card p-4 text-sm font-semibold text-foreground hover:border-copper hover:bg-secondary"><Icon aria-hidden="true" className="size-5 shrink-0 text-link" /><span className="flex-1">{title}</span><ArrowRight aria-hidden="true" className="size-4 shrink-0 text-link" /></Link>)}
    </div></section>
  </section>;
}
