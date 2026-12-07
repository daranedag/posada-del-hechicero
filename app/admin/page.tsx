import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  ClipboardList,
  Globe2,
  Inbox,
  Plus,
  Users,
} from "lucide-react";
import { AdminNav } from "@/components/admin-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { formatChileDate } from "@/lib/dates";
import { adminDb } from "@/lib/db/admin";
import type { Tournament } from "@/lib/types";
import { adminTournamentsHref, parseTournamentFilter, parseTournamentPage, tournamentFilters, tournamentPageSize, tournamentStatusLabels } from "@/lib/admin-tournament-filters";

export const metadata = { title: "Administración" };
export const dynamic = "force-dynamic";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ estado?: string; torneos?: string; pagina?: string }> }) {
  await requireAdmin();
  const { estado, torneos, pagina } = await searchParams;
  const filter = parseTournamentFilter(torneos);
  const page = parseTournamentPage(pagina);
  const first = (page - 1) * tournamentPageSize;
  const tournamentQuery = adminDb.from("pdh_tournaments")
    .select("id,code,name,format_code,starts_at,submission_deadline,location,max_players,public_notes,status", { count: "exact" });
  if (filter !== "all") tournamentQuery.eq("status", filter);
  const [{ data: tournamentData, count, error: tournamentError }, { data: contactData }] = await Promise.all([
    tournamentQuery.order("starts_at", { ascending: false }).order("id").range(first, first + tournamentPageSize - 1),
    adminDb
      .from("pdh_contact_submissions")
      .select("id,status")
      .eq("status", "new")
      .limit(200),
  ]);
  const tournaments = (tournamentData ?? []) as unknown as Tournament[];
  const total = count ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / tournamentPageSize));
  const newMessages = contactData?.length ?? 0;
  const operationSucceeded = estado === "torneo-eliminado";

  return (
    <section className="pdh-container py-10 sm:py-14">
      <AdminNav />

      {estado && (
        <p className={`mb-6 rounded-lg border p-3 text-sm font-semibold ${operationSucceeded ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200" : "border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"}`}>
          {estado === "torneo-eliminado" ? "El torneo y todos sus datos asociados fueron eliminados." : estado === "jugador-error" ? "No pudimos eliminar al participante. Vuelve al torneo e inténtalo nuevamente." : "No pudimos eliminar el torneo. Inténtalo nuevamente."}
        </p>
      )}

      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div><p className="pdh-kicker">Panel privado</p><h1 className="mt-4 text-5xl leading-none">Administrar la Posada</h1></div>
        <p className="max-w-md text-sm leading-6 text-muted-foreground">Actualiza la portada, revisa el historial de consultas y administra los torneos.</p>
      </div>

      <div className="mt-9 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Link href="/admin/sitio" className="pdh-panel group flex min-h-52 flex-col justify-between p-6 transition hover:-translate-y-1 hover:border-copper/50 hover:shadow-lg">
          <span className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground"><Globe2 className="size-5" /></span>
          <span><span className="block font-display text-3xl font-semibold">Contenido del sitio</span><span className="mt-2 block text-sm leading-6 text-muted-foreground">Edita secciones, textos, enlaces y fotografías.</span><span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-link">Administrar <ArrowRight className="size-4 transition group-hover:translate-x-1" /></span></span>
        </Link>
        <Link href="/admin/eventos" className="pdh-panel group flex min-h-52 flex-col justify-between p-6 transition hover:-translate-y-1 hover:border-copper/50 hover:shadow-lg">
          <span className="grid size-11 place-items-center rounded-full bg-secondary text-link"><CalendarDays className="size-5" /></span>
          <span><span className="block font-display text-3xl font-semibold">Eventos</span><span className="mt-2 block text-sm leading-6 text-muted-foreground">Publica actividades semanales y fechas especiales en el calendario.</span><span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-link">Organizar agenda <ArrowRight className="size-4" /></span></span>
        </Link>
        <Link href="/admin/consultas" className="pdh-panel group flex min-h-52 flex-col justify-between p-6 transition hover:-translate-y-1 hover:border-copper/50 hover:shadow-lg">
          <span className="flex items-start justify-between"><span className="grid size-11 place-items-center rounded-full bg-secondary text-link"><Inbox className="size-5" /></span>{newMessages > 0 && <span className="rounded-full bg-brand-plum px-3 py-1 text-xs font-bold text-white">{newMessages} nueva{newMessages === 1 ? "" : "s"}</span>}</span>
          <span><span className="block font-display text-3xl font-semibold">Historial de consultas</span><span className="mt-2 block text-sm leading-6 text-muted-foreground">Revisa las consultas anteriores. Las nuevas se atienden en Instagram.</span><span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-link">Ver historial <ArrowRight className="size-4 transition group-hover:translate-x-1" /></span></span>
        </Link>
        <Link href="/admin/torneos/nuevo" className="pdh-panel group flex min-h-52 flex-col justify-between p-6 transition hover:-translate-y-1 hover:border-copper/50 hover:shadow-lg">
          <span className="grid size-11 place-items-center rounded-full bg-secondary text-ornament"><Plus className="size-5" /></span>
          <span><span className="block font-display text-3xl font-semibold">Nuevo torneo</span><span className="mt-2 block text-sm leading-6 text-muted-foreground">Crea el código y abre la inscripción de mazos.</span><span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-link">Crear torneo <ArrowRight className="size-4 transition group-hover:translate-x-1" /></span></span>
        </Link>
      </div>

      <div id="torneos" className="mt-14 flex scroll-mt-24 flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="pdh-kicker">Juego organizado</p><h2 className="mt-4 text-4xl leading-none">Torneos</h2></div>
        <p className="max-w-md text-sm leading-6 text-muted-foreground">El flujo de torneos, jugadores, listas y standings se mantiene disponible.</p>
      </div>

      <nav aria-label="Filtrar torneos por estado" className="mt-7 flex flex-wrap gap-2">
        {tournamentFilters.map(option => (
          <Link key={option.value} href={adminTournamentsHref(option.value)} prefetch={false}
            aria-current={filter === option.value ? "page" : undefined}
            className={filter === option.value ? "pdh-button-primary" : "pdh-button-secondary"}>{option.label}</Link>
        ))}
      </nav>
      {!tournamentError && <p className="mt-4 text-sm text-muted-foreground">{total} {total === 1 ? "torneo" : "torneos"}{filter !== "all" ? ` · ${tournamentFilters.find(option => option.value === filter)?.label}` : ""}</p>}
      <div className="mt-4 grid gap-4">
        {tournamentError ? <p role="alert" className="pdh-panel p-6 text-sm text-destructive">No pudimos cargar los torneos. Inténtalo nuevamente.</p> : tournaments.length ? tournaments.map((tournament) => (
          <Link href={`/admin/torneos/${tournament.id}`} key={tournament.id} className="pdh-panel group grid gap-5 p-6 transition hover:-translate-y-0.5 hover:border-copper/50 sm:grid-cols-[1fr_auto] sm:items-center">
            <div><div className="flex flex-wrap gap-2"><span className="rounded-full bg-secondary px-3 py-1 text-xs font-bold uppercase">{tournament.format_code}</span><span className="rounded-full border border-foreground/10 px-3 py-1 text-xs font-bold uppercase">{tournamentStatusLabels[tournament.status]}</span><span className="px-1 py-1 text-xs font-bold text-muted-foreground">{tournament.code}</span></div><h3 className="mt-3 text-3xl">{tournament.name}</h3><p className="mt-2 text-sm text-muted-foreground">{formatChileDate(tournament.starts_at)}</p></div>
            <span className="inline-flex items-center gap-2 text-sm font-bold text-link">Administrar <ArrowRight className="size-4 transition group-hover:translate-x-1" /></span>
          </Link>
        )) : <div className="pdh-panel flex min-h-56 flex-col items-center justify-center p-8 text-center">
          <ClipboardList className="size-9 text-ornament" />
          <h3 className="mt-5 text-2xl">{total > 0 ? "No hay torneos en esta página." : "No hay torneos en esta sección."}</h3>
          <p className="mt-2 text-sm text-muted-foreground">{filter === "open" ? "Los torneos finalizados siguen disponibles en su propio filtro." : "Puedes consultar otro estado o ver todos los torneos."}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {total > 0 && <Link href={adminTournamentsHref(filter)} className="pdh-button-secondary">Primera página</Link>}
            {filter !== "all" && <Link href={adminTournamentsHref("all")} className="pdh-button-secondary">Ver todos</Link>}
            <Link href="/admin/torneos/nuevo" className="pdh-button-primary">Crear torneo</Link>
          </div>
        </div>}
      </div>
      {!tournamentError && (lastPage > 1 || page > 1) && <nav aria-label="Páginas de torneos" className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {page > 1 && <Link href={adminTournamentsHref(filter, Math.min(page - 1, lastPage))} prefetch={false} className="pdh-button-secondary">Anterior</Link>}
        <span className="text-sm text-muted-foreground">Página {page} de {lastPage}</span>
        {page < lastPage && <Link href={adminTournamentsHref(filter, page + 1)} prefetch={false} className="pdh-button-secondary">Siguiente</Link>}
      </nav>}
      <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground"><Users className="size-4" /> Las listas de jugadores permanecen privadas y solo son visibles desde este panel.</div>
    </section>
  );
}
