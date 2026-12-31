import "server-only";
import type { PoolClient } from "pg";
import { cashLeft, expectedCash, splitMovements, type CashMovement, type CashMovementInput, type CashResult, type CashSession, type CashTotals, type OpenCash } from "@/lib/cash";
import { queryDatabase, withDatabaseTransaction } from "@/lib/db/server";
import type { PosPaymentMethod } from "@/lib/pos";
import { clp } from "@/lib/shop";

const iso = (value: unknown) => new Date(value as string).toISOString();
const isDuplicate = (error: unknown) => (error as { code?: string } | null)?.code === "23505";
const closed: CashResult = { ok: false, error: "La caja ya está cerrada. Recarga la página." };
/** Reparte una venta por medio de pago, dividida o no. */
const paymentLines = `CROSS JOIN LATERAL jsonb_array_elements(COALESCE(v.payments, jsonb_build_array(jsonb_build_object('method', v.payment_method, 'amount', v.total_clp)))) p`;

export async function getOpenCash(): Promise<OpenCash | null> {
  const { rows } = await queryDatabase("admin", "SELECT number, opened_at, opened_by FROM public.pdh_cash_sessions WHERE closed_at IS NULL");
  return rows[0] ? { number: Number(rows[0].number), openedAt: iso(rows[0].opened_at), openedBy: String(rows[0].opened_by) } : null;
}

export async function openCash(opening: number, name: string): Promise<CashResult> {
  try {
    await queryDatabase("admin", "INSERT INTO public.pdh_cash_sessions (opening_clp, opened_by) VALUES ($1, $2)", [opening, name]);
    return { ok: true };
  } catch (error) { if (isDuplicate(error)) return { ok: false, error: "La caja ya estaba abierta. Recarga la página." }; throw error; }
}

async function sessionTotals(client: PoolClient, id: string, openedAt: unknown): Promise<CashTotals> {
  // Anular hoy una venta de otro turno saca ese efectivo del cajón de hoy.
  // Keep the cash-session lock in the caller's transaction, but aggregate all totals in one statement.
  const { rows: [row] } = await client.query(`WITH sales AS (
    SELECT payment_method,payments,total_clp FROM public.pdh_pos_sales WHERE cash_session_id=$1 AND status='completed'
  ), totals AS (
    SELECT p->>'method' AS method,sum((p->>'amount')::int)::bigint AS total FROM sales v ${paymentLines} GROUP BY 1
  ) SELECT (SELECT count(*)::int FROM sales) AS sales,
    COALESCE((SELECT jsonb_object_agg(method,total) FROM totals),'{}'::jsonb) AS payments,
    (SELECT COALESCE(sum((p->>'amount')::int), 0)::bigint FROM public.pdh_pos_sales v ${paymentLines}
      WHERE v.status='voided' AND v.voided_at >= $2 AND v.cash_session_id IS DISTINCT FROM $1 AND p->>'method'='efectivo') AS refunds`, [id, openedAt]);
  return { sales: Number(row.sales), refunds: Number(row.refunds), payments: row.payments as Partial<Record<PosPaymentMethod, number>> };
}

async function sessionMovements(client: PoolClient, ids: string[]) {
  const { rows } = await client.query("SELECT id, session_id, created_at, user_name, kind, amount_clp, reason FROM public.pdh_cash_movements WHERE session_id = ANY($1::uuid[]) ORDER BY created_at", [ids]);
  return rows.map(row => ({ sessionId: String(row.session_id), id: String(row.id), createdAt: iso(row.created_at), userName: String(row.user_name), kind: row.kind as CashMovement["kind"], amount: Number(row.amount_clp), reason: String(row.reason) }));
}

async function sessionVoids(client: PoolClient, ids: string[]) {
  const { rows } = await client.query(`SELECT v.id, v.number, v.cash_session_id, v.voided_at, v.voided_by_name, v.voided_by_seller IS NOT NULL AS by_seller, v.void_reason, v.total_clp,
      COALESCE((SELECT sum((p->>'amount')::int) FROM (SELECT 1) one ${paymentLines} WHERE p->>'method' = 'efectivo'), 0)::bigint AS cash
    FROM public.pdh_pos_sales v WHERE v.cash_session_id = ANY($1::uuid[]) AND v.status = 'voided' ORDER BY v.voided_at`, [ids]);
  return rows.map(row => ({ sessionId: String(row.cash_session_id), id: String(row.id), number: Number(row.number), voidedAt: iso(row.voided_at), name: String(row.voided_by_name ?? "Administrador"),
    bySeller: !!row.by_seller, reason: String(row.void_reason ?? ""), total: Number(row.total_clp), cash: Number(row.cash) }));
}

/** `allowClosed` (solo administrador): sin turno abierto, el movimiento queda en el último cierre, como posterior a él. */
export async function addCashMovement(input: CashMovementInput, name: string, allowClosed = false): Promise<CashResult> {
  return withDatabaseTransaction("admin", async client => {
    let { rows } = await client.query("SELECT id FROM public.pdh_cash_sessions WHERE closed_at IS NULL FOR SHARE");
    if (!rows[0] && allowClosed) {
      // El bloqueo evita que dos retiros a la vez saquen más de lo que queda.
      ({ rows } = await client.query("SELECT id, closed_at, counted_clp FROM public.pdh_cash_sessions WHERE closed_at IS NOT NULL ORDER BY closed_at DESC LIMIT 1 FOR UPDATE"));
      if (!rows[0]) return { ok: false, error: "Todavía no hay ningún cierre. Abre la caja primero." };
      const moves = await sessionMovements(client, [String(rows[0].id)]);
      if (moves.some(move => move.id === input.id)) return { ok: true };
      const left = cashLeft({ counted: Number(rows[0].counted_clp), afterClose: splitMovements(moves, iso(rows[0].closed_at)).afterClose });
      if (input.kind === "retiro" && input.amount > left) return { ok: false, error: `En la caja quedan ${clp(left)}. Revisa el monto.` };
    }
    if (!rows[0]) return closed;
    // clock_timestamp: la hora real, siempre posterior al cierre que este bloqueo esperó.
    await client.query(`INSERT INTO public.pdh_cash_movements (id, session_id, created_at, user_name, kind, amount_clp, reason) VALUES ($1, $2, clock_timestamp(), $3, $4, $5, $6)
      ON CONFLICT (id) DO NOTHING`, [input.id, rows[0].id, name, input.kind, input.amount, input.reason]);
    return { ok: true };
  });
}

/** El bloqueo espera a las ventas en curso (que toman FOR SHARE): ninguna queda fuera del cierre. */
export async function closeCash(counted: number, note: string, name: string): Promise<CashResult> {
  return withDatabaseTransaction("admin", async client => {
    const { rows } = await client.query("SELECT id, opened_at, opening_clp FROM public.pdh_cash_sessions WHERE closed_at IS NULL FOR UPDATE");
    if (!rows[0]) return closed;
    const id = String(rows[0].id), totals = await sessionTotals(client, id, rows[0].opened_at);
    const expected = expectedCash(Number(rows[0].opening_clp), totals, await sessionMovements(client, [id]));
    await client.query(`UPDATE public.pdh_cash_sessions SET closed_at = clock_timestamp(), closed_by = $2, counted_clp = $3, expected_clp = $4, totals = $5::jsonb, note = $6 WHERE id = $1`,
      [id, name, counted, expected, JSON.stringify(totals), note]);
    return { ok: true };
  });
}

/** Turno abierto (con sus totales al momento) y los últimos cerrados. */
export async function listCashSessions(limit = 60): Promise<CashSession[]> {
  return withDatabaseTransaction("admin", async client => {
    const { rows } = await client.query("SELECT * FROM public.pdh_cash_sessions ORDER BY closed_at IS NOT NULL, opened_at DESC LIMIT $1", [limit]);
    const moves = await sessionMovements(client, rows.map(row => String(row.id)));
    const voids = await sessionVoids(client, rows.map(row => String(row.id)));
    const sessions: CashSession[] = [];
    for (const row of rows) {
      const id = String(row.id), opening = Number(row.opening_clp), closedAt = row.closed_at ? iso(row.closed_at) : null;
      const { movements, afterClose } = splitMovements(moves.filter(move => move.sessionId === id), closedAt);
      const totals = row.totals ? row.totals as CashTotals : await sessionTotals(client, id, row.opened_at);
      sessions.push({ id, number: Number(row.number), openedAt: iso(row.opened_at), openedBy: String(row.opened_by), opening, closedAt,
        closedBy: String(row.closed_by ?? ""), counted: row.counted_clp === null ? null : Number(row.counted_clp),
        expected: row.expected_clp === null ? expectedCash(opening, totals, movements) : Number(row.expected_clp), totals, note: String(row.note), movements, afterClose, voids: voids.filter(item => item.sessionId === id) });
    }
    return sessions;
  });
}
