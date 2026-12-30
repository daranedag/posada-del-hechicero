import "server-only";
import type { PoolClient } from "pg";
import type { CreditCustomer, CreditMovement, CreditOption } from "@/lib/credit";
import { queryDatabase, withDatabaseTransaction } from "@/lib/db/server";
import { PosError } from "@/lib/pos-error";

const code = (error: unknown) => (error as { code?: string } | null)?.code;
const toCustomer = (row: Record<string, unknown>): CreditCustomer => ({ id: String(row.id), name: String(row.name), phone: String(row.phone), balance: Number(row.balance_clp) });

/** Clientes con saldo para la caja. Si esto falla, la caja sigue vendiendo y solo no ofrece el saldo. */
export async function listCreditOptions(): Promise<CreditOption[]> {
  try {
    const { rows } = await queryDatabase("admin", "SELECT id, name, phone, balance_clp FROM public.pdh_credit_customers WHERE balance_clp > 0 ORDER BY lower(name)");
    return rows.map(row => ({ id: String(row.id), name: String(row.name), phoneEnd: String(row.phone).replace(/\D/g, "").slice(-4), balance: Number(row.balance_clp) }));
  } catch (error) {
    console.error("[caja] Saldos no disponibles:", code(error) ?? "error");
    return [];
  }
}

export async function listCreditCustomers(): Promise<CreditCustomer[]> {
  const { rows } = await queryDatabase("admin", "SELECT id, name, phone, balance_clp FROM public.pdh_credit_customers ORDER BY balance_clp = 0, lower(name)");
  return rows.map(toCustomer);
}

export async function listCreditMovements(customerId: string): Promise<CreditMovement[]> {
  const { rows } = await queryDatabase("admin", `SELECT m.id, m.created_at, m.kind, m.amount_clp, m.user_name, m.note, s.number FROM public.pdh_credit_movements m
    LEFT JOIN public.pdh_pos_sales s ON s.id = m.sale_id WHERE m.customer_id = $1 ORDER BY m.created_at DESC LIMIT 200`, [customerId]);
  return rows.map(row => ({ id: String(row.id), createdAt: new Date(row.created_at as string).toISOString(), kind: row.kind as CreditMovement["kind"], amount: Number(row.amount_clp),
    saleNumber: row.number === null ? null : Number(row.number), userName: String(row.user_name), note: String(row.note) }));
}

interface Movement { id: string; customerId: string; kind: CreditMovement["kind"]; amount: number; saleId?: string; userName: string; note: string }

/** Mueve el saldo y deja el registro, siempre juntos. Devuelve el saldo que queda. */
async function move(client: PoolClient, input: Movement) {
  const { rows } = await client.query("SELECT balance_clp FROM public.pdh_credit_customers WHERE id = $1 FOR UPDATE", [input.customerId]);
  if (!rows[0]) throw new PosError("No encontramos a ese cliente. Recarga la página.");
  const balance = Number(rows[0].balance_clp);
  const { rows: repeated } = await client.query("SELECT 1 FROM public.pdh_credit_movements WHERE id = $1", [input.id]);
  if (repeated[0]) return balance;
  const next = balance + input.amount;
  if (next < 0) throw new PosError(`El saldo del cliente no alcanza: le quedan $${balance.toLocaleString("es-CL")}.`);
  if (next > 99_999_999) throw new PosError("El saldo quedaría demasiado alto. Revisa el monto.");
  await client.query("UPDATE public.pdh_credit_customers SET balance_clp = $2 WHERE id = $1", [input.customerId, next]);
  await client.query("INSERT INTO public.pdh_credit_movements (id, customer_id, kind, amount_clp, sale_id, user_name, note) VALUES ($1, $2, $3, $4, $5, $6, $7)",
    [input.id, input.customerId, input.kind, input.amount, input.saleId ?? null, input.userName, input.note]);
  return next;
}

export async function createCreditCustomer(input: { movementId: string; name: string; phone: string; amount: number; note: string }, userName: string) {
  try {
    return await withDatabaseTransaction("admin", async client => {
      const { rows: repeated } = await client.query("SELECT customer_id FROM public.pdh_credit_movements WHERE id = $1", [input.movementId]);
      if (repeated[0]) return String(repeated[0].customer_id);
      const { rows } = await client.query("INSERT INTO public.pdh_credit_customers (name, phone) VALUES ($1, $2) RETURNING id", [input.name, input.phone]);
      const id = String(rows[0].id);
      await move(client, { id: input.movementId, customerId: id, kind: "carga", amount: input.amount, userName, note: input.note });
      return id;
    });
  } catch (error) {
    if (code(error) === "23505") throw new PosError("Ya existe un cliente con ese nombre y teléfono. Búscalo en la lista y cárgale el crédito ahí.");
    throw error;
  }
}

export async function addCredit(input: { movementId: string; customerId: string; kind: "carga" | "ajuste"; amount: number; note: string }, userName: string) {
  return withDatabaseTransaction("admin", client => move(client, { id: input.movementId, customerId: input.customerId, kind: input.kind,
    amount: input.kind === "carga" ? input.amount : -input.amount, userName, note: input.note }));
}

/** Dentro de la venta: si el saldo no alcanza, la venta completa se deshace. */
export function spendCredit(client: PoolClient, input: { customerId: string; amount: number; saleId: string; userName: string }) {
  return move(client, { id: crypto.randomUUID(), customerId: input.customerId, kind: "uso", amount: -input.amount, saleId: input.saleId, userName: input.userName, note: "" });
}

/** Al anular: devuelve lo que esa venta haya usado. Las ventas sin saldo ni siquiera consultan estas tablas. */
export async function refundCredit(client: PoolClient, saleId: string, userName: string) {
  const { rows: sales } = await client.query(`SELECT 1 FROM public.pdh_pos_sales WHERE id = $1 AND status = 'voided'
    AND (payment_method = 'saldo' OR payments @> '[{"method":"saldo"}]'::jsonb)`, [saleId]);
  if (!sales[0]) return;
  const { rows } = await client.query(`SELECT customer_id, amount_clp FROM public.pdh_credit_movements u WHERE sale_id = $1 AND kind = 'uso'
    AND NOT EXISTS (SELECT 1 FROM public.pdh_credit_movements d WHERE d.sale_id = u.sale_id AND d.kind = 'devolucion')`, [saleId]);
  if (rows[0]) await move(client, { id: crypto.randomUUID(), customerId: String(rows[0].customer_id), kind: "devolucion", amount: -Number(rows[0].amount_clp), saleId, userName, note: "" });
}
