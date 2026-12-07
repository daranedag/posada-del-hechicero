import "server-only";
import type { PoolClient } from "pg";
import { queryDatabase, withDatabaseTransaction } from "@/lib/db/server";
import { occurrenceOn, occurrenceStatus, type CalendarEvent, type EventException } from "@/lib/events/calendar";
import { eventLimit, type EventChoice, type EventIntent, type PersonalEvent } from "@/lib/player-portal";

export class PortalError extends Error {
  constructor(message: string, readonly status = 409) { super(message); }
}

type EventRow = { event: CalendarEvent; exception: EventException | null };
function resolveOccurrence(row: EventRow | undefined, date: string) {
  if (!row || row.event.status === "draft") return null;
  return occurrenceOn(row.event, date, row.exception ?? undefined);
}

async function eventAt(client: PoolClient, eventId: string, date: string) {
  const { rows } = await client.query<EventRow>(`
    SELECT to_jsonb(e) AS event, CASE WHEN x.event_id IS NOT NULL THEN to_jsonb(x) END AS exception
    FROM public.pdh_events e LEFT JOIN public.pdh_event_exceptions x
      ON x.event_id=e.id AND x.occurrence_date=$2::date WHERE e.id=$1`, [eventId, date]);
  return resolveOccurrence(rows[0], date);
}

export async function readEventChoices(client: PoolClient, userId: string): Promise<EventChoice[]> {
  const { rows } = await client.query<EventChoice>(`
    SELECT event_id AS "eventId", occurrence_date::text AS date, intent
    FROM public.pdh_customer_events WHERE user_id=$1 AND intent IS NOT NULL ORDER BY occurrence_date DESC`, [userId]);
  return rows;
}

export async function setEventIntent(client: PoolClient, userId: string, input: EventIntent) {
  const { eventId, date, intent } = input;
  if (intent === null) {
    // Removing a bookmark cannot remove evidence of verified participation.
    await client.query(`DELETE FROM public.pdh_customer_events WHERE user_id=$1 AND event_id=$2 AND occurrence_date=$3 AND attended_at IS NULL`, [userId, eventId, date]);
    await client.query(`UPDATE public.pdh_customer_events SET intent=NULL WHERE user_id=$1 AND event_id=$2 AND occurrence_date=$3 AND attended_at IS NOT NULL`, [userId, eventId, date]);
    return;
  }
  const occurrence = await eventAt(client, eventId, date);
  if (!occurrence || occurrence.status !== "published" || occurrence.cancelled || occurrenceStatus(occurrence, Date.now()) === "Finalizado") {
    throw new PortalError("Esta fecha ya no está disponible para guardar o confirmar intención.");
  }
  const { rows: [count] } = await client.query(`SELECT count(*)::int AS total FROM public.pdh_customer_events
    WHERE user_id=$1 AND intent IS NOT NULL AND NOT (event_id=$2 AND occurrence_date=$3)`, [userId, eventId, date]);
  if (count.total >= eventLimit) throw new PortalError(`Puedes guardar hasta ${eventLimit} fechas.`);
  await client.query(`INSERT INTO public.pdh_customer_events(user_id,event_id,occurrence_date,intent)
    VALUES($1,$2,$3,$4) ON CONFLICT(user_id,event_id,occurrence_date) DO UPDATE SET intent=EXCLUDED.intent`, [userId, eventId, date, intent]);
}

export async function readPersonalEvents(client: PoolClient, userId: string): Promise<PersonalEvent[]> {
  const { rows } = await client.query<EventRow & { eventId: string; date: string; intent: EventIntent["intent"]; attended: boolean }>(`
    SELECT c.event_id AS "eventId", c.occurrence_date::text AS date, c.intent,
      c.attended_at IS NOT NULL AS attended, to_jsonb(e) AS event,
      CASE WHEN x.event_id IS NOT NULL THEN to_jsonb(x) END AS exception
    FROM public.pdh_customer_events c JOIN public.pdh_events e ON e.id=c.event_id
    LEFT JOIN public.pdh_event_exceptions x ON x.event_id=c.event_id AND x.occurrence_date=c.occurrence_date
    WHERE c.user_id=$1 ORDER BY c.occurrence_date DESC,e.id`, [userId]);
  const now = Date.now();
  return rows.map(row => {
    const event = resolveOccurrence(row, row.date);
    const status = !event ? "unavailable" : event.cancelled ? "cancelled" :
      occurrenceStatus(event, now) === "Finalizado" ? "past" : "available";
    return {
      eventId: row.eventId, date: row.date, intent: row.intent, attended: row.attended,
      title: event?.title ?? "Fecha no disponible", startsAt: event?.starts_at ?? null, endsAt: event?.ends_at ?? null,
      location: event?.location ?? null, tournamentId: event?.tournament_id ?? null, status,
    };
  });
}

// Admin-only consumers must call requireAdmin before invoking these functions.
export async function readEventAttendees(eventId: string, date: string) {
  const { rows } = await queryDatabase("admin", `
    SELECT c.user_id AS "userId", COALESCE(p.display_name,u.profile->>'name',u.email) AS name,
      u.email, c.intent,c.attended_at IS NOT NULL AS attended
    FROM public.pdh_customer_events c JOIN public.pdh_users u ON u.id=c.user_id
    LEFT JOIN public.pdh_customer_profiles p ON p.user_id=c.user_id
    WHERE c.event_id=$1 AND c.occurrence_date=$2 AND (c.intent='going' OR c.attended_at IS NOT NULL)
    ORDER BY name, c.user_id`, [eventId, date]);
  return rows as { userId: string; name: string; email: string; intent: string | null; attended: boolean }[];
}

export async function verifyEventAttendance(adminId: string, userId: string, eventId: string, date: string, attended: boolean) {
  return withDatabaseTransaction("admin", async client => {
    if (attended) {
      const occurrence = await eventAt(client, eventId, date);
      if (!occurrence || occurrence.cancelled || occurrence.tournament_id || occurrence.status === "draft" ||
        Date.parse(occurrence.starts_at) > Date.now() || (occurrence.ends_at && Date.parse(occurrence.ends_at) > Date.now()) ||
        occurrenceStatus(occurrence, Date.now()) !== "Finalizado") {
        throw new PortalError("Solo se verifica asistencia a actividades no competitivas ya realizadas.");
      }
      const result = await client.query(`INSERT INTO public.pdh_customer_events(user_id,event_id,occurrence_date,attended_at,verified_by)
        SELECT id,$3,$4,now(),$1 FROM public.pdh_users WHERE id=$2 AND email_verified AND neon_auth_user_id IS NOT NULL
        ON CONFLICT(user_id,event_id,occurrence_date) DO UPDATE SET attended_at=COALESCE(pdh_customer_events.attended_at,now()),verified_by=EXCLUDED.verified_by`,
      [adminId, userId, eventId, date]);
      if (!result.rowCount) throw new PortalError("No encontramos una cuenta verificada de Mi Posada.");
    } else {
      // Keep the user's intention, or remove an attendance-only row.
      await client.query(`DELETE FROM public.pdh_customer_events WHERE user_id=$1 AND event_id=$2 AND occurrence_date=$3 AND intent IS NULL`, [userId,eventId,date]);
      await client.query(`UPDATE public.pdh_customer_events SET attended_at=NULL,verified_by=NULL
        WHERE user_id=$1 AND event_id=$2 AND occurrence_date=$3 AND intent IS NOT NULL`, [userId,eventId,date]);
    }
  });
}

export async function verifyAttendanceByEmail(adminId:string,email:string,eventId:string,date:string) {
  const {rows:[user]}=await queryDatabase("admin","SELECT id FROM public.pdh_users WHERE lower(email)=lower($1) AND email_verified AND neon_auth_user_id IS NOT NULL",[email]);
  if(!user)throw new PortalError("No encontramos una cuenta verificada de Mi Posada.");
  await verifyEventAttendance(adminId,String(user.id),eventId,date,true);
}
