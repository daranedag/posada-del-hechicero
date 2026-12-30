import "server-only";
import { brand } from "@/lib/brand";
import { cashReportEmail } from "@/lib/cash-email";
import { duePeriods, previousPeriod, salesReportEmail, unsoldProducts, type ReportPeriod } from "@/lib/sales-report";
import type { CashSession } from "@/lib/cash";
import { listCashSessions } from "@/lib/data/cash";
import { listPosCatalog, listSalesInRange } from "@/lib/data/pos";
import { listCostHistory } from "@/lib/data/product-costs";
import { summarizeMargin } from "@/lib/margin";
import { restockList, soldUnits } from "@/lib/restock";
import { queryDatabase } from "@/lib/db/server";
import { chileDay, parsePosFilter, summarizePosSales } from "@/lib/pos";

async function sendReport(session: CashSession, key: string, day: string) {
  if (!process.env.RESEND_API_KEY || !process.env.PDH_ORDER_FROM_EMAIL) return;
  const [{ rows }, online] = await Promise.all([
    queryDatabase("admin", `SELECT min(i->>'name') AS name, sum((i->>'quantity')::int)::int AS units, sum((i->>'quantity')::bigint * (i->>'unit_price_clp')::bigint)::bigint AS total
      FROM public.pdh_pos_sales v CROSS JOIN LATERAL jsonb_array_elements(v.items) i
      WHERE v.cash_session_id = $1 AND v.status = 'completed' GROUP BY COALESCE(i->>'id', lower(i->>'name')) ORDER BY 3 DESC, 2 DESC`, [session.id]),
    listSalesInRange(parsePosFilter({ desde: day, hasta: day, canal: "online" })),
  ]);
  const summary = summarizePosSales(online, day, day);
  const email = cashReportEmail({ session, products: rows.map(row => ({ name: String(row.name), units: Number(row.units), total: Number(row.total) })), online: { count: summary.count, total: summary.total } });
  await sendEmail(key, email);
}

async function sendEmail(key: string, email: { subject: string; html: string; text: string }) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify({ from: process.env.PDH_ORDER_FROM_EMAIL, to: [brand.email], ...email }), cache: "no-store", signal: AbortSignal.timeout(10_000),
  });
  // 409: Resend ya recibió esta clave, o sea el correo ya salió.
  if (!response.ok && response.status !== 409) throw new Error(`HTTP ${response.status}`);
}

const sendClosed = (session: CashSession) => sendReport(session, `pdh-cierre-${session.id}`, chileDay(new Date(session.closedAt!)));
const pending = (error: unknown) => console.error("[caja] Resumen de cierre pendiente:", error instanceof Error ? error.message : "error");

/** Después de cerrar. Si falla, el cierre queda guardado igual y la tarea diaria lo reintenta. */
export async function sendLastCloseReport() {
  try {
    const last = (await listCashSessions(2)).find(session => session.closedAt);
    if (last) await sendClosed(last);
  } catch (error) { pending(error); }
}

/** Cada mañana: reintenta los cierres recientes (la clave evita repetirlos durante 24 horas) y avisa si la caja quedó abierta de un día anterior. */
export async function sendDailyCashReports(now = new Date()) {
  const today = chileDay(now);
  for (const session of await listCashSessions(6)) {
    try {
      if (session.closedAt) { if (now.getTime() - Date.parse(session.closedAt) < 20 * 60 * 60 * 1000) await sendClosed(session); }
      else if (chileDay(new Date(session.openedAt)) < today) await sendReport(session, `pdh-caja-abierta-${session.id}-${today}`, chileDay(new Date(now.getTime() - 24 * 60 * 60 * 1000)));
    } catch (error) { pending(error); }
  }
}

async function sendPeriod(period: ReportPeriod) {
  const before = previousPeriod(period), range = ({ from, to }: { from: string; to: string }) => listSalesInRange(parsePosFilter({ desde: from, hasta: to }));
  const [sales, earlier, history, catalog] = await Promise.all([range(period), range(before), listCostHistory(), listPosCatalog()]);
  if (!sales.length && !earlier.length) return;
  const sold = soldUnits(sales);
  await sendEmail(`pdh-resumen-${period.kind}-${period.from}`, salesReportEmail({
    period, summary: summarizePosSales(sales, period.from, period.to), previousTotal: earlier.length ? summarizePosSales(earlier, before.from, before.to).total : null,
    margin: summarizeMargin(sales, history), unsold: period.kind === "mensual" ? unsoldProducts(catalog, sold) : [], restock: restockList(catalog, sold, new Map()).length,
  }));
}

/** Lunes: la semana anterior. Día 1: el mes anterior. Un segundo intento cubre un corte momentáneo. */
export async function sendPeriodReports(now = new Date()) {
  if (!process.env.RESEND_API_KEY || !process.env.PDH_ORDER_FROM_EMAIL) return;
  for (const period of duePeriods(chileDay(now))) {
    try { await sendPeriod(period).catch(() => sendPeriod(period)); }
    catch (error) { console.error(`[caja] Resumen ${period.kind} pendiente:`, error instanceof Error ? error.message : "error"); }
  }
}
