import { isDate } from "@/lib/events/calendar";
import { canAddToCalendar, createCalendarFile } from "@/lib/events/calendar-export";
import { getPublicEventOccurrence } from "@/lib/events/data";

export const runtime = "nodejs";

const responseHeaders = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff" };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request, { params }: { params: Promise<{ id: string; date: string }> }) {
  const { id, date } = await params;
  const notFound = () => new Response("Evento no disponible.", { status: 404, headers: responseHeaders });
  if (!uuidPattern.test(id) || !isDate(date)) return notFound();

  try {
    const event = await getPublicEventOccurrence(id, date);
    if (!event || !canAddToCalendar(event, Date.now())) return notFound();
    const download = new URL(request.url).searchParams.get("descargar") === "1";
    return new Response(createCalendarFile(event), { headers: {
      ...responseHeaders,
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="posada-evento-${date}.ics"`,
    } });
  } catch {
    return new Response("No se pudo generar el archivo del evento. Inténtalo nuevamente.", { status: 503, headers: responseHeaders });
  }
}
