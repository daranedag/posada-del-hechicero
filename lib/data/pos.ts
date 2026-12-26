import "server-only";
import { queryDatabase } from "@/lib/db/server";
import { posMaxLines, type PosCatalogItem, type PosSale, type PosSaleInput } from "@/lib/pos";

export class PosError extends Error {
  constructor(message: string, public short: string[] = []) { super(message); }
}

const errorParts = (error: unknown) => ({
  message: error instanceof Error ? error.message : "",
  detail: error && typeof error === "object" && "detail" in error ? String((error as { detail?: unknown }).detail ?? "") : "",
});

/** Todo lo que se puede vender en caja: productos no archivados y singles Pokémon. */
export async function listPosCatalog(): Promise<PosCatalogItem[]> {
  const { rows } = await queryDatabase("admin", `
    SELECT 'product' AS type, id, name,
      concat_ws(' · ', CASE category WHEN 'board-game' THEN 'Juego de mesa' WHEN 'tcg' THEN 'TCG' WHEN 'accessory' THEN 'Accesorio'
        WHEN 'printer-accessory' THEN 'Pinturas e imprimantes' ELSE category END,
        CASE game_system WHEN 'magic' THEN 'Magic' WHEN 'pokemon' THEN 'Pokémon' WHEN 'mitos-y-leyendas' THEN 'Mitos y Leyendas' END) AS detail,
      barcode, price_clp, stock, reserved_stock, status = 'published' AS published
    FROM public.pdh_products WHERE status <> 'archived'
    UNION ALL
    SELECT 'pokemon-single', id, name, concat_ws(' · ', 'Single Pokémon', set_name, '#' || collector_number, condition, upper(language),
        NULLIF(variant, 'Normal')),
      NULL, price_clp, stock, reserved_stock, status = 'published'
    FROM public.pdh_pokemon_singles
    ORDER BY name`);
  return rows.map(row => ({
    type: row.type === "pokemon-single" ? "pokemon-single" : "product", id: String(row.id), name: String(row.name), detail: String(row.detail ?? ""),
    barcode: row.barcode ? String(row.barcode) : null, price: row.price_clp === null ? null : Number(row.price_clp),
    stock: row.stock === null ? null : Number(row.stock), reserved: Number(row.reserved_stock ?? 0), published: !!row.published,
  }));
}

export async function createPosSale(input: PosSaleInput, user: { id: string; name: string }) {
  if (input.lines.length > posMaxLines) throw new PosError("La venta tiene demasiadas líneas.");
  const items = input.lines.map(line => line.type === "free"
    ? { type: "free", name: line.name, quantity: line.quantity, unit_price_clp: line.unitPrice }
    : { type: line.type, id: line.id, quantity: line.quantity, ...(line.unitPrice !== undefined ? { unit_price_clp: line.unitPrice } : {}) });
  try {
    const { rows } = await queryDatabase("admin",
      "SELECT public.pdh_pos_create_sale($1::jsonb, $2, $3, $4, $5, $6, $7, $8) AS sale",
      [JSON.stringify(items), input.payment, input.receipt, input.discount, input.note, user.id, user.name, input.allowShort]);
    const sale = rows[0].sale as { id: string; number: number; total_clp: number; short: string[] };
    return { number: Number(sale.number), total: Number(sale.total_clp), short: sale.short ?? [] };
  } catch (error) {
    const { message, detail } = errorParts(error);
    if (message === "PDH_POS_SHORT") {
      const short = detail ? detail.split(" | ") : [];
      throw new PosError(`El stock registrado no alcanza para: ${short.join(", ")}.`, short);
    }
    if (message === "PDH_POS_PRICE") throw new PosError(`«${detail}» no tiene precio en la web: escribe el precio de venta en la línea.`);
    if (message === "PDH_POS_PRODUCT") throw new PosError(`${detail ? `«${detail}»` : "Un producto"} ya no está disponible (fue archivado o eliminado). Recarga la caja.`);
    if (message === "PDH_POS_DISCOUNT") throw new PosError("El descuento no puede ser mayor que el total.");
    if (message === "PDH_POS_INVALID") throw new PosError("Revisa las líneas de la venta: hay una cantidad, precio o medio de pago inválido.");
    throw error;
  }
}

export async function voidPosSale(id: string, userId: string, reason: string) {
  try {
    await queryDatabase("admin", "SELECT public.pdh_pos_void_sale($1, $2, $3)", [id, userId, reason]);
  } catch (error) {
    if (errorParts(error).message === "PDH_POS_NOT_FOUND") throw new PosError("No encontramos esa venta.");
    throw error;
  }
}

/** Asigna un código de barras a un producto. Devuelve el nombre del producto que ya lo tenía, si había uno. */
export async function assignBarcode(productId: string, barcode: string) {
  const { rows } = await queryDatabase("admin", `
    WITH previous AS (SELECT name FROM public.pdh_products WHERE barcode = $2 AND id <> $1 LIMIT 1),
    updated AS (UPDATE public.pdh_products SET barcode = $2 WHERE id = $1 AND status <> 'archived' RETURNING name)
    SELECT (SELECT name FROM updated) AS name, (SELECT name FROM previous) AS previous`, [productId, barcode]);
  if (!rows[0]?.name) throw new PosError("No encontramos ese producto.");
  return { name: String(rows[0].name), previous: rows[0].previous ? String(rows[0].previous) : null };
}

const saleColumns = `id, number, created_at, seller_name, items, subtotal_clp, discount_clp, total_clp, payment_method,
  receipt_number, note, status, voided_at, void_reason`;
const toSale = (row: Record<string, unknown>) => ({
  ...row, number: Number(row.number), subtotal_clp: Number(row.subtotal_clp), discount_clp: Number(row.discount_clp),
  total_clp: Number(row.total_clp), created_at: String(row.created_at), voided_at: row.voided_at ? String(row.voided_at) : null,
}) as PosSale;

export async function listTodaySales() {
  const { rows } = await queryDatabase("admin", `SELECT ${saleColumns} FROM public.pdh_pos_sales
    WHERE created_at >= (date_trunc('day', now() AT TIME ZONE 'America/Santiago') AT TIME ZONE 'America/Santiago')
    ORDER BY created_at DESC LIMIT 300`);
  return rows.map(toSale);
}

export interface PosSalesFilter {
  from: string;
  to: string;
  hourFrom: string;
  hourTo: string;
  payment: string;
  seller: string;
  query: string;
  voided: boolean;
}

/** Ventas de un tramo en hora de Chile (fechas inclusive). Máximo 5.000 ventas por consulta. */
export async function listSalesInRange(filter: PosSalesFilter) {
  const { rows } = await queryDatabase("admin", `
    SELECT ${saleColumns} FROM public.pdh_pos_sales
    WHERE created_at >= ($1::date::timestamp AT TIME ZONE 'America/Santiago')
      AND created_at < (($2::date + 1)::timestamp AT TIME ZONE 'America/Santiago')
      AND ($3 = '' OR to_char(created_at AT TIME ZONE 'America/Santiago', 'HH24:MI') >= $3)
      AND ($4 = '' OR to_char(created_at AT TIME ZONE 'America/Santiago', 'HH24:MI') <= $4)
      AND ($5 = '' OR payment_method = $5)
      AND ($6 = '' OR seller_name = $6)
      AND ($7 = '' OR receipt_number = $7 OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(items) i WHERE i->>'name' ILIKE '%' || $9 || '%'))
      AND ($8 OR status = 'completed')
    ORDER BY created_at DESC LIMIT 5000`,
    [filter.from, filter.to, filter.hourFrom, filter.hourTo, filter.payment, filter.seller, filter.query, filter.voided, filter.query.replace(/[%_\\]/g, "\\$&")]);
  return rows.map(toSale);
}

export async function listSellers() {
  const { rows } = await queryDatabase("admin", "SELECT DISTINCT seller_name FROM public.pdh_pos_sales WHERE seller_name <> '' ORDER BY 1 LIMIT 50");
  return rows.map(row => String(row.seller_name));
}
