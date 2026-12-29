import "server-only";
import { queryDatabase, withDatabaseTransaction } from "@/lib/db/server";
import type { CostHistory } from "@/lib/margin";

/** Costos de compra: solo para el administrador. Nunca van en el catálogo que recibe la caja del vendedor. */
export async function listCurrentCosts(): Promise<Map<string, number>> {
  const { rows } = await queryDatabase("admin", `SELECT DISTINCT ON (product_id) product_id, cost_clp FROM public.pdh_product_costs
    ORDER BY product_id, created_at DESC, id DESC`);
  return new Map(rows.filter(row => row.cost_clp !== null).map(row => [String(row.product_id), Number(row.cost_clp)]));
}

export async function getProductCost(id: string): Promise<number | null> {
  const { rows } = await queryDatabase("admin", "SELECT cost_clp FROM public.pdh_product_costs WHERE product_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1", [id]);
  return rows[0]?.cost_clp == null ? null : Number(rows[0].cost_clp);
}

export async function listCostHistory(): Promise<CostHistory> {
  const { rows } = await queryDatabase("admin", "SELECT product_id, created_at, cost_clp FROM public.pdh_product_costs ORDER BY created_at, id");
  const history: CostHistory = new Map();
  for (const row of rows) {
    const id = String(row.product_id), entries = history.get(id) ?? [];
    entries.push({ from: new Date(row.created_at as string).toISOString(), cost: row.cost_clp === null ? null : Number(row.cost_clp) });
    history.set(id, entries);
  }
  return history;
}

/** Guarda un costo nuevo. Dentro de las 24 horas corrige el último, para que un error de tipeo no quede en el historial. */
export async function setProductCost(id: string, value: number | null) {
  return withDatabaseTransaction("admin", async client => {
    const { rows: products } = await client.query("SELECT id FROM public.pdh_products WHERE id = $1 AND status <> 'archived' FOR UPDATE", [id]);
    if (!products[0]) return false;
    const { rows } = await client.query(`SELECT id, cost_clp, created_at > now() - interval '24 hours' AS recent FROM public.pdh_product_costs
      WHERE product_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`, [id]);
    const last = rows[0];
    if (last ? (last.cost_clp === null ? null : Number(last.cost_clp)) === value : value === null) return true;
    if (last?.recent) await client.query("UPDATE public.pdh_product_costs SET cost_clp = $2 WHERE id = $1", [last.id, value]);
    else await client.query("INSERT INTO public.pdh_product_costs (product_id, cost_clp) VALUES ($1, $2)", [id, value]);
    return true;
  });
}
