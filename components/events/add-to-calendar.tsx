import { CalendarPlus, ChevronDown, Download, ArrowUpRight } from "lucide-react";
import type { EventOccurrence } from "@/lib/events/calendar";
import { calendarFileHref, googleCalendarUrl, outlookCalendarUrl } from "@/lib/events/calendar-export";

export function AddToCalendar({ event }: { event: EventOccurrence }) {
  const icsHref = calendarFileHref(event);
  const linkClass = "flex min-h-11 items-center justify-between gap-3 rounded-md px-3 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring";

  return <details className="group min-w-0 sm:w-fit">
    <summary className="pdh-button-secondary w-full cursor-pointer list-none [&::-webkit-details-marker]:hidden sm:w-auto">
      <CalendarPlus className="size-4 shrink-0" aria-hidden="true" /> Agregar a mi calendario
      <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
    </summary>
    <div className="mt-2 grid gap-1 rounded-lg border border-input bg-card p-2">
      <a className={linkClass} href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer">Google Calendar <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" /></a>
      <a className={linkClass} href={icsHref}>Apple Calendar (iPhone, iPad y Mac) <CalendarPlus className="size-4 shrink-0" aria-hidden="true" /></a>
      <a className={linkClass} href={outlookCalendarUrl(event)} target="_blank" rel="noopener noreferrer">Outlook <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" /></a>
      <a className={linkClass} href={`${icsHref}?descargar=1`} download>Descargar archivo .ics <Download className="size-4 shrink-0" aria-hidden="true" /></a>
      <p className="px-3 pb-2 text-xs leading-relaxed text-muted-foreground">Confirma el evento en tu calendario. Si Apple Calendar descarga un archivo, ábrelo para agregarlo.</p>
    </div>
  </details>;
}
