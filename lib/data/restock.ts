import "server-only";
import { queryDatabase } from "@/lib/db/server";
import { salesScopeSql, salesScopeValues } from "@/lib/data/pos-sales-sql";
import { addDays, chileDay, parsePosFilter, type PosFilter } from "@/lib/pos";
import type { RestockDays, RestockLine } from "@/lib/restock";

// Reuse the exact channel/status/date filters of the sales report. Aggregate
// sold product quantities before joining current inventory; do not load sales,
// singles, images or the complete cost history.
const inventorySql = `WITH ${salesScopeSql}, sold AS (
 SELECT product_id,sum(quantity) AS units FROM lines WHERE type='product' AND product_id IS NOT NULL GROUP BY product_id
), inventory AS (
 SELECT p.id,p.name,concat_ws(' · ',CASE category WHEN 'board-game' THEN 'Juego de mesa' WHEN 'tcg' THEN 'TCG' WHEN 'accessory' THEN 'Accesorio'
   WHEN 'printer-accessory' THEN 'Pinturas e imprimantes' ELSE category END,
   CASE game_system WHEN 'magic' THEN 'Magic' WHEN 'pokemon' THEN 'Pokémon' WHEN 'mitos-y-leyendas' THEN 'Mitos y Leyendas' END) AS "group",
   p.barcode,p.stock,p.price_clp,COALESCE(s.units,0) AS sold,
   GREATEST(COALESCE(s.units,0),COALESCE(p.min_stock,0))-p.stock AS suggested
 FROM public.pdh_products p LEFT JOIN sold s ON s.product_id=p.id::text WHERE p.status<>'archived' AND p.stock IS NOT NULL
)`;
export const restockSql = `${inventorySql}
 SELECT i.id,i.name,i."group",i.barcode,i.stock,i.sold,i.suggested,c.cost_clp AS cost FROM inventory i
 LEFT JOIN LATERAL (SELECT cost_clp FROM public.pdh_product_costs WHERE product_id=i.id ORDER BY created_at DESC,id DESC LIMIT 1) c ON true
 WHERE i.suggested>0`;
export const periodInventorySql = `${inventorySql}
 SELECT count(*) FILTER (WHERE suggested>0)::int AS restock,
 CASE WHEN $12::boolean THEN COALESCE(jsonb_agg(jsonb_build_object('name',name,'units',stock,'value',stock::bigint*COALESCE(price_clp,0))
   ORDER BY stock::bigint*COALESCE(price_clp,0) DESC,name) FILTER (WHERE stock>0 AND sold=0),'[]') ELSE '[]'::jsonb END AS unsold FROM inventory`;

export async function getRestock(days: RestockDays, today = chileDay()) {
  const filter = parsePosFilter({ desde: addDays(today, 1 - Number(days)), hasta: today });
  const { rows } = await queryDatabase("admin", restockSql, salesScopeValues(filter));
  return rows.map(row => ({ id: String(row.id), name: String(row.name), group: String(row.group || "Otros"), barcode: row.barcode == null ? null : String(row.barcode),
    stock: Number(row.stock), sold: Number(row.sold), suggested: Number(row.suggested), cost: row.cost == null ? null : Number(row.cost),
  } satisfies RestockLine)).sort((a,b) => a.group.localeCompare(b.group,"es") || b.sold-a.sold || a.name.localeCompare(b.name,"es"));
}

export async function getPeriodInventory(filter: PosFilter, monthly: boolean) {
  const { rows } = await queryDatabase("admin", periodInventorySql, [...salesScopeValues(filter), monthly]);
  return { restock: Number(rows[0].restock), unsold: (rows[0].unsold as { name: string; units: number; value: number }[]).sort((a,b) => b.value-a.value || a.name.localeCompare(b.name,"es")) };
}
