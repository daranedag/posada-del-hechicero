import { EVENT_ZONE, occurrenceStatus, type EventOccurrence } from "./calendar.ts";

const siteUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://www.posadadelhechicero.cl";

export function canAddToCalendar(event: EventOccurrence, now: number): boolean {
  return event.status === "published" && !event.cancelled &&
    Number.isFinite(Date.parse(event.starts_at)) && occurrenceStatus(event, now) !== "Finalizado";
}

function calendarDetails(event: EventOccurrence) {
  const start = new Date(event.starts_at);
  const endTime = event.ends_at ? Date.parse(event.ends_at) : NaN;
  const hasEnd = Number.isFinite(endTime) && endTime > start.getTime();
  const end = new Date(hasEnd ? endTime : start.getTime() + 60 * 60 * 1000);
  const description = [event.description];
  if (!hasEnd) description.push("Hora de término por confirmar. Duración de 1 hora solo como referencia.");
  if (event.registration_url) {
    try {
      const registration = new URL(event.registration_url, siteUrl);
      if (["https:", "http:"].includes(registration.protocol)) description.push(`Inscripción: ${registration.href}`);
    } catch { /* Ignore invalid legacy registration URLs. */ }
  }
  return { start, end, description: description.filter(Boolean).join("\n\n") };
}

// UTC instants preserve the exact occurrence across Chilean daylight saving changes.
function calendarDate(value: Date): string {
  return value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function googleCalendarUrl(event: EventOccurrence): string {
  const { start, end, description } = calendarDetails(event);
  const params = new URLSearchParams({ action: "TEMPLATE", text: event.title,
    dates: `${calendarDate(start)}/${calendarDate(end)}`, ctz: EVENT_ZONE,
    details: description, location: event.location });
  return `https://calendar.google.com/calendar/render?${params}`;
}

export function outlookCalendarUrl(event: EventOccurrence): string {
  const { start, end, description } = calendarDetails(event);
  const params = new URLSearchParams({ path: "/calendar/action/compose", rru: "addevent",
    subject: event.title, startdt: start.toISOString(), enddt: end.toISOString(),
    body: description, location: event.location });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params}`;
}

export function calendarFileHref(event: EventOccurrence): string {
  return `/calendario/${encodeURIComponent(event.id)}/${encodeURIComponent(event.occurrence_date)}/evento.ics`;
}

// RFC 5545 TEXT values must escape line breaks, semicolons, commas and backslashes.
function icalText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");
}

// Fold at 75 UTF-8 octets without splitting multibyte characters.
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  let result = "";
  let length = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (length + size > 75) {
      result += "\r\n ";
      length = 1;
    }
    result += character;
    length += size;
  }
  return result;
}

export function createCalendarFile(event: EventOccurrence, generatedAt = new Date()): string {
  const { start, end, description } = calendarDetails(event);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Posada del Hechicero//Calendario de eventos//ES", "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT", `UID:${icalText(`${event.id}-${event.occurrence_date}@posadadelhechicero.cl`)}`,
    `DTSTAMP:${calendarDate(generatedAt)}`, `DTSTART:${calendarDate(start)}`, `DTEND:${calendarDate(end)}`,
    `SUMMARY:${icalText(event.title)}`, `DESCRIPTION:${icalText(description)}`, `LOCATION:${icalText(event.location)}`,
    "END:VEVENT", "END:VCALENDAR",
  ];
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}
