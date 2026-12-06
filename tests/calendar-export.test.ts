import assert from "node:assert/strict";
import test from "node:test";
import { occurrenceOn, type CalendarEvent, type EventException } from "../lib/events/calendar.ts";
import { canAddToCalendar, calendarFileHref, createCalendarFile, googleCalendarUrl, outlookCalendarUrl } from "../lib/events/calendar-export.ts";

const event: CalendarEvent = {
  id: "ff2c0032-a2c7-4332-babc-541631cb0bc3", slug: "commander", title: "Commander: Pokémon & Magic",
  description: "Trae tu mazo y disfruta la partida.", event_type: "magic", format_label: "Commander",
  starts_at: "2026-09-04T22:00:00Z", ends_at: "2026-09-05T05:00:00Z", location: "Posada del Hechicero, Valdivia",
  image_url: null, image_key: null, status: "published", recurrence_days: [5], recurrence_until: null,
  updated_at: "2026-09-01T12:00:00Z", registration_url: "/torneos/commander",
};
const occurrence = occurrenceOn(event, "2026-09-11")!;

test("Google and Outlook links use the selected occurrence's actual instants after Chile DST", () => {
  const google = new URL(googleCalendarUrl(occurrence));
  const outlook = new URL(outlookCalendarUrl(occurrence));
  assert.equal(google.host, "calendar.google.com");
  assert.equal(google.searchParams.get("action"), "TEMPLATE");
  assert.equal(google.searchParams.get("dates"), "20260911T210000Z/20260912T040000Z");
  assert.equal(google.searchParams.get("ctz"), "America/Santiago");
  assert.equal(google.searchParams.get("text"), occurrence.title);
  assert.equal(google.searchParams.get("location"), occurrence.location);
  assert.match(google.searchParams.get("details")!, /Inscripción: https?:\/\/[^\s]+\/torneos\/commander/);
  assert.equal(outlook.host, "outlook.live.com");
  assert.equal(outlook.searchParams.get("startdt"), "2026-09-11T21:00:00.000Z");
  assert.equal(outlook.searchParams.get("enddt"), "2026-09-12T04:00:00.000Z");
  assert.equal(outlook.searchParams.get("subject"), occurrence.title);
  assert.equal(outlook.searchParams.get("body"), google.searchParams.get("details"));
});

test("a recurring event exports only the selected date with its own stable UID", () => {
  const next = occurrenceOn(event, "2026-09-18")!;
  const timestamp = new Date("2026-09-01T12:00:00Z");
  const ics = createCalendarFile(occurrence, timestamp);
  const unfolded = ics.replace(/\r\n /g, "");
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
  assert.ok(ics.endsWith("END:VEVENT\r\nEND:VCALENDAR\r\n"));
  assert.match(unfolded, /DTSTAMP:20260901T120000Z\r\nDTSTART:20260911T210000Z\r\nDTEND:20260912T040000Z/);
  assert.match(unfolded, /UID:ff2c0032-a2c7-4332-babc-541631cb0bc3-2026-09-11@posadadelhechicero.cl\r\n/);
  assert.notEqual(unfolded.match(/UID:[^\r]+/)?.[0], createCalendarFile(next, timestamp).replace(/\r\n /g, "").match(/UID:[^\r]+/)?.[0]);
  assert.doesNotMatch(ics, /RRULE|RECURRENCE-ID/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) ?? []).length, 1);
  assert.equal(calendarFileHref(occurrence), `/calendario/${event.id}/2026-09-11/evento.ics`);
});

test("modified date uses the exception's updated details and dates", () => {
  const exception: EventException = { ...event, event_id: event.id, occurrence_date: "2026-09-11",
    title: "Commander especial", description: "Nueva descripción", starts_at: "2026-09-11T23:00:00Z",
    ends_at: "2026-09-12T01:00:00Z", location: "Nueva ubicación", cancelled: false };
  const modified = occurrenceOn(event, "2026-09-11", exception)!;
  const link = new URL(googleCalendarUrl(modified));
  const ics = createCalendarFile(modified).replace(/\r\n /g, "");
  assert.equal(link.searchParams.get("dates"), "20260911T230000Z/20260912T010000Z");
  assert.equal(link.searchParams.get("text"), exception.title);
  assert.equal(link.searchParams.get("location"), exception.location);
  assert.match(ics, /SUMMARY:Commander especial\r\n/);
  assert.match(ics, /LOCATION:Nueva ubicación\r\n/);
});

test("calendar export is available only for active, published occurrences", () => {
  const now = Date.parse("2026-09-10T20:00:00Z");
  assert.equal(canAddToCalendar(occurrence, now), true);
  assert.equal(canAddToCalendar(occurrence, Date.parse(occurrence.starts_at)), true);
  assert.equal(canAddToCalendar(occurrence, Date.parse(occurrence.ends_at!)), false);
  assert.equal(canAddToCalendar({ ...occurrence, cancelled: true }, now), false);
  assert.equal(canAddToCalendar({ ...occurrence, status: "draft" }, now), false);
  assert.equal(canAddToCalendar({ ...occurrence, status: "completed" }, now), false);
  assert.equal(canAddToCalendar({ ...occurrence, status: "cancelled" }, now), false);
});

test("events with unknown end use an explicitly noted reference duration", () => {
  const noEnd = occurrenceOn({ ...event, recurrence_days: null, ends_at: null }, "2026-09-04")!;
  const google = new URL(googleCalendarUrl(noEnd));
  assert.equal(google.searchParams.get("dates"), "20260904T220000Z/20260904T230000Z");
  assert.match(google.searchParams.get("details")!, /Hora de término por confirmar/);
  assert.match(createCalendarFile(noEnd).replace(/\r\n /g, ""), /DTEND:20260904T230000Z\r\n/);
});

test("iCalendar escapes untrusted text and folds UTF-8 content without corrupting it", () => {
  const title = "Pokémon, cartas; juego\\mesa\r\nEND:VEVENT";
  const description = "¡Juguemos! 🎲 ".repeat(30);
  const ics = createCalendarFile({ ...occurrence, title, description, registration_url: null });
  const unfolded = ics.replace(/\r\n /g, "");
  assert.ok(unfolded.includes("SUMMARY:Pokémon\\, cartas\\; juego\\\\mesa\\nEND:VEVENT\r\n"));
  assert.ok(unfolded.includes(`DESCRIPTION:${description}\r\n`));
  assert.equal(ics.split("\r\n").filter(line => line === "END:VEVENT").length, 1);
  assert.ok(ics.split("\r\n").every(line => Buffer.byteLength(line, "utf8") <= 75));
});
