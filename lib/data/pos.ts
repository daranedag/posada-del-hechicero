import "server-only";
import { randomUUID } from "node:crypto";
import { productCatalogs, type ProductCatalogKey } from "@/lib/board-games";
import { internalBarcode } from "@/lib/labels";
import { refundCredit, spendCredit } from "@/lib/data/credit";
import { queryDatabase, withDatabaseTransaction } from "@/lib/db/server";
import { PosError } from "@/lib/pos-error";
import { posMaxLines, undoMinutes, type PosCatalogItem, type PosFilter, type PosLine, type PosSale, type PosSaleInput } from "@/lib/pos";
import { recordStockChange } from "@/lib/data/stock-cache";

export { PosError };

const errorParts = (error: unknown) => ({
  message: error instanceof Error ? error.message : "",
  detail: error && typeof error === "object" && "detail" in error ? String((error as { detail?: unknown }).detail ?? "") : "",
});

/** Internal fixed SQL fragments; callers must never supply untrusted predicates. */
export const posCatalogSql = (products = "", singles = "") => `
    SELECT 'product' AS type, id, name,
      concat_ws(' · ', CASE category WHEN 'board-game' THEN 'Juego de mesa' WHEN 'tcg' THEN 'TCG' WHEN 'accessory' THEN 'Accesorio'
        WHEN 'printer-accessory' THEN 'Pinturas e imprimantes' ELSE category END,
        CASE game_system WHEN 'magic' THEN 'Magic' WHEN 'pokemon' THEN 'Pokémon' WHEN 'mitos-y-leyendas' THEN 'Mitos y Leyendas' END) AS detail,
      barcode, price_clp, stock, reserved_stock, status = 'published' AS published,
      COALESCE(NULLIF(image_url, ''), gallery_images->0->>'image_url') AS image, min_stock, quick_sale, xmin::text AS version
    FROM public.pdh_products WHERE status <> 'archived' ${products}
    UNION ALL
    SELECT 'pokemon-single', id, name, concat_ws(' · ', 'Single Pokémon', set_name, '#' || collector_number, condition, upper(language),
        NULLIF(variant, 'Normal')),
      NULL, price_clp, stock, reserved_stock, status = 'published', NULLIF(image_url, ''), NULL, false, xmin::text
    FROM public.pdh_pokemon_singles WHERE true ${singles}`;

export const toPosCatalogItem = (row: Record<string, unknown>): PosCatalogItem => ({
    type: row.type === "pokemon-single" ? "pokemon-single" : "product", id: String(row.id), name: String(row.name), detail: String(row.detail ?? ""),
    barcode: row.barcode ? String(row.barcode) : null, price: row.price_clp === null ? null : Number(row.price_clp),
    stock: row.stock === null ? null : Number(row.stock), reserved: Number(row.reserved_stock ?? 0), published: !!row.published,
    image: row.image ? String(row.image) : null, minStock: row.min_stock === null ? null : Number(row.min_stock), quick: !!row.quick_sale,
    version: String(row.version),
});

/** Todo lo que se puede vender en caja: productos no archivados y singles Pokémon. */
export async function listPosCatalog(): Promise<PosCatalogItem[]> {
  const { rows } = await queryDatabase("admin", `${posCatalogSql()} ORDER BY name`);
  return rows.map(toPosCatalogItem);
}

export async function createPosSale(input: PosSaleInput, user: { id: string | null; sellerId?: string; name: string; requireCash?: boolean }) {
  if (input.lines.length > posMaxLines) throw new PosError("La venta tiene demasiadas líneas.");
  const items = input.lines.map(line => line.type === "free"
    ? { type: "free", name: line.name, quantity: line.quantity, unit_price_clp: line.unitPrice }
    : { type: line.type, id: line.id, quantity: line.quantity, ...(line.unitPrice !== undefined ? { unit_price_clp: line.unitPrice } : {}) });
  const { split } = input;
  if (split && (split.payment === input.payment || split.amount >= input.total)) throw new PosError("Revisa el pago dividido: usa dos medios distintos y un monto menor al total.");
  const payments = split ? [{ method: input.payment, amount: input.total - split.amount }, { method: split.payment, amount: split.amount }] : null;
  const credit = input.payment === "saldo" ? input.total - (split?.amount ?? 0) : split?.payment === "saldo" ? split.amount : 0;
  const { creditCustomer } = input;
  if ((credit > 0) !== !!creditCustomer) throw new PosError("Elige el cliente que paga con su saldo a favor.");
  try {
    const sale = await withDatabaseTransaction("admin", async (client): Promise<{ id: string; number: number; total_clp: number; items: PosLine[]; short?: string[]; creditLeft?: number }> => {
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 1))", [input.requestId]);
      const { rows: previous } = await client.query<{ id: string; number: number; total_clp: number; items: PosLine[]; seller_id: string | null; created_by: string | null }>("SELECT id, number, total_clp, items, seller_id, created_by FROM public.pdh_pos_sales WHERE request_id = $1", [input.requestId]);
      if (previous[0]) {
        if (previous[0].seller_id !== (user.sellerId ?? null) || previous[0].created_by !== user.id) throw new PosError("Este intento pertenece a otro usuario. No se registró otra venta.");
        return previous[0];
      }
      const { rows: sessions } = await client.query("SELECT id FROM public.pdh_cash_sessions WHERE closed_at IS NULL FOR SHARE");
      if (user.requireCash && !sessions[0]) throw new PosError("La caja está cerrada. Recarga la página para abrirla.");
      const { rows } = await client.query<{ sale: { id: string; number: number; total_clp: number; short: string[] } }>(
        "SELECT public.pdh_pos_create_sale($1::jsonb, $2, $3, $4, $5, $6, $7, $8) AS sale",
        [JSON.stringify(items), input.payment === "saldo" ? "otro" : input.payment, input.receipt, input.discount, input.note, user.id, user.name, input.allowShort]);
      // Lanzar aquí deshace la venta: nunca se registra un monto distinto del que se cobró.
      if (Number(rows[0].sale.total_clp) !== input.total) throw new PosError("Un precio cambió mientras armabas la venta. Ya está actualizado: revisa el total y cobra de nuevo.");
      const { rows: saved } = await client.query<{ items: PosLine[] }>("UPDATE public.pdh_pos_sales SET seller_id = $2, request_id = $3, cash_session_id = $4, payments = $5::jsonb WHERE id = $1 RETURNING items",
        [rows[0].sale.id, user.sellerId ?? null, input.requestId, sessions[0]?.id ?? null, payments ? JSON.stringify(payments) : null]);
      const complete = { ...rows[0].sale, items: saved[0].items };
      if (!creditCustomer) return complete;
      // La función de venta no conoce el saldo: se registra aquí, en la misma transacción.
      if (input.payment === "saldo") await client.query("UPDATE public.pdh_pos_sales SET payment_method = 'saldo' WHERE id = $1", [rows[0].sale.id]);
      return { ...complete, creditLeft: await spendCredit(client, { customerId: creditCustomer, amount: credit, saleId: rows[0].sale.id, userName: user.name }) };
    });
    recordStockChange(sale.items);
    return { id: sale.id, number: Number(sale.number), total: Number(sale.total_clp), short: sale.short ?? [], ...(sale.creditLeft === undefined ? {} : { creditLeft: sale.creditLeft }) };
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

export async function voidPosSale(id: string, user: { id: string; name: string }, reason: string) {
  try {
    const items = await withDatabaseTransaction("admin", async client => {
      // Si ya estaba anulada se conserva quién lo hizo.
      const { rows } = await client.query<{ status: string; items: PosLine[] }>("SELECT status, items FROM public.pdh_pos_sales WHERE id = $1 FOR UPDATE", [id]);
      await client.query("SELECT public.pdh_pos_void_sale($1, $2, $3)", [id, user.id, reason]);
      if (rows[0]?.status === "completed") await client.query("UPDATE public.pdh_pos_sales SET voided_by_name = $2 WHERE id = $1", [id, user.name]);
      await refundCredit(client, id, user.name);
      return rows[0]?.items ?? [];
    });
    recordStockChange(items);
  } catch (error) {
    if (errorParts(error).message === "PDH_POS_NOT_FOUND") throw new PosError("No encontramos esa venta.");
    throw error;
  }
}

export async function setMinStock(id: string, value: number | null) {
  const { rowCount } = await queryDatabase("admin", "UPDATE public.pdh_products SET min_stock = $2 WHERE id = $1 AND status <> 'archived'", [id, value]);
  return !!rowCount;
}

/** Código propio de la tienda para los productos que no traen uno. Los que ya tienen conservan el suyo. */
export async function createInternalBarcodes(ids: string[]): Promise<Record<string, string>> {
  return withDatabaseTransaction("admin", async client => {
    const { rows } = await client.query("SELECT id, barcode FROM public.pdh_products WHERE id = ANY($1::uuid[]) AND status <> 'archived' ORDER BY id FOR UPDATE", [ids]);
    const codes: Record<string, string> = {};
    for (const row of rows) {
      let code = row.barcode ? String(row.barcode) : null;
      for (let attempt = 0; !code && attempt < 5; attempt++) {
        const candidate = internalBarcode();
        const { rowCount } = await client.query(`UPDATE public.pdh_products SET barcode = $2 WHERE id = $1
          AND NOT EXISTS (SELECT 1 FROM public.pdh_products other WHERE other.barcode = $2)
          AND NOT EXISTS (SELECT 1 FROM public.pdh_barcode_reference known WHERE known.barcode = $2)`, [row.id, candidate]);
        if (rowCount) code = candidate;
      }
      if (!code) throw new Error("Sin código libre");
      codes[String(row.id)] = code;
    }
    return codes;
  });
}

/** Producto mínimo creado al escanear: se puede vender y contar, y queda oculto en la web hasta marcar «Mostrar en la web» en su ficha. */
export async function createDraftProduct(input: { name: string; price: number; barcode: string; catalog: ProductCatalogKey }): Promise<PosCatalogItem> {
  const { category, gameSystem, item } = productCatalogs[input.catalog];
  const { rows } = await queryDatabase("admin", `INSERT INTO public.pdh_products (slug, category, game_system, name, description, price_clp, availability, status, barcode)
    VALUES ($1, $2, $3, $4, $4, $5, 'disponible', 'draft', $6) RETURNING id`, [`${item}-${randomUUID()}`, category, gameSystem, input.name, input.price, input.barcode]);
  return { type: "product", id: String(rows[0].id), name: input.name, detail: productCatalogs[input.catalog].title, barcode: input.barcode, price: input.price, stock: null, reserved: 0, published: false };
}

/** El vendedor deshace solo su última venta, dentro del plazo y del mismo turno de caja. */
export async function undoSellerSale(id: string, seller: { id: string; name: string }, reason: string) {
  const items = await withDatabaseTransaction("admin", async client => {
    // Primero el turno, igual que al vender y al cerrar: el cierre no puede quedar a medio camino.
    const { rows: sessions } = await client.query("SELECT id FROM public.pdh_cash_sessions WHERE closed_at IS NULL FOR SHARE");
    const { rows } = await client.query(`SELECT status, items, cash_session_id, voided_by_seller, created_at > now() - make_interval(mins => $3) AS recent,
        number = (SELECT max(number) FROM public.pdh_pos_sales WHERE seller_id = $2) AS latest
      FROM public.pdh_pos_sales WHERE id = $1 AND seller_id = $2 FOR UPDATE`, [id, seller.id, undoMinutes]);
    const sale = rows[0];
    if (!sale) throw new PosError("No encontramos esa venta entre las tuyas.");
    if (sale.status === "voided") {
      if (sale.voided_by_seller === seller.id) return sale.items as PosLine[];
      throw new PosError("Esa venta ya estaba anulada.");
    }
    if (!sale.latest) throw new PosError("Solo puedes deshacer tu última venta. Pide al administrador que anule esta.");
    if (!sale.recent) throw new PosError(`Pasaron más de ${undoMinutes} minutos. Pide al administrador que la anule.`);
    if (!sessions[0] || sale.cash_session_id !== sessions[0].id) throw new PosError("Esa venta es de una caja ya cerrada. Pide al administrador que la anule.");
    await client.query("SELECT public.pdh_pos_void_sale($1, NULL, $2)", [id, reason]);
    await client.query("UPDATE public.pdh_pos_sales SET voided_by_name = $2, voided_by_seller = $3 WHERE id = $1", [id, seller.name, seller.id]);
    await refundCredit(client, id, seller.name);
    return sale.items as PosLine[];
  });
  recordStockChange(items);
}

/** El vendedor guarda un código solo si el producto no tiene y nadie más lo usa. Queda registrado. */
export async function assignBarcodeAsSeller(productId: string, barcode: string, seller: { id: string; name: string }) {
  return withDatabaseTransaction("admin", async client => {
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 2))", [barcode]);
    const { rows } = await client.query(`UPDATE public.pdh_products SET barcode = $2 WHERE id = $1 AND barcode IS NULL AND status <> 'archived'
      AND NOT EXISTS (SELECT 1 FROM public.pdh_products other WHERE other.barcode = $2) RETURNING name`, [productId, barcode]);
    if (!rows[0]) return null;
    await client.query("INSERT INTO public.pdh_barcode_assignments (seller_id, seller_name, product_id, product_name, barcode) VALUES ($1, $2, $3, $4, $5)", [seller.id, seller.name, productId, rows[0].name, barcode]);
    return String(rows[0].name);
  });
}

export interface BarcodeAssignment { id: string; createdAt: string; sellerName: string; productName: string; barcode: string; active: boolean }

export async function listBarcodeAssignments(limit = 50): Promise<BarcodeAssignment[]> {
  const { rows } = await queryDatabase("admin", `SELECT a.id, a.created_at, a.seller_name, COALESCE(p.name, a.product_name) AS product_name, a.barcode, COALESCE(p.barcode = a.barcode, false) AS active
    FROM public.pdh_barcode_assignments a LEFT JOIN public.pdh_products p ON p.id = a.product_id ORDER BY a.created_at DESC LIMIT $1`, [limit]);
  return rows.map(row => ({ id: String(row.id), createdAt: new Date(row.created_at as string).toISOString(), sellerName: String(row.seller_name), productName: String(row.product_name), barcode: String(row.barcode), active: !!row.active }));
}

/** Quita el código mal guardado; si el administrador ya lo cambió, no toca nada. */
export async function removeAssignedBarcode(assignmentId: string) {
  await queryDatabase("admin", `UPDATE public.pdh_products p SET barcode = NULL FROM public.pdh_barcode_assignments a
    WHERE a.id = $1::bigint AND p.id = a.product_id AND p.barcode = a.barcode`, [assignmentId]);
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

export const saleColumns = `id, number, created_at, seller_name, items, subtotal_clp, discount_clp, total_clp, payment_method, payments,
  receipt_number, note, status, voided_at, void_reason`;
export const toSale = (row: Record<string, unknown>) => ({
  ...row, channel: "tienda", number: Number(row.number), subtotal_clp: Number(row.subtotal_clp), discount_clp: Number(row.discount_clp),
  total_clp: Number(row.total_clp), created_at: new Date(row.created_at as string).toISOString(), voided_at: row.voided_at ? new Date(row.voided_at as string).toISOString() : null,
}) as PosSale;

/** Ventas del día en la caja. Con sellerId, solo las de ese vendedor. */
export async function listTodaySales(sellerId: string | null = null) {
  const { rows } = await queryDatabase("admin", `SELECT ${saleColumns} FROM public.pdh_pos_sales
    WHERE created_at >= (date_trunc('day', now() AT TIME ZONE 'America/Santiago') AT TIME ZONE 'America/Santiago')
      AND ($1::uuid IS NULL OR seller_id = $1::uuid)
    ORDER BY created_at DESC LIMIT 300`, [sellerId]);
  return rows.map(toSale);
}

const likeText = (value: string) => value.replace(/[%_\\]/g, "\\$&");
const inRange = (column: string) => `${column} >= ($1::date::timestamp AT TIME ZONE 'America/Santiago')
      AND ${column} < (($2::date + 1)::timestamp AT TIME ZONE 'America/Santiago')
      AND ($3 = '' OR to_char(${column} AT TIME ZONE 'America/Santiago', 'HH24:MI') >= $3)
      AND ($4 = '' OR to_char(${column} AT TIME ZONE 'America/Santiago', 'HH24:MI') <= $4)`;

async function listStoreSales(filter: PosFilter) {
  const { rows } = await queryDatabase("admin", `
    SELECT ${saleColumns} FROM public.pdh_pos_sales
    WHERE ${inRange("created_at")}
      AND ($5 = '' OR payment_method = $5 OR payments @> jsonb_build_array(jsonb_build_object('method', $5::text)))
      AND ($6 = '' OR seller_name = $6)
      AND ($7 = '' OR receipt_number = $7 OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(items) i WHERE i->>'name' ILIKE '%' || $9 || '%'))
      AND ($8 OR status = 'completed')
    ORDER BY created_at DESC LIMIT 5000`,
    [filter.from, filter.to, filter.hourFrom, filter.hourTo, filter.payment, filter.seller, filter.query, filter.voided, likeText(filter.query)]);
  return rows.map(toSale);
}

/** Pedidos web pagados, por fecha de pago. Los reembolsados cuentan como anulados; los que están
 *  en revisión (contracargo o reembolso parcial) no suman hasta que se resuelvan. */
async function listOnlineSales(filter: PosFilter): Promise<PosSale[]> {
  const { rows } = await queryDatabase("admin", `
    SELECT id, paid_at, items, total_clp, status, COALESCE(refund_confirmed_at, updated_at) AS refunded_at
    FROM public.pdh_orders
    WHERE paid_at IS NOT NULL AND (status = 'paid' OR ($5 AND status = 'refunded'))
      AND ${inRange("paid_at")}
      AND ($6 = '' OR id::text ILIKE $6 || '%' OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(items) i WHERE i->>'name' ILIKE '%' || $6 || '%'))
    ORDER BY paid_at DESC LIMIT 5000`,
    [filter.from, filter.to, filter.hourFrom, filter.hourTo, filter.voided, likeText(filter.query)]);
  return rows.map(row => {
    const items = row.items as { type: "product" | "pokemon-single"; id: string; name: string; quantity: number; unitPrice: number }[];
    const total = Number(row.total_clp), refunded = row.status === "refunded";
    return {
      id: String(row.id), order_id: String(row.id), number: 0, channel: "online", created_at: new Date(row.paid_at as string).toISOString(), seller_name: "",
      items: items.map(item => ({ type: item.type, id: item.id, name: item.name, quantity: item.quantity, unit_price_clp: item.unitPrice, stock_taken: item.quantity })),
      subtotal_clp: total, discount_clp: 0, total_clp: total, payment_method: "mercadopago", receipt_number: "", note: "",
      status: refunded ? "voided" : "completed", voided_at: refunded ? new Date(row.refunded_at as string).toISOString() : null, void_reason: refunded ? "Reembolsado" : "",
    };
  });
}

/** Ventas del local y online de un tramo en hora de Chile (fechas inclusive). Máximo 5.000 por canal. */
export async function listSalesInRange(filter: PosFilter): Promise<PosSale[]> {
  const store = filter.channel !== "online" && filter.payment !== "mercadopago";
  const online = filter.channel !== "tienda" && !filter.seller && (!filter.payment || filter.payment === "mercadopago");
  const [a, b] = await Promise.all([store ? listStoreSales(filter) : [], online ? listOnlineSales(filter) : []]);
  return [...a, ...b].sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at));
}

export async function listSellers() {
  const { rows } = await queryDatabase("admin", "SELECT DISTINCT seller_name FROM public.pdh_pos_sales WHERE seller_name <> '' ORDER BY 1 LIMIT 50");
  return rows.map(row => String(row.seller_name));
}
