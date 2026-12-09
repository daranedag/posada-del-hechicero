import "server-only";
import { queryDatabase } from "@/lib/db/server";
import { reservationMinutes, type CheckoutInput, type OrderStatus } from "@/lib/shop";

export class ShopError extends Error {
  constructor(message: string, public code: "stock" | "product" | "order" | "status") { super(message); }
}

function dbErrorCode(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const detail = error && typeof error === "object" && "detail" in error ? String(error.detail ?? "") : "";
  return { message, detail };
}

export interface CreatedOrder {
  id: string;
  number: number;
  totalClp: number;
  expiresAt: string;
  items: { productId: string; name: string; quantity: number; unitPrice: number }[];
}

/** Crea el pedido y reserva su stock en una sola transacción, con precios de la base de datos. */
export async function createOrder(input: CheckoutInput, userId: string | null): Promise<CreatedOrder> {
  const items = input.items.map(item => ({ product_id: item.productId, quantity: item.quantity }));
  const { acceptTerms: _accept, ...customer } = input.customer;
  void _accept;
  let id: string;
  try {
    const { rows } = await queryDatabase("admin", "SELECT public.pdh_shop_create_order($1::jsonb, $2::jsonb, $3, $4) AS id",
      [JSON.stringify(items), JSON.stringify(customer), reservationMinutes, userId]);
    id = String(rows[0].id);
  } catch (error) {
    const { message, detail } = dbErrorCode(error);
    if (message === "SHOP_STOCK") throw new ShopError(detail ? `No queda stock suficiente de «${detail}».` : "Uno de los productos ya no tiene stock suficiente.", "stock");
    if (message === "SHOP_LIMIT") throw new ShopError("Ya tienes pedidos esperando pago. Págalos o espera 30 minutos antes de crear otro.", "stock");
    if (message === "SHOP_PRODUCT") throw new ShopError(detail ? `«${detail}» no está disponible para compra online.` : "Uno de los productos no está disponible para compra online.", "product");
    throw error;
  }
  const order = await queryDatabase("admin", "SELECT number, total_clp, expires_at FROM public.pdh_orders WHERE id = $1", [id]);
  const lines = await queryDatabase("admin",
    "SELECT product_id, name, quantity, unit_price_clp FROM public.pdh_order_items WHERE order_id = $1 ORDER BY name", [id]);
  return {
    id,
    number: Number(order.rows[0].number),
    totalClp: Number(order.rows[0].total_clp),
    expiresAt: String(order.rows[0].expires_at),
    items: lines.rows.map(row => ({ productId: String(row.product_id), name: String(row.name), quantity: Number(row.quantity), unitPrice: Number(row.unit_price_clp) })),
  };
}

export async function savePreference(orderId: string, preferenceId: string) {
  await queryDatabase("admin", "UPDATE public.pdh_orders SET mp_preference_id = $2 WHERE id = $1", [orderId, preferenceId]);
}

/** Aplica el estado de un pago ya leído desde la API de Mercado Pago. */
export async function applyPayment(orderId: string, paymentId: string, mpStatus: string, amount: number) {
  const { rows } = await queryDatabase("admin", "SELECT public.pdh_shop_apply_payment($1, $2, $3, $4) AS status",
    [orderId, paymentId, mpStatus, amount]);
  return String(rows[0].status) as OrderStatus;
}

export async function expireOrders() {
  const { rows } = await queryDatabase("admin", "SELECT public.pdh_shop_expire_orders() AS n");
  return Number(rows[0].n);
}

export async function setOrderStatus(orderId: string, status: string, note: string | null) {
  try {
    await queryDatabase("admin", "SELECT public.pdh_shop_admin_set_status($1, $2, $3)", [orderId, status, note]);
  } catch (error) {
    const { message } = dbErrorCode(error);
    if (message === "SHOP_STATUS") throw new ShopError("Ese cambio de estado no corresponde para este pedido.", "status");
    if (message === "SHOP_ORDER") throw new ShopError("No encontramos el pedido.", "order");
    throw error;
  }
}

export interface OrderSummary {
  id: string;
  number: number;
  status: OrderStatus;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerRut: string;
  delivery: "retiro" | "envio";
  address: string;
  commune: string;
  region: string;
  notes: string;
  adminNote: string;
  totalClp: number;
  expiresAt: string;
  createdAt: string;
  paidAt: string | null;
  preferenceId: string | null;
  paymentId: string | null;
  mpStatus: string | null;
  items: { name: string; quantity: number; unitPrice: number; productId: string | null }[];
}

const orderColumns = `o.id, o.number, o.status, o.customer_name, o.customer_email, o.customer_phone, o.customer_rut, o.delivery,
  o.address, o.commune, o.region, o.notes, o.admin_note, o.total_clp, o.expires_at, o.created_at, o.paid_at,
  o.mp_preference_id, o.mp_payment_id, o.mp_status,
  COALESCE((SELECT jsonb_agg(jsonb_build_object('name', i.name, 'quantity', i.quantity, 'unitPrice', i.unit_price_clp, 'productId', i.product_id) ORDER BY i.name)
    FROM public.pdh_order_items i WHERE i.order_id = o.id), '[]'::jsonb) AS items`;

function toSummary(row: Record<string, unknown>): OrderSummary {
  return {
    id: String(row.id), number: Number(row.number), status: row.status as OrderStatus,
    customerName: String(row.customer_name), customerEmail: String(row.customer_email), customerPhone: String(row.customer_phone),
    customerRut: String(row.customer_rut), delivery: row.delivery as "retiro" | "envio", address: String(row.address),
    commune: String(row.commune), region: String(row.region), notes: String(row.notes), adminNote: String(row.admin_note),
    totalClp: Number(row.total_clp), expiresAt: String(row.expires_at), createdAt: String(row.created_at),
    paidAt: row.paid_at ? String(row.paid_at) : null, preferenceId: row.mp_preference_id ? String(row.mp_preference_id) : null,
    paymentId: row.mp_payment_id ? String(row.mp_payment_id) : null, mpStatus: row.mp_status ? String(row.mp_status) : null,
    items: row.items as OrderSummary["items"],
  };
}

export async function getOrder(orderId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return null;
  const { rows } = await queryDatabase("admin", `SELECT ${orderColumns} FROM public.pdh_orders o WHERE o.id = $1`, [orderId]);
  return rows[0] ? toSummary(rows[0]) : null;
}

export async function listOrders(filter: "activos" | "todos" | OrderStatus) {
  const where = filter === "todos" ? "" : filter === "activos"
    ? "WHERE o.status IN ('paid', 'paid_no_stock', 'preparing', 'ready', 'shipped', 'pending')"
    : "WHERE o.status = $1";
  const { rows } = await queryDatabase("admin",
    `SELECT ${orderColumns} FROM public.pdh_orders o ${where} ORDER BY o.created_at DESC LIMIT 200`,
    filter === "todos" || filter === "activos" ? [] : [filter]);
  return rows.map(toSummary);
}
