import "server-only";
import { queryDatabase } from "@/lib/db/server";
import { posCatalogSql, saleColumns, toPosCatalogItem, toSale } from "@/lib/data/pos";
import type { PosItemRef, PosItemVersion } from "@/lib/pos";
import type { PosTerminalSnapshot, PosTerminalUpdate } from "@/lib/pos-terminal";
import type { CreditOption } from "@/lib/credit";

type Row = Record<string, unknown>;
const list = (value: unknown) => (value ?? []) as Row[];
const creditOptions = (rows: Row[]): CreditOption[] => rows.map(row => ({ id: String(row.id), name: String(row.name), phoneEnd: String(row.phone_end ?? ""), balance: Number(row.balance_clp) }));
const creditColumns = "id,name,right(regexp_replace(phone, '[^0-9]', '', 'g'), 4) AS phone_end,balance_clp";
const emptyCredits = "SELECT NULL::uuid AS id,NULL::text AS name,NULL::text AS phone_end,0 AS balance_clp WHERE false";
async function withOptionalCredits<T>(read: (credits: boolean) => Promise<T>): Promise<T> {
  try { return await read(true); }
  catch (error) {
    const code = (error as { code?: string } | null)?.code;
    // As before, a missing/unavailable credit schema must not stop cash sales.
    // Other DB errors still surface; if the error is not from credit, the retry fails too.
    if (!["42P01", "42703", "42501"].includes(code ?? "")) throw error;
    console.warn("[caja] Saldos no disponibles; se reintenta sin ellos.");
    return read(false);
  }
}
const currentKeys = `SELECT 'product' AS type,id,xmin::text AS version FROM public.pdh_products WHERE status <> 'archived'
  UNION ALL SELECT 'pokemon-single',id,xmin::text FROM public.pdh_pokemon_singles`;
const catalogFor = (relation: "changed" | "refs") => posCatalogSql(
  `AND id IN (SELECT id FROM ${relation} WHERE type='product')`,
  `AND id IN (SELECT id FROM ${relation} WHERE type='pokemon-single')`,
);
const inventory = (row: Row) => ({ items: list(row.catalog).map(toPosCatalogItem), removed: list(row.removed) as unknown as PosItemRef[] });

/** First load sends the catalog. Later syncs compare row versions and send only
 * changed/new/deleted products, even after changes from other devices or online orders.
 * The remaining live sections are separate projections of the same SQL snapshot. */
export async function getPosTerminalSnapshot(sellerId: string | null, versions: PosItemVersion[] = []): Promise<PosTerminalSnapshot> {
  const { rows: [row] } = await withOptionalCredits(credits => queryDatabase("admin", `WITH
    cash AS (SELECT number,opened_at,opened_by FROM public.pdh_cash_sessions WHERE closed_at IS NULL),
    known AS (SELECT DISTINCT ON (type,id) type,id,version FROM jsonb_to_recordset($2::jsonb) AS v(type text,id uuid,version text)),
    current_keys AS (${currentKeys}),
    changed AS (SELECT c.type,c.id FROM current_keys c LEFT JOIN known k USING(type,id)
      WHERE k.version IS DISTINCT FROM c.version AND ($1::uuid IS NULL OR EXISTS (SELECT 1 FROM cash))),
    catalog AS (${catalogFor("changed")}),
    sales AS (SELECT ${saleColumns} FROM public.pdh_pos_sales
      WHERE created_at >= (date_trunc('day', now() AT TIME ZONE 'America/Santiago') AT TIME ZONE 'America/Santiago')
        AND ($1::uuid IS NULL OR seller_id=$1) AND ($1::uuid IS NULL OR EXISTS (SELECT 1 FROM cash))
      ORDER BY created_at DESC LIMIT 300),
    credits AS (${credits ? `SELECT ${creditColumns} FROM public.pdh_credit_customers
      WHERE balance_clp>0 AND ($1::uuid IS NULL OR EXISTS (SELECT 1 FROM cash))` : emptyCredits})
    SELECT (SELECT jsonb_agg(catalog ORDER BY name,id) FROM catalog) AS catalog,
      (SELECT jsonb_agg(jsonb_build_object('type',k.type,'id',k.id)) FROM known k LEFT JOIN current_keys c USING(type,id) WHERE c.id IS NULL) AS removed,
      (SELECT jsonb_agg(sales ORDER BY created_at DESC) FROM sales) AS sales,
      (SELECT jsonb_agg(credits ORDER BY lower(name),id) FROM credits) AS credits,
      (SELECT to_jsonb(cash) FROM cash LIMIT 1) AS cash`, [sellerId, JSON.stringify(versions)]));
  const cash = row.cash as Row | null;
  return {
    inventory: inventory(row), sales: list(row.sales).map(toSale), credits: creditOptions(list(row.credits)),
    cash: cash ? { number: Number(cash.number), openedAt: new Date(String(cash.opened_at)).toISOString(), openedBy: String(cash.opened_by) } : null,
  };
}

/** The persisted sale is the source of truth for receipt, affected inventory and
 * credit. This also works on an idempotent retry and after an annulment. */
export async function getPosSaleUpdate(id: string, sellerId: string | null): Promise<PosTerminalUpdate> {
  const { rows: [row] } = await withOptionalCredits(credits => queryDatabase("admin", `WITH
    sale AS (SELECT ${saleColumns} FROM public.pdh_pos_sales WHERE id=$1 AND ($2::uuid IS NULL OR seller_id=$2)),
    refs AS (SELECT DISTINCT i->>'type' AS type,(i->>'id')::uuid AS id FROM sale CROSS JOIN LATERAL jsonb_array_elements(items) i
      WHERE i->>'type' IN ('product','pokemon-single')),
    catalog AS (${catalogFor("refs")}),
    credits AS (${credits ? `SELECT ${creditColumns} FROM public.pdh_credit_customers WHERE id IN (
      SELECT customer_id FROM public.pdh_credit_movements WHERE sale_id IN (SELECT id FROM sale) AND kind='uso')` : emptyCredits})
    SELECT (SELECT to_jsonb(sale) FROM sale) AS sale,
      (SELECT jsonb_agg(catalog) FROM catalog) AS catalog,
      (SELECT jsonb_agg(refs) FROM refs WHERE NOT EXISTS (SELECT 1 FROM catalog c WHERE c.type=refs.type AND c.id=refs.id)) AS removed,
      (SELECT jsonb_agg(credits) FROM credits) AS credits`, [id, sellerId]));
  if (!row.sale) throw new Error("No se encontró la venta autorizada.");
  return { inventory: inventory(row), credits: creditOptions(list(row.credits)), sale: toSale(row.sale as Row) };
}

/** Refresh only the selected items after a price/stock conflict or barcode change. */
export async function getPosSelectionUpdate(refs: PosItemRef[], creditId?: string): Promise<PosTerminalUpdate> {
  if (!refs.length && !creditId) return { inventory: { items: [], removed: [] }, credits: [] };
  const { rows: [row] } = await withOptionalCredits(credits => queryDatabase("admin", `WITH
    refs AS (SELECT DISTINCT type,id FROM jsonb_to_recordset($1::jsonb) AS v(type text,id uuid)),
    catalog AS (${catalogFor("refs")}),
    credits AS (${credits ? `SELECT ${creditColumns} FROM public.pdh_credit_customers WHERE id=$2::uuid AND balance_clp>0` : `${emptyCredits} AND $2::uuid IS NOT NULL`})
    SELECT (SELECT jsonb_agg(catalog) FROM catalog) AS catalog,
      (SELECT jsonb_agg(refs) FROM refs WHERE NOT EXISTS (SELECT 1 FROM catalog c WHERE c.type=refs.type AND c.id=refs.id)) AS removed,
      (SELECT jsonb_agg(credits) FROM credits) AS credits`, [JSON.stringify(refs), creditId ?? null]));
  const credits = creditOptions(list(row.credits));
  if (creditId && !credits.length) credits.push({ id: creditId, name: "", phoneEnd: "", balance: 0 });
  return { inventory: inventory(row), credits };
}
