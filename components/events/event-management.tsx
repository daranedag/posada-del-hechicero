"use client";

import { AdminActionForm } from "@/components/admin-action-form";
import { useActionState } from "react";
import { manageEventAction } from "@/app/admin/eventos/actions";
import { dayLabel } from "@/lib/events/calendar";

export function EventManagement({ id, version, date, recurring, hasOccurrence, hasTournament }: {
  id: string;
  version: string;
  date: string;
  recurring: boolean;
  hasOccurrence: boolean;
  hasTournament: boolean;
}) {
  const [state, action, pending] = useActionState(manageEventAction, { message: "" });
  const selectedDay = dayLabel(date);
  const operations = recurring ? [
    { value: "delete-occurrence", label: "Eliminar solo esta fecha", confirmation: `¿Eliminar la sesión del ${selectedDay} del calendario? El resto de las fechas se conservará.` },
    { value: "occurrence", label: "Cancelar solo esta fecha", confirmation: `¿Cancelar únicamente la sesión del ${selectedDay}?` },
    { value: "future", label: "Cancelar desde esta fecha", confirmation: `¿Cancelar desde el ${selectedDay}, inclusive? Las fechas anteriores se conservarán.` },
  ] : [
    { value: "cancel", label: "Cancelar evento", confirmation: hasTournament
      ? "¿Cancelar el evento y cerrar la inscripción de su torneo?"
      : "¿Cancelar este evento?" },
  ];

  return (
    <section id="gestionar-evento" className="pdh-panel mt-7 grid scroll-mt-28 gap-3 p-5 sm:p-8" aria-labelledby="event-management-title">
      <h2 id="event-management-title" className="text-2xl">Cancelar o eliminar</h2>
      {recurring && hasOccurrence && <p className="text-sm text-muted-foreground">Fecha seleccionada: {selectedDay}.</p>}
      <p className="text-sm text-muted-foreground">
        {recurring ? "Eliminar solo esta fecha la oculta completamente del calendario. Cancelarla conserva la sesión marcada como cancelada. Eliminar la programación borra todas sus fechas." : "Al eliminar el evento se borra del calendario."}
        {hasTournament && " El torneo vinculado se conserva al eliminar el evento."}
      </p>
      <AdminActionForm action={action} className="grid gap-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="updated_at" value={version} />
        <input type="hidden" name="date" value={date} />
        <div className="flex flex-wrap gap-2">
          {hasOccurrence && operations.map(({ value, label, confirmation }) => (
            <button key={value} type="submit" name="operation" value={value} disabled={pending}
              className={`pdh-button-secondary disabled:opacity-50 ${value === "delete-occurrence" ? "border-destructive/40 text-destructive" : ""}`}
              onClick={event => { if (!window.confirm(confirmation)) event.preventDefault(); }}>
              {label}
            </button>
          ))}
          <button type="submit" name="operation" value="delete" disabled={pending}
            className="inline-flex h-11 items-center rounded-full border border-destructive/40 px-6 text-sm font-bold text-destructive hover:bg-destructive/10 disabled:opacity-50"
            onClick={event => {
              if (!window.confirm(recurring ? "¿Eliminar toda la programación y sus fechas anteriores?" : "¿Eliminar este evento definitivamente?")) event.preventDefault();
            }}>
            {recurring ? "Eliminar programación" : "Eliminar evento"}
          </button>
        </div>
        {pending && <p role="status" className="text-sm">Aplicando cambio…</p>}
        {state.message && <p role="alert" className="text-sm font-semibold text-destructive">{state.message}</p>}
      </AdminActionForm>
    </section>
  );
}
