import { CalendarClock, MapPin, ShieldCheck } from "lucide-react";
import { notFound } from "next/navigation";
import { DeckSubmissionForm } from "@/components/deck-submission-form";
import { formatChileDate, isFutureDate } from "@/lib/dates";
import { getTournamentByCode } from "@/lib/data/catalog";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const tournament = await getTournamentByCode(code);
  if (!tournament) return { title: "Torneo no encontrado" };
  return {
    title: `Inscripción · ${tournament.name}`,
    description: `Inscríbete en ${tournament.name} (${tournament.format_code}) en Posada del Hechicero, Valdivia. Revisa la fecha, el lugar y envía tu lista.`,
    alternates: { canonical: `/torneos/${tournament.code}` },
  };
}

export default async function TournamentPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const tournament = await getTournamentByCode(code);
  if (!tournament) notFound();
  const canSubmit = tournament.status === "open" && isFutureDate(tournament.submission_deadline);
  return (
    <section className="pdh-container py-12 sm:py-16">
      <div className="mb-8 rounded-[1.25rem] pdh-art bg-brand-night p-7 text-brand-parchment sm:p-10">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-lavender"><ShieldCheck className="size-4" /> {tournament.format_code} · Código {tournament.code}</div>
        <h1 className="mt-4 text-balance text-4xl leading-none sm:text-5xl">{tournament.name}</h1>
        <div className="mt-6 grid gap-3 text-sm text-white/90 sm:grid-cols-2">
          <p className="flex items-center gap-2"><CalendarClock className="size-4 text-brand-lavender" /> Torneo: {formatChileDate(tournament.starts_at)}</p>
          <p className="flex items-center gap-2"><MapPin className="size-4 text-brand-lavender" /> {tournament.location}</p>
          <p className="flex items-center gap-2 sm:col-span-2"><CalendarClock className="size-4 text-brand-lavender" /> Cierre de listas: {formatChileDate(tournament.submission_deadline)}</p>
        </div>
        {tournament.public_notes && <p className="mt-6 border-t border-white/10 pt-5 text-sm leading-6 text-white/65">{tournament.public_notes}</p>}
      </div>
      {canSubmit ? <DeckSubmissionForm code={tournament.code} formatCode={tournament.format_code} /> : <div className="pdh-panel p-8 text-center"><h2 className="text-3xl">La recepción de listas está cerrada.</h2><p className="mt-3 text-sm text-muted-foreground">Consulta al organizador si necesitas corregir algún dato.</p></div>}
    </section>
  );
}
