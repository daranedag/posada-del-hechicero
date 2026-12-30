import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { publicDb } from "@/lib/db/public";
import { adminDb } from "@/lib/db/admin";
import { queryDatabase } from "@/lib/db/server";
import { publicCacheKey, publicCacheTags, publicContentTtl } from "@/lib/data/public-cache";
import { addDays, expandEvents, monthRange, occurrenceOn, type CalendarEvent, type EventException } from "./calendar";

const eventColumns = "id,slug,title,description,event_type,format_label,starts_at,ends_at,location,image_url,image_key,status,recurrence_days,recurrence_until,tournament_id,registration_url";
const exceptionColumns = "event_id,occurrence_date,title,description,event_type,format_label,starts_at,ends_at,location,image_url,image_key,cancelled,deleted";

async function readCalendarMonth(month: string, admin = false) {
  const { first, last } = monthRange(month);
  const from = addDays(first, -1);
  // Both definitions and overrides are bounded to the requested month/recurrences.
  // Fetch them in one SQL snapshot, preserving every matching row and the active role.
  const { rows: [row] } = await queryDatabase(admin ? "admin" : "public", `SELECT
    COALESCE((SELECT jsonb_agg(e ORDER BY e.id) FROM (
      SELECT ${eventColumns},updated_at FROM public.pdh_events
      WHERE starts_at < $1::timestamptz AND ((recurrence_days IS NULL AND starts_at >= $2::timestamptz)
        OR (recurrence_days IS NOT NULL AND (recurrence_until IS NULL OR recurrence_until >= $3::date)))
    ) e), '[]'::jsonb) AS events,
    COALESCE((SELECT jsonb_agg(x ORDER BY x.event_id,x.occurrence_date) FROM (
      SELECT ${exceptionColumns} FROM public.pdh_event_exceptions WHERE occurrence_date >= $3::date AND occurrence_date <= $4::date
    ) x), '[]'::jsonb) AS exceptions`, [`${addDays(last, 2)}T00:00:00Z`, `${from}T00:00:00Z`, from, last]);
  return expandEvents(row.events as CalendarEvent[], row.exceptions as EventException[], from, last);
}

// Cache public dates, never the administrator's view or the real-time status of an occurrence.
const cachedPublicCalendarMonth = cache(unstable_cache(
  (month: string) => readCalendarMonth(month), publicCacheKey("calendar-month-v2"),
  { tags: [publicCacheTags.calendar], revalidate: publicContentTtl.calendar },
));

export async function getCalendarMonth(month: string, admin = false) {
  return admin ? readCalendarMonth(month, true) : cachedPublicCalendarMonth(month);
}

export async function getPublicEventOccurrence(id: string, date: string) {
  const { data, error } = await publicDb.from("pdh_events").select(`${eventColumns},updated_at`)
    .eq("id", id).eq("status", "published").maybeSingle();
  if (error) throw new Error("No se pudo cargar el evento.");
  if (!data) return null;
  const exception = await publicDb.from("pdh_event_exceptions").select(exceptionColumns)
    .eq("event_id", id).eq("occurrence_date", date).maybeSingle();
  if (exception.error) throw new Error("No se pudo cargar esta fecha.");
  return occurrenceOn(data as unknown as CalendarEvent, date, (exception.data as unknown as EventException | null) ?? undefined);
}

export async function getAdminEvent(id: string) {
  // The edit token must retain PostgreSQL's microseconds through the form round trip.
  try {
    const { rows } = await queryDatabase("admin", `
      SELECT ${eventColumns}, to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
      FROM public.pdh_events WHERE id = $1`, [id]);
    return (rows[0] as unknown as CalendarEvent | undefined) ?? null;
  } catch {
    throw new Error("No se pudo cargar el evento.");
  }
}
export async function getEventException(id: string, date: string) {
  const { data, error } = await adminDb.from("pdh_event_exceptions").select(exceptionColumns).eq("event_id", id).eq("occurrence_date", date).maybeSingle();
  if (error) throw new Error("No se pudo cargar esta fecha.");
  return data as unknown as EventException | null;
}

export async function getDeletedEventDates(id: string) {
  const { rows } = await queryDatabase("admin", "SELECT occurrence_date FROM public.pdh_event_exceptions WHERE event_id = $1 AND deleted", [id]);
  return new Set(rows.map(row => String(row.occurrence_date)));
}
