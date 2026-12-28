import { attendanceShifts, chileHour, parseMonth } from "@/lib/attendance";
import { getAdminUser } from "@/lib/auth/admin";
import { listAttendance } from "@/lib/data/attendance";
import { toCsv } from "@/lib/pos";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request) {
  if (!(await getAdminUser())) return new Response("No autorizado.", { status: 401, headers });
  const { month, from, until } = parseMonth(new URL(request.url).searchParams.get("mes"));
  try {
    const shifts = attendanceShifts(await listAttendance(from, until)).reverse();
    return new Response(toCsv([["Día", "Nombre", "Llegada", "Salida", "Minutos"], ...shifts.map(shift => [shift.day, shift.name, chileHour(shift.arrival), shift.departure ? chileHour(shift.departure) : "Sin marcar", shift.minutes ?? ""])]),
      { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="posada-asistencia-${month}.csv"` } });
  } catch { return new Response("No se pudo generar el archivo. Inténtalo nuevamente.", { status: 503, headers }); }
}
