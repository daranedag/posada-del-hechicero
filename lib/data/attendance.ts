import "server-only";
import { attendanceToday, type AttendanceKind, type AttendanceMark, type AttendanceResult, type AttendanceToday } from "@/lib/attendance";
import { queryDatabase, withDatabaseTransaction } from "@/lib/db/server";

const today = "marked_at >= (date_trunc('day', now() AT TIME ZONE 'America/Santiago') AT TIME ZONE 'America/Santiago')";
const toMark = (row: Record<string, unknown>) => ({ kind: row.kind as AttendanceKind, markedAt: new Date(row.marked_at as string).toISOString() });

export async function getAttendanceToday(sellerId: string): Promise<AttendanceToday> {
  const { rows } = await queryDatabase("admin", `SELECT kind, marked_at FROM public.pdh_attendance WHERE seller_id = $1 AND ${today} ORDER BY marked_at, id`, [sellerId]);
  return attendanceToday(rows.map(toMark));
}

/** `kind` es lo que mostraba la pantalla: un doble clic o un reintento no agrega otra marca. */
export async function markAttendance(kind: AttendanceKind, seller: { id: string; name: string }): Promise<AttendanceResult> {
  return withDatabaseTransaction("admin", async client => {
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 3))", [seller.id]);
    const { rows } = await client.query(`SELECT kind, marked_at FROM public.pdh_attendance WHERE seller_id = $1 AND ${today} ORDER BY marked_at, id`, [seller.id]);
    if (attendanceToday(rows.map(toMark)).next !== kind) return rows.length ? { ok: true } : { ok: false, error: "Hoy no hay una llegada marcada." };
    await client.query("INSERT INTO public.pdh_attendance (seller_id, seller_name, kind) VALUES ($1, $2, $3)", [seller.id, seller.name, kind]);
    return { ok: true };
  });
}

export async function listAttendance(from: string, until: string): Promise<AttendanceMark[]> {
  const { rows } = await queryDatabase("admin", `SELECT seller_id, seller_name, kind, marked_at FROM public.pdh_attendance
    WHERE marked_at >= ($1::date::timestamp AT TIME ZONE 'America/Santiago') AND marked_at < ($2::date::timestamp AT TIME ZONE 'America/Santiago') ORDER BY marked_at, id`, [from, until]);
  return rows.map(row => ({ ...toMark(row), sellerId: row.seller_id ? String(row.seller_id) : null, sellerName: String(row.seller_name) }));
}
