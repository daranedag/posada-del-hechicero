import { ArrowLeft, Download } from "lucide-react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { attendanceShifts, chileHour, formatMinutes, parseMonth, type AttendanceShift } from "@/lib/attendance";
import { listAttendance } from "@/lib/data/attendance";
import { chileDay } from "@/lib/pos";

export const metadata = { title: "Asistencia", robots: { index: false } };
export const dynamic = "force-dynamic";

const day = (value: string) => new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", weekday: "short", day: "2-digit", month: "2-digit" }).format(new Date(`${value}T12:00:00Z`));

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ mes?: string | string[] }> }) {
  await requireAdmin();
  const { month, from, until } = parseMonth((await searchParams).mes);
  let shifts: AttendanceShift[] = [], failed = false;
  try { shifts = attendanceShifts(await listAttendance(from, until)); } catch { failed = true; }
  const today = chileDay(), people = new Map<string, { days: Set<string>; minutes: number }>();
  for (const shift of shifts) {
    const person = people.get(shift.name) ?? { days: new Set<string>(), minutes: 0 };
    person.days.add(shift.day); person.minutes += shift.minutes ?? 0; people.set(shift.name, person);
  }
  return <div className="grid gap-6 p-4 sm:p-8">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><Link href="/admin/vendedores" prefetch={false} className="inline-flex items-center gap-1 text-sm font-semibold text-link hover:underline"><ArrowLeft aria-hidden="true" className="size-4" /> Vendedores</Link>
        <h1 className="mt-2 text-4xl">Asistencia</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Llegadas y salidas marcadas en la caja. Es un control interno: no reemplaza el libro de asistencia que exige la ley.</p></div>
      <div className="flex flex-wrap gap-2">
        <form method="get" className="flex gap-2"><input type="month" name="mes" defaultValue={month} aria-label="Mes" className="h-10 rounded-lg border border-input bg-background px-3 text-sm" /><button className="pdh-button-secondary h-10 px-4">Ver</button></form>
        <a href={`/admin/vendedores/asistencia/exportar?mes=${month}`} className="pdh-button-secondary h-10 px-4"><Download aria-hidden="true" className="size-4" /> Excel (CSV)</a>
      </div>
    </header>
    {failed ? <p role="alert" className="text-sm text-destructive">No se pudo cargar la asistencia. Puede faltar aplicar la migración.</p> : <>
      {people.size > 0 && <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[...people].map(([name, person]) => <div key={name} className="pdh-panel p-4"><dt className="font-semibold">{name}</dt>
        <dd className="mt-1 text-sm text-muted-foreground">{person.days.size} {person.days.size === 1 ? "día" : "días"} · <b className="text-foreground">{formatMinutes(person.minutes)}</b> con salida marcada</dd></div>)}</dl>}
      <div className="pdh-panel overflow-x-auto p-0"><table className="w-full text-sm">
        <thead className="text-left text-xs text-muted-foreground"><tr><th className="p-3 font-semibold">Día</th><th className="p-3 font-semibold">Nombre</th><th className="p-3 text-right font-semibold">Llegada</th><th className="p-3 text-right font-semibold">Salida</th><th className="p-3 text-right font-semibold">Tiempo</th></tr></thead>
        <tbody>{shifts.map(shift => <tr key={shift.key} className="border-t border-border"><td className="p-3">{day(shift.day)}</td><td className="p-3 font-semibold">{shift.name}</td><td className="p-3 text-right tabular-nums">{chileHour(shift.arrival)}</td>
          <td className="p-3 text-right tabular-nums">{shift.departure ? chileHour(shift.departure) : shift.day === today ? "En el local" : <span className="font-semibold text-destructive">Sin marcar</span>}</td><td className="p-3 text-right tabular-nums">{shift.minutes === null ? "—" : formatMinutes(shift.minutes)}</td></tr>)}
          {!shifts.length && <tr><td colSpan={5} className="p-3 text-muted-foreground">No hay llegadas marcadas este mes.</td></tr>}</tbody></table></div>
    </>}
  </div>;
}
