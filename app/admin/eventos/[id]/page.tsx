import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminNav } from "@/components/admin-nav";
import { EventForm } from "@/components/events/event-form";
import { EventManagement } from "@/components/events/event-management";
import { requireAdmin } from "@/lib/auth/admin";
import { addDays, chileDate, isDate, occurrenceOn, occursOn } from "@/lib/events/calendar";
import { getAdminEvent, getDeletedEventDates, getEventException } from "@/lib/events/data";
import { EventAttendanceManagement } from "@/components/events/attendance-management";

export const metadata = { title: "Editar evento" };
export default async function EditEventPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ fecha?: string; asistencia?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const event = await getAdminEvent(id);
  if (!event) notFound();
  const { fecha, asistencia } = await searchParams;
  let date = chileDate(event.starts_at);
  if (event.recurrence_days?.length) {
    const today = chileDate();
    date = today > date && (!event.recurrence_until || today <= event.recurrence_until) ? today : date;
    for (let i = 0; i < 7 && !occursOn(event, date); i++) date = addDays(date, 1);
    if (!occursOn(event, date)) {
      date = chileDate(event.starts_at);
      for (let i = 0; i < 7 && !occursOn(event, date); i++) date = addDays(date, 1);
    }
  }
  if (fecha && isDate(fecha) && occursOn(event, fecha)) date = fecha;
  else if (event.recurrence_days?.length) {
    const deleted = await getDeletedEventDates(id);
    // Each omitted weekly date can delay the next valid session by at most a week.
    for (let i = 0; i <= 7 * (deleted.size + 1) && (!occursOn(event, date) || deleted.has(date)); i++) {
      if (event.recurrence_until && date >= event.recurrence_until) break;
      date = addDays(date, 1);
    }
  }
  const exception = event.recurrence_days?.length ? await getEventException(id, date) : null;
  const occurrence = occurrenceOn(event, date, exception ?? undefined);
  const formKey = `${id}:${date}:${event.updated_at}`;
  return (
    <section className="pdh-container max-w-4xl py-10">
      <AdminNav />
      <p className="pdh-kicker">Agenda de la Posada</p>
      <h1 className="mt-3 text-4xl">Editar evento</h1>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-muted-foreground">{event.title}{occurrence && ` · ${date}`}</p>
        <a href="#gestionar-evento" className="font-bold text-link hover:underline">Cancelar o eliminar</a>
      </div>
      {occurrence && <EventForm key={formKey} event={event} occurrence={occurrence} date={date} />}
      {!occurrence && <p className="pdh-panel mt-5 p-5 text-sm text-muted-foreground">Esta fecha fue eliminada o ya no pertenece a la programación. Selecciona otra fecha desde el calendario para editarla.</p>}
      <EventManagement key={formKey} id={id} version={event.updated_at} date={date}
        recurring={!!event.recurrence_days?.length} hasOccurrence={!!occurrence} hasTournament={!!event.tournament_id} />
      {occurrence && <EventAttendanceManagement event={occurrence} status={asistencia}/>}
    </section>
  );
}
