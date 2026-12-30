import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { cookies } from "next/headers";
import { queryDatabase, withDatabaseTransaction } from "@/lib/db/server";
import { getCustomerIdentity } from "@/lib/auth/customer";
import { brand } from "@/lib/brand";
import { termsDocument, legalUpdatedAt } from "@/lib/legal";
import { recoverySecret, verifyOrderAccess } from "@/lib/order-access";
import { canBuy, cartKey, clp, contractVersion, pickupDetails, quoteMatches, sameOrderRequest, type CartItem, type Checkout, type Quote, type CartLine, type QuoteProduct } from "@/lib/shop";
import { isShipping, shippingLines, shippingTotalLabel, type OrderDelivery } from "@/lib/shipping";
import { productHref } from "@/lib/store-showcase";
import { lockProductionShopEnabled } from "@/lib/data/shop-settings";
import { recordStockChange } from "@/lib/data/stock-cache";

export class ShopError extends Error {
  constructor(message: string, readonly status = 409, readonly existingOrderId?: string) { super(message); }
}
const guestCookie = "pdh_shop_session";
const recoveredCookie = "pdh_order_access";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export async function shopVisitor(create = false) {
  const jar = await cookies();
  let token = jar.get(guestCookie)?.value;
  if (token && !/^[0-9a-f]{64}$/.test(token)) token = undefined;
  if (!token && create) {
    token = randomBytes(32).toString("hex");
    jar.set(guestCookie, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 90 });
  }
  const recovered = verifyOrderAccess(jar.get(recoveredCookie)?.value ?? "", recoverySecret());
  return { guestHash: token ? hash(token) : null, identity: await getCustomerIdentity(), recoveredId: recovered?.id ?? null };
}
export async function recoverGuestOrder(id: string, token: string) {
  const access = verifyOrderAccess(token, recoverySecret());
  if (!access || access.id !== id) return false;
  const { rows } = await queryDatabase("admin", "SELECT id FROM public.pdh_orders WHERE id=$1 AND user_id IS NULL", [id]);
  if (!rows[0]) return false;
  const jar = await cookies();
  jar.set(recoveredCookie, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/compras", expires: new Date(access.expires * 1000) });
  return true;
}
type Visitor = Awaited<ReturnType<typeof shopVisitor>>;
export type ShopOrder = {
  id: string; user_id: string | null; guest_hash: string; customer_name: string; customer_email: string;
  customer_phone: string; items: CartLine[]; total_clp: number; pickup_details: string;
  terms_version: string; terms_snapshot: string; privacy_version: string; accepted_at: string;
  status: string; stock_reserved: boolean; mp_order_id: string | null; mp_checkout_url: string | null;
  payment_create_started_at: string | null;
  cancellation_requested_at: string | null;
  no_payment_cancelled_at: string | null; no_payment_cancelled_by: string | null; no_payment_evidence: string | null; cancellation_sent_at: string | null;
  approved_at: string | null; approved_by: string | null; decision_note: string | null; decision_sent_at: string | null;
  request_sent_at: string | null; approval_pending_sent_at: string | null;
  mp_status: string | null; mp_version: string; paid_at: string | null; fulfilled_at: string | null;
  receipt_sent_at: string | null; created_at: string; updated_at: string;
  customer_cancel_requested_at: string | null; customer_cancel_reason: string | null;
  customer_cancel_denied_at: string | null; customer_cancel_denial_reason: string | null; customer_cancel_denied_by: string | null;
  customer_cancel_sent_at: string | null; customer_cancel_admin_sent_at: string | null; customer_cancel_denial_sent_at: string | null;
  cancelled_at: string | null; cancellation_admin_id: string | null;
  refund_started_at: string | null; refund_started_by: string | null; refund_reason: string | null; refund_started_sent_at: string | null; refund_confirmed_at: string | null; refund_sent_at: string | null;
} & OrderDelivery;
const tableFor = (type: CartItem["type"]) => type === "product" ? "pdh_products" : "pdh_pokemon_singles";
function owns(order: ShopOrder, visitor: Visitor) {
  return order.user_id ? order.user_id === visitor.identity?.id : order.guest_hash === visitor.guestHash;
}

async function quoteWith(client: PoolClient, items: CartItem[], lock = false): Promise<Quote> {
  const lines: CartLine[] = [], issues: string[] = [];
  const products: QuoteProduct[] = [];
  // Consistent lock order prevents races and deadlocks between multi-product purchases.
  for (const item of [...items].sort((a,b) => cartKey(a).localeCompare(cartKey(b)))) {
    const product = item.type === "product";
    const { rows } = await client.query(
      `SELECT name, price_clp, stock, ${product ? "availability, COALESCE(NULLIF(image_url, ''), gallery_images->0->>'image_url') AS image_url" : "image_url, 'disponible' AS availability, set_name, collector_number, condition, language, variant"}
       FROM public.${tableFor(item.type)} WHERE id=$1 AND status='published'${lock ? " FOR UPDATE" : ""}`, [item.id]);
    const row = rows[0];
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
  lines.sort((a,b) => items.findIndex(i => cartKey(i) === cartKey(a)) - items.findIndex(i => cartKey(i) === cartKey(b)));
  const total = lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
  if (total > 2147483647) issues.push("El total supera el límite de compra online.");
  return { lines, total, issues, products };
}
export const quoteCart = (items: CartItem[]) => withDatabaseTransaction("public", client => quoteWith(client, items));

function contractText() {
  return [termsDocument.title, termsDocument.intro, ...termsDocument.sections.flatMap(section => [
    section.title, ...section.body.flatMap(block => typeof block === "string" ? [block] : block.list),
  ])].join("\n\n").replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)");
}
export async function requestOrder(input: Checkout, visitor: Visitor): Promise<ShopOrder> {
  if (!visitor.guestHash || (input.registered && !visitor.identity)) throw new ShopError("No pudimos verificar tu sesión. Vuelve al carro.", 401);
  return withDatabaseTransaction("admin", async client => {
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [input.id]);
    const existing = (await client.query<ShopOrder>("SELECT * FROM public.pdh_orders WHERE id=$1", [input.id])).rows[0];
    if (existing) {
      if (!owns(existing, visitor)) throw new ShopError("Pedido no encontrado.", 404);
      if (!sameOrderRequest(existing, input, input.registered ? visitor.identity!.id : null, input.registered ? visitor.identity!.email : input.email)) {
        throw new ShopError("Ya existe un pedido de este intento con otros datos. Revísalo antes de crear otro.", 409, existing.id);
      }
      return existing;
    }
    if (!await lockProductionShopEnabled(client)) throw new ShopError("Las compras online están pausadas.", 503);
    // Bound abandoned reservations from a single browser/account.
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 1))", [visitor.identity?.id ?? visitor.guestHash]);
    const open = await client.query("SELECT count(*)::int AS count FROM public.pdh_orders WHERE (guest_hash=$1 OR user_id=$2) AND status IN ('awaiting_approval','creating','awaiting_payment','pending')", [visitor.guestHash, visitor.identity?.id ?? null]);
    if (open.rows[0].count >= 3) throw new ShopError("Tienes pedidos pendientes. Revisa tus compras antes de crear otro.");
    const quote = await quoteWith(client, input.items);
    if (!quoteMatches(quote, input)) throw new ShopError("Cambió el precio o el stock. Revisa nuevamente tu carro antes de confirmar.");
    const { shipping } = input;
    // El retiro no usa las columnas del envío: sigue funcionando aunque falte aplicar esa migración.
    const { rows } = await client.query<ShopOrder>(`INSERT INTO public.pdh_orders
      (id,user_id,guest_hash,customer_name,customer_email,customer_phone,items,total_clp,pickup_details,terms_version,terms_snapshot,privacy_version${shipping ? ",delivery_method,shipping" : ""})
      VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12${shipping ? ",'shipping',$13::jsonb" : ""}) RETURNING *`,
      [input.id, input.registered ? visitor.identity!.id : null, visitor.guestHash,
        input.name, input.registered ? visitor.identity!.email : input.email.toLowerCase(), input.phone,
        JSON.stringify(quote.lines), quote.total, shipping ? shippingLines(shipping).join("\n") : pickupDetails, contractVersion, contractText(), legalUpdatedAt,
        ...(shipping ? [JSON.stringify(shipping)] : [])]);
    return rows[0];
  });
}
// Only an authenticated administrator may call these operations after externally
// verifying physical inventory. The server additionally locks and checks all rows.
export async function approveOrder(id: string, adminId: string): Promise<ShopOrder> {
  const approved = await withDatabaseTransaction("admin", async client => {
    if (!await lockProductionShopEnabled(client)) throw new ShopError("Las compras online están pausadas.", 503);
    const order = (await client.query<ShopOrder>("SELECT * FROM public.pdh_orders WHERE id=$1 FOR UPDATE", [id])).rows[0];
    if (!order || order.status !== "awaiting_approval") throw new ShopError("El pedido ya no está pendiente de aprobación.");
    const quote = await quoteWith(client, order.items, true);
    if (quote.issues.length || quote.total !== order.total_clp || quote.lines.length !== order.items.length ||
        quote.lines.some((line,i) => cartKey(line) !== cartKey(order.items[i]) || line.quantity !== order.items[i].quantity || line.unitPrice !== order.items[i].unitPrice || line.name !== order.items[i].name))
      throw new ShopError("Cambió el stock, precio o detalle de un producto. No se puede aprobar. Recházalo para que el cliente vuelva a confirmar un carro actualizado.");
    // The database trigger moves free units into reserved_stock in the same
    // transaction as the status change. The catalogue rows are already locked.
    const result = await client.query<ShopOrder>("UPDATE public.pdh_orders SET status='creating',stock_reserved=true,approved_at=now(),approved_by=$2,updated_at=now() WHERE id=$1 RETURNING *", [id,adminId]);
    return result.rows[0];
  });
  recordStockChange(approved.items);
  return approved;
}
export async function declineOrder(id: string, adminId: string, reason: string): Promise<ShopOrder> {
  const { rows } = await queryDatabase("admin", "UPDATE public.pdh_orders SET status='declined',approved_by=$2,decision_note=$3,updated_at=now() WHERE id=$1 AND status='awaiting_approval' RETURNING *", [id,adminId,reason]);
  if (!rows[0]) throw new ShopError("El pedido ya no está pendiente de aprobación.");
  return rows[0] as ShopOrder;
}
export async function findOrder(id: string, visitor: Visitor) {
  const { rows } = await queryDatabase("admin", "SELECT * FROM public.pdh_orders WHERE id=$1 AND (user_id=$2 OR (user_id IS NULL AND (guest_hash=$3 OR id=$4)))", [id, visitor.identity?.id ?? null, visitor.guestHash, visitor.recoveredId]);
  return rows[0] as ShopOrder | undefined;
}

/** Ownership and eligibility are checked within the mutation, including concurrent approval/delivery. */
export async function requestCustomerCancellation(id: string, visitor: Visitor, reason: string) {
  if (!reason.trim() || reason.length > 400) throw new ShopError("Indica el motivo de la solicitud.");
  const { rows } = await queryDatabase("admin", `UPDATE public.pdh_orders SET customer_cancel_requested_at=now(), customer_cancel_reason=$4,
    status=CASE WHEN status='awaiting_approval' THEN 'cancelled' ELSE status END,
    decision_note=CASE WHEN status='awaiting_approval' THEN $4 ELSE decision_note END, updated_at=now()
    WHERE id=$1 AND (user_id=$2 OR (user_id IS NULL AND (guest_hash=$3 OR id=$5))) AND customer_cancel_requested_at IS NULL
      AND cancellation_requested_at IS NULL AND fulfilled_at IS NULL AND status IN ('awaiting_approval','creating','awaiting_payment','pending','review','paid')
    RETURNING *`, [id,visitor.identity?.id ?? null,visitor.guestHash,reason.trim(),visitor.recoveredId]);
  if (!rows[0]) throw new ShopError("No se pudo registrar la solicitud. Revisa el estado del pedido.");
  return rows[0] as ShopOrder;
}

export async function denyCustomerCancellation(id: string, adminId: string, reason: string) {
  if (!reason.trim() || reason.length > 400) throw new ShopError("Indica el motivo del rechazo.");
  const { rows } = await queryDatabase("admin", `UPDATE public.pdh_orders SET customer_cancel_denied_at=now(),customer_cancel_denial_reason=$3,customer_cancel_denied_by=$2,updated_at=now()
    WHERE id=$1 AND customer_cancel_requested_at IS NOT NULL AND customer_cancel_denied_at IS NULL AND cancellation_requested_at IS NULL
      AND refund_started_at IS NULL AND fulfilled_at IS NULL AND status IN ('creating','awaiting_payment','pending','review','paid') RETURNING *`,[id,adminId,reason.trim()]);
  if (!rows[0]) throw new ShopError("Ya no se puede rechazar esta solicitud.");
  return rows[0] as ShopOrder;
}
export async function listOrders(visitor: Visitor) {
  const { rows } = await queryDatabase("admin", "SELECT id, status, mp_status, delivery_method, total_clp, created_at, fulfilled_at, customer_cancel_requested_at, customer_cancel_denied_at, cancellation_requested_at, refund_started_at, payment_create_started_at, approved_at, paid_at, stock_reserved, mp_checkout_url, decision_sent_at, mp_order_id FROM public.pdh_orders WHERE user_id=$1 OR (user_id IS NULL AND (guest_hash=$2 OR id=$3)) ORDER BY created_at DESC LIMIT 100", [visitor.identity?.id ?? null, visitor.guestHash, visitor.recoveredId]);
  return rows as Pick<ShopOrder, "id" | "status" | "mp_status" | "total_clp" | "created_at" | "fulfilled_at" | "customer_cancel_requested_at" | "customer_cancel_denied_at" | "cancellation_requested_at" | "refund_started_at" | "payment_create_started_at" | "approved_at" | "paid_at" | "stock_reserved" | "mp_checkout_url" | "decision_sent_at" | "mp_order_id" | "delivery_method">[];
}

export function receiptText(order: ShopOrder) {
  return [
    brand.name + " · " + brand.legalName + " · RUT " + brand.rut, brand.address, brand.email + " · " + brand.phone,
    "Confirmación de pedido " + order.id, "Cliente: " + order.customer_name, "Correo: " + order.customer_email, "Teléfono: " + order.customer_phone,
    "Fecha de aceptación: " + order.accepted_at, "Pago confirmado: " + (order.paid_at ?? "pendiente"),
    ...order.items.map(item => `${item.quantity} × ${item.name} — ${clp(item.unitPrice)} c/u = ${clp(item.quantity * item.unitPrice)}`),
    isShipping(order) ? `Envío: ${shippingTotalLabel.toLowerCase()} (no incluido)` : "Retiro: $0", "Total (impuestos incluidos): " + clp(order.total_clp), order.pickup_details,
    ...(isShipping(order) ? [] : [brand.address + " · " + brand.hours]), "Medio de pago: Mercado Pago",
    "Condiciones aceptadas: " + order.terms_version, order.terms_snapshot,
  ].join("\n\n");
}

/** Persist the attempt BEFORE contacting Mercado Pago. Cancellation and creation
 * serialize on the same row; absence of an ID alone is never proof of no charge. */
export async function beginPaymentCreation(id: string) {
  const { rows } = await queryDatabase("admin", `UPDATE public.pdh_orders
    SET payment_create_started_at=COALESCE(payment_create_started_at,now()), updated_at=now()
    WHERE id=$1 AND status IN ('creating','awaiting_payment') AND stock_reserved
    AND fulfilled_at IS NULL AND mp_checkout_url IS NULL AND cancellation_requested_at IS NULL AND (customer_cancel_requested_at IS NULL OR customer_cancel_denied_at IS NOT NULL) AND approved_at > now() - interval '24 hours'
    RETURNING *`, [id]);
  return rows[0] as ShopOrder | undefined;
}

/** The database trigger restores stock only on a real cancellation transition. */
export async function cancelUnstartedOrder(id: string, note: string) {
  const { rows } = await queryDatabase("admin", `UPDATE public.pdh_orders
    SET status='cancelled', stock_reserved=false, decision_note=$2, cancellation_requested_at=COALESCE(cancellation_requested_at,now()), updated_at=now()
    WHERE id=$1 AND status IN ('creating','review') AND stock_reserved AND fulfilled_at IS NULL
      AND paid_at IS NULL AND mp_order_id IS NULL AND payment_create_started_at IS NULL
    RETURNING *`, [id,note]);
  const order = rows[0] as ShopOrder | undefined;
  if (order) recordStockChange(order.items);
  return order;
}

export async function fulfillOrder(id: string) {
  const { rows } = await queryDatabase("admin", `UPDATE public.pdh_orders SET fulfilled_at=now(),updated_at=now()
    WHERE id=$1 AND status='paid' AND paid_at IS NOT NULL AND stock_reserved AND fulfilled_at IS NULL AND cancellation_requested_at IS NULL AND (customer_cancel_requested_at IS NULL OR customer_cancel_denied_at IS NOT NULL) RETURNING *`, [id]);
  return rows[0] as ShopOrder | undefined;
}

export async function releaseRefundedStock(id: string) {
  const { rows } = await queryDatabase("admin", `UPDATE public.pdh_orders SET stock_reserved=false,updated_at=now()
    WHERE id=$1 AND status='refunded' AND mp_status='refunded:refunded' AND stock_reserved AND fulfilled_at IS NULL RETURNING *`, [id]);
  const order = rows[0] as ShopOrder | undefined;
  if (order) recordStockChange(order.items);
  return order;
}
