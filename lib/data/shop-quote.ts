import "server-only";
import type { PoolClient } from "pg";
import { canBuy, type CartItem, type Quote, type CartLine, type QuoteProduct } from "@/lib/shop";
import { withDatabaseTransaction } from "@/lib/db/server";
import { productHref } from "@/lib/store-showcase";

const productSelect = `SELECT 'product' AS type,id,name,price_clp,stock,availability::text AS availability,
 COALESCE(NULLIF(image_url, ''), gallery_images->0->>'image_url') AS image_url, NULL::text AS set_name, NULL::text AS collector_number, NULL::text AS condition, NULL::text AS language, NULL::text AS variant`;
const singleSelect = `SELECT 'pokemon-single' AS type,id,name,price_clp,stock,'disponible' AS availability,
 image_url,set_name::text,collector_number::text,condition::text,language::text,variant::text`;

/** Read at most two batches; a quote without locks uses a single statement/snapshot. */
export async function readQuoteRows(client: Pick<PoolClient, "query">, items: CartItem[], lock = false) {
  const products = items.filter(item => item.type === "product").map(item => item.id);
  const singles = items.filter(item => item.type === "pokemon-single").map(item => item.id);
  const productSql = `${productSelect} FROM public.pdh_products WHERE status='published' AND id=ANY($1::uuid[])`;
  const singleSql = `${singleSelect} FROM public.pdh_pokemon_singles WHERE status='published' AND id=ANY($${lock ? 1 : 2}::uuid[])`;
  if (!lock) {
    const { rows } = await client.query(`${productSql} UNION ALL ${singleSql}`, [products, singles]);
    return rows;
  }
  // The old per-item order was pokemon-single, then product. Preserve it,
  // and lock UUIDs deterministically inside each table.
  const rows = [];
  if (singles.length) rows.push(...(await client.query(`${singleSql} ORDER BY id FOR UPDATE`, [singles])).rows);
  if (products.length) rows.push(...(await client.query(`${productSql} ORDER BY id FOR UPDATE`, [products])).rows);
  return rows;
}

export async function quoteWith(client: PoolClient, items: CartItem[], lock = false): Promise<Quote> {
  const lines: CartLine[] = [], issues: string[] = [];
  const products: QuoteProduct[] = [];
  const rows = await readQuoteRows(client, items, lock);
  const byKey = new Map(rows.map(row => [`${row.type}:${row.id}`, row]));
  for (const item of items) {
    const product = item.type === "product";
    const row = byKey.get(`${item.type}:${item.id.toLowerCase()}`);
    if (!row) { const issue = "Un producto ya no está publicado. Quítalo del carro."; issues.push(issue); products.push({ type: item.type, id: item.id, name: "Producto no publicado", image: null, href: null, stock: null, issue }); continue; }
    const name = product ? row.name : `${row.name} · ${row.set_name} #${row.collector_number} · ${row.condition} · ${row.language} · ${row.variant}`;
    const availability = product && row.availability === "agotado" && row.stock > 0 ? "disponible" : row.availability;
    const preview: QuoteProduct = { type: item.type, id: item.id, name, image: row.image_url ?? null, href: product ? productHref({id: item.id, name}) : `/singles/pokemon/${item.id}`, stock: row.stock, issue: null };
    products.push(preview);
    if (!canBuy(row.price_clp, row.stock, availability)) { preview.issue = "No disponible para compra online. Quita el producto o consulta a la tienda."; issues.push(`${name}: no disponible para compra online.`); continue; }
    const line = { ...item, name: String(name), unitPrice: Number(row.price_clp), stock: Number(row.stock) };
    if (item.quantity > line.stock) { preview.issue = `Quedan ${line.stock} unidades. Ajusta la cantidad.`; issues.push(`${name}: quedan ${line.stock} unidades.`); }
    lines.push(line);
  }
  const total = lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
  if (total > 2147483647) issues.push("El total supera el límite de compra online.");
  return { lines, total, issues, products };
}
export const quoteCart = (items: CartItem[]) => withDatabaseTransaction("public", client => quoteWith(client, items));

