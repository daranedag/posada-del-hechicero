import { addDays, chileDay } from "@/lib/pos";

export type AttendanceKind = "llegada" | "salida";
export interface AttendanceMark { sellerId: string | null; sellerName: string; kind: AttendanceKind; markedAt: string }
/** Estado de hoy para quien atiende. `next` es la marca que corresponde ahora. */
export interface AttendanceToday { next: AttendanceKind; arrivedAt: string | null; leftAt: string | null }
export type AttendanceResult = { ok: true } | { ok: false; error: string };

export const chileHour = (iso: string) => new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

export function attendanceToday(marks: Pick<AttendanceMark, "kind" | "markedAt">[]): AttendanceToday {
  const last = marks.at(-1);
  return { next: last?.kind === "llegada" ? "salida" : "llegada",
    arrivedAt: marks.find(mark => mark.kind === "llegada")?.markedAt ?? null, leftAt: last?.kind === "salida" ? last.markedAt : null };
}

export interface AttendanceShift { key: string; day: string; name: string; arrival: string; departure: string | null; minutes: number | null }

/** Une cada llegada con la salida del mismo día (hora de Chile). Sin salida, no se inventan horas. Marcas en orden de hora. */
export function attendanceShifts(marks: AttendanceMark[]): AttendanceShift[] {
  const shifts: AttendanceShift[] = [], open = new Map<string, AttendanceShift>();
  for (const mark of marks) {
    const day = chileDay(new Date(mark.markedAt)), who = `${mark.sellerId ?? mark.sellerName}:${day}`;
    if (mark.kind === "llegada") {
      const shift = { key: `${who}:${mark.markedAt}`, day, name: mark.sellerName, arrival: mark.markedAt, departure: null, minutes: null };
      shifts.push(shift); open.set(who, shift);
    } else {
      const shift = open.get(who);
      if (!shift) continue;
      shift.departure = mark.markedAt;
      shift.minutes = Math.round((Date.parse(mark.markedAt) - Date.parse(shift.arrival)) / 60_000);
      open.delete(who);
    }
  }
  return shifts.reverse();
}

export const formatMinutes = (minutes: number) => `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;

/** Mes en formato AAAA-MM; si no es válido, el actual. */
export function parseMonth(value: unknown, today = chileDay()) {
  const month = typeof value === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value) ? value : today.slice(0, 7);
  const next = addDays(`${month}-28`, 4).slice(0, 7);
  return { month, from: `${month}-01`, until: `${next}-01` };
}
