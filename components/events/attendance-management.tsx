import { AdminActionForm } from "@/components/admin-action-form";
import { readEventAttendees } from "@/lib/data/portal-events";
import { occurrenceStatus, type EventOccurrence } from "@/lib/events/calendar";
import { verifyAttendanceByEmailAction, verifyEventAttendanceAction } from "@/app/admin/eventos/asistencia-actions";

export async function EventAttendanceManagement({event,status}:{event:EventOccurrence;status?:string}) {
  const attendees=await readEventAttendees(event.id,event.occurrence_date);
  // Server-side request-time snapshot, never rendered from a client clock.
  // eslint-disable-next-line react-hooks/purity
  const canVerify=!event.tournament_id&&!event.cancelled&&event.status!=="draft"&&occurrenceStatus(event,Date.now())==="Finalizado";
  return <section id="asistencia" className="pdh-panel mt-6 p-5 sm:p-6 scroll-mt-28">
    <h2 className="text-2xl">Asistencia del gremio</h2>
    <p className="mt-2 text-sm text-muted-foreground">{event.tournament_id?"Esta actividad está vinculada a un torneo. La XP se calcula desde sus resultados, no desde esta lista.":"Las intenciones de asistir no reservan cupos. Verifica quién participó realmente después de finalizar la actividad para otorgar XP."}</p>
    {status && <p role="status" className="mt-3 text-sm">{status==="guardada"?"Asistencia actualizada.":status==="cuenta"?"No se pudo registrar la asistencia. Comprueba el correo verificado de Mi Posada y la fecha.":"No se pudo actualizar la asistencia."}</p>}
    {!attendees.length?<p className="mt-4 text-sm text-muted-foreground">Ningún usuario ha marcado su intención de asistir a esta fecha.</p>:
      <ul className="mt-4 grid gap-3">{attendees.map(a=><li key={a.userId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
        <div className="min-w-0"><p className="break-words font-bold">{a.name}</p><p className="break-all text-xs text-muted-foreground">{a.email}</p><p className="mt-1 text-xs">{a.attended?"Asistencia verificada":"Intención de asistir"}</p></div>
        {(canVerify||a.attended)&&<AdminActionForm action={verifyEventAttendanceAction}>
          <input type="hidden" name="eventId" value={event.id}/><input type="hidden" name="date" value={event.occurrence_date}/><input type="hidden" name="userId" value={a.userId}/><input type="hidden" name="attended" value={a.attended?"no":"yes"}/>
          <button className={a.attended?"pdh-button-secondary":"pdh-button-primary"}>{a.attended?"Retirar verificación":"Confirmar asistencia"}</button>
        </AdminActionForm>}
      </li>)}</ul>}
    {canVerify && <AdminActionForm action={verifyAttendanceByEmailAction} className="mt-5 grid gap-2 border-t border-border pt-4">
      <p className="text-sm font-bold">Registrar a alguien que asistió sin marcar intención</p>
      <input type="hidden" name="eventId" value={event.id}/><input type="hidden" name="date" value={event.occurrence_date}/>
      <div className="flex flex-wrap gap-2"><input type="email" name="email" required maxLength={254} aria-label="Correo verificado de Mi Posada" placeholder="Correo de su cuenta" className="pdh-input min-w-0 flex-1"/>
        <button type="submit" className="pdh-button-secondary">Confirmar asistencia</button></div>
      <p className="text-xs text-muted-foreground">Solo para asistentes cuya identidad hayas comprobado presencialmente.</p>
    </AdminActionForm>}
  </section>;
}
