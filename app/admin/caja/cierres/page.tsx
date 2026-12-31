import { ChevronDown } from "lucide-react";
import { CashButtons, CashMoveButton, OpenCashForm } from "@/components/cash-session";
import { requireAdmin } from "@/lib/auth/admin";
import { cashLeft, type CashMovement, type CashSession } from "@/lib/cash";
import { listCashSessions } from "@/lib/data/cash";
import { formatChileDate } from "@/lib/dates";
import { posPaymentMethods, type PosPaymentMethod } from "@/lib/pos";
import { cashMovementAction, closeCashAction, openCashAction } from "./actions";

export const metadata = { title: "Cierres de caja", robots: { index: false } };
export const dynamic = "force-dynamic";

const clp = (n: number) => `${n < 0 ? "−" : ""}${new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" }).format(Math.abs(n))}`;

function Difference({ session }: { session: CashSession }) {
  const value = (session.counted ?? 0) - session.expected;
  return <b className={value === 0 ? "text-emerald-700 dark:text-emerald-400" : "text-destructive"}>{value === 0 ? "Cuadró" : value > 0 ? `Sobran ${clp(value)}` : `Faltan ${clp(-value)}`}</b>;
}

/** Se ve sin abrir el detalle: deshacer una venta en efectivo no descuadra la caja. */
function Undone({ session }: { session: CashSession }) {
  const undone = session.voids.filter(item => item.bySeller);
  if (!undone.length) return null;
  return <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950 dark:bg-amber-950 dark:text-amber-100">{undone.length} {undone.length === 1 ? "venta deshecha" : "ventas deshechas"} · {clp(undone.reduce((sum, item) => sum + item.total, 0))}</span>;
}

const Movements = ({ title, moves }: { title: string; moves: CashMovement[] }) => moves.length > 0 && <div className="md:col-span-2"><h3 className="mb-2 font-semibold">{title}</h3><ul className="grid gap-1">
  {moves.map(move => <li key={move.id} className="flex justify-between gap-3"><span className="min-w-0 break-words">{formatChileDate(move.createdAt)} · {move.userName} · {move.reason}</span><span className="shrink-0 tabular-nums">{move.kind === "retiro" ? "−" : "+"}{clp(move.amount)}</span></li>)}</ul></div>;

function Detail({ session }: { session: CashSession }) {
  const moves = (kind: "ingreso" | "retiro") => session.movements.filter(move => move.kind === kind).reduce((sum, move) => sum + move.amount, 0);
  const rows: [string, number][] = [["Efectivo inicial", session.opening], ["Ventas en efectivo", session.totals.payments.efectivo ?? 0], ["Efectivo agregado", moves("ingreso")], ["Efectivo retirado", -moves("retiro")],
    ["Devuelto por ventas anuladas de otros turnos", -session.totals.refunds]];
  const others = (Object.keys(posPaymentMethods) as PosPaymentMethod[]).filter(method => method !== "efectivo" && session.totals.payments[method]);
  return <div className="grid gap-6 text-sm md:grid-cols-2">
    <div><h3 className="mb-2 font-semibold">Efectivo</h3><dl className="grid gap-1">
      {rows.filter(([, value], index) => index < 2 || value !== 0).map(([label, value]) => <div key={label} className="flex justify-between gap-3"><dt>{label}</dt><dd className="tabular-nums">{clp(value)}</dd></div>)}
      <div className="flex justify-between gap-3 border-t border-border pt-1 font-bold"><dt>Debe haber</dt><dd className="tabular-nums">{clp(session.expected)}</dd></div>
      {session.counted !== null && <div className="flex justify-between gap-3"><dt>Contado</dt><dd className="tabular-nums">{clp(session.counted)}</dd></div>}
    </dl></div>
    <div><h3 className="mb-2 font-semibold">Otros medios ({session.totals.sales} {session.totals.sales === 1 ? "venta" : "ventas"} en total)</h3>
      {others.length ? <dl className="grid gap-1">{others.map(method => <div key={method} className="flex justify-between gap-3"><dt>{posPaymentMethods[method]}</dt><dd className="tabular-nums">{clp(session.totals.payments[method] ?? 0)}</dd></div>)}</dl> : <p className="text-muted-foreground">Sin ventas.</p>}
      {others.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Compara débito y crédito con el cierre de tu máquina de tarjetas.</p>}</div>
    <Movements title="Movimientos de efectivo" moves={session.movements} />
    <Movements title="Después del cierre" moves={session.afterClose} />
    {session.afterClose.length > 0 && <p className="flex justify-between gap-3 border-t border-border pt-1 font-bold md:col-span-2"><span>Quedó en la caja</span><span className="tabular-nums">{clp(cashLeft(session))}</span></p>}
    {session.voids.length > 0 && <div className="md:col-span-2"><h3 className="mb-2 font-semibold">Ventas anuladas</h3><ul className="grid gap-1">
      {session.voids.map(item => <li key={item.id} className="flex justify-between gap-3"><span>N° {item.number} · {formatChileDate(item.voidedAt)} · {item.bySeller ? <b className="text-amber-800 dark:text-amber-300">la deshizo {item.name}</b> : <>la anuló {item.name}</>} · {item.reason}{item.cash > 0 ? ` · ${clp(item.cash)} en efectivo` : ""}</span><span className="shrink-0 tabular-nums">{clp(item.total)}</span></li>)}</ul></div>}
    {session.note && <p className="md:col-span-2">Nota: {session.note}</p>}
  </div>;
}

export default async function CashSessionsPage() {
  await requireAdmin();
  let sessions: CashSession[] = [], failed = false;
  try { sessions = await listCashSessions(); } catch { failed = true; }
  const current = sessions.find(session => !session.closedAt);
  const past = sessions.filter(session => session.closedAt);
  return <div className="grid gap-6 p-4 sm:p-8">
    <header><h1 className="text-4xl">Cierres de caja</h1><p className="mt-1 max-w-3xl text-sm text-muted-foreground">Quien atiende cuenta el efectivo sin ver cuánto debería haber. La diferencia solo aparece aquí.</p></header>
    {failed ? <p role="alert" className="text-sm text-destructive">No se pudieron cargar los cierres. Puede faltar aplicar la migración.</p> : <>
      {current ? <section className="pdh-panel grid gap-5 border-2 border-primary p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl">Caja abierta</h2><p className="text-sm text-muted-foreground">Desde {formatChileDate(current.openedAt)} · {current.openedBy}</p><div className="mt-2"><Undone session={current} /></div></div>
          <CashButtons actions={{ open: openCashAction, move: cashMovementAction, close: closeCashAction }} /></div>
        <Detail session={current} />
      </section> : <>
        {past[0] && <section className="pdh-panel flex flex-wrap items-center justify-between gap-3 p-5">
          <div><h2 className="text-2xl">Caja cerrada</h2><p className="text-sm text-muted-foreground">Quedan <b className="text-foreground">{clp(cashLeft(past[0]))}</b> en efectivo según el cierre N° {past[0].number}. Puedes sacar o agregar dinero sin abrirla; el cierre no cambia.</p></div>
          <CashMoveButton move={cashMovementAction} />
        </section>}
        <OpenCashForm open={openCashAction} />
      </>}
      <section className="grid gap-3"><h2 className="text-2xl">Anteriores</h2><ul className="grid gap-2">
        {past.map(session => <li key={session.id} className="pdh-panel p-0"><details>
          <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 p-4 text-sm"><span><b>Cierre N° {session.number}</b> · {formatChileDate(session.closedAt!)} · {session.closedBy}</span><span className="flex flex-wrap items-center gap-3"><Undone session={session} /><Difference session={session} /><ChevronDown aria-hidden="true" className="size-4" /></span></summary>
          <div className="border-t border-border p-4"><Detail session={session} /></div></details></li>)}
        {!past.length && <li className="text-sm text-muted-foreground">Todavía no hay cierres.</li>}
      </ul></section>
    </>}
  </div>;
}
