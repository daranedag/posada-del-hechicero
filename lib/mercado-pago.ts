import "server-only";
import { checkoutUrl, classifyRemote, mpResponse, type RemoteOrder } from "@/lib/shop-payment";
export { verifySignature } from "@/lib/shop-payment";
import { queryDatabase, withDatabaseTransaction } from "@/lib/db/server";
import { receiptText, releaseStock, ShopError, type ShopOrder } from "@/lib/data/shop";
import { clp } from "@/lib/shop";
import { brand } from "@/lib/brand";

export function shopEnabled() {
  return process.env.PDH_SHOP_ENABLED === "true" && Boolean(process.env.MERCADO_PAGO_ACCESS_TOKEN
    && process.env.MERCADO_PAGO_WEBHOOK_SECRET && process.env.RESEND_API_KEY && process.env.PDH_ORDER_FROM_EMAIL
    && process.env.CRON_SECRET && /^https:\/\//.test(process.env.NEXT_PUBLIC_APP_URL ?? ""));
}

async function mpRequest(path: string, body?: unknown, idempotencyKey?: string) {
  if (!process.env.MERCADO_PAGO_ACCESS_TOKEN) throw new ShopError("Mercado Pago todavía no está configurado.", 503);
  const response = await fetch(`https://api.mercadopago.com${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${process.env.MERCADO_PAGO_ACCESS_TOKEN}`,
      Accept: "application/json", ...(body ? { "Content-Type": "application/json", "X-Idempotency-Key": idempotencyKey! } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000), cache: "no-store",
  });
  if (!response.ok) throw new ShopError("No pudimos conectar con Mercado Pago. Revisa tu pedido antes de volver a intentar.", 503);
  return mpResponse.parse(await response.json());
}

export async function applyRemote(remote: RemoteOrder) {
  const order = await withDatabaseTransaction("admin", async client => {
    const current = (await client.query<ShopOrder>("SELECT * FROM public.pdh_orders WHERE id=$1 FOR UPDATE", [remote.external_reference])).rows[0];
    if (!current) return undefined;
    const status = classifyRemote(current, remote);
    if (!status) return current;
    if (status === "cancelled") {
      try {
        await client.query("SAVEPOINT release_stock");
        await releaseStock(client, current);
        await client.query("RELEASE SAVEPOINT release_stock");
      } catch {
        await client.query("ROLLBACK TO SAVEPOINT release_stock");
        const result = await client.query<ShopOrder>("UPDATE public.pdh_orders SET status='review',mp_status=$2,updated_at=now() WHERE id=$1 RETURNING *", [current.id, remote.status]);
        return result.rows[0];
      }
    }
    // Refunds and chargebacks do not restock automatically: merchandise may have been delivered.
    const result = await client.query<ShopOrder>(`UPDATE public.pdh_orders SET
      status=$2, mp_order_id=$3, mp_status=$4, mp_version=GREATEST(mp_version,$5),
      mp_checkout_url=COALESCE($6,mp_checkout_url),
      paid_at=CASE WHEN $2='paid' THEN COALESCE(paid_at,now()) ELSE paid_at END,updated_at=now()
      WHERE id=$1 RETURNING *`,
      [current.id, status, remote.id, remote.status + (remote.status_detail ? ":" + remote.status_detail : ""),
        remote.version ?? 0, checkoutUrl(remote.checkout_url)]);
    return result.rows[0];
  });
  if (order?.status === "paid" && !order.receipt_sent_at) await sendReceipt(order);
  return order;
}

export async function startPayment(order: ShopOrder) {
  // Recover a create whose webhook arrived before its HTTP response (which
  // may leave us with a provider id but no checkout_url). Same idempotency key.
  if (!["creating","awaiting_payment"].includes(order.status) || order.mp_checkout_url || !order.approved_at || !order.stock_reserved
    || Date.now() - Date.parse(order.approved_at) >= 24 * 60 * 60 * 1000) return order;
  const returnUrl = new URL(`/compras/${order.id}`, process.env.NEXT_PUBLIC_APP_URL).toString();
  const remote = await mpRequest("/v1/orders", {
    type: "online", processing_mode: "manual", capture_mode: "automatic",
    external_reference: order.id, total_amount: String(order.total_clp),
    expiration_time: "P1D",
    payer: { email: order.customer_email },
    items: order.items.map(line => ({ title: line.name.slice(0, 120), quantity: line.quantity, unit_price: String(line.unitPrice), external_code: line.id })),
    config: { online: { success_url: returnUrl, failure_url: returnUrl, pending_url: returnUrl, auto_return: "all" } },
  }, order.id);
  if (remote.external_reference !== order.id || !checkoutUrl(remote.checkout_url)) throw new ShopError("No pudimos preparar el enlace de pago.", 503);
  const saved = (await applyRemote(remote)) ?? order;
  if (saved.status === "awaiting_payment") await sendDecision(saved);
  return saved;
}

export async function reconcilePayment(id: string) {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw new ShopError("Orden inválida.", 400);
  const remote = await mpRequest(`/v1/orders/${encodeURIComponent(id)}`);
  if (remote.id !== id) throw new ShopError("Orden no válida.", 502);
  return applyRemote(remote);
}

export async function verifyForFulfillment(order: ShopOrder) {
  if (!order.mp_order_id) return false;
  const remote = await mpRequest(`/v1/orders/${encodeURIComponent(order.mp_order_id)}`);
  if (remote.id !== order.mp_order_id || remote.external_reference !== order.id) return false;
  const verified = await applyRemote(remote);
  return verified?.id === order.id && verified.status === "paid" && remote.status === "processed"
    && remote.status_detail === "accredited" && remote.currency_id === "CLP" && remote.total_amount === order.total_clp
    && remote.total_paid_amount === order.total_clp && (remote.version === undefined || remote.version >= Number(verified.mp_version));
}

export async function sendReceipt(order: ShopOrder) {
  if (order.receipt_sent_at || !order.paid_at || !process.env.RESEND_API_KEY || !process.env.PDH_ORDER_FROM_EMAIL) return;
  // Same immutable contract + idempotency key on webhook/cron retry.
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `pdh-order-${order.id}` },
    body: JSON.stringify({ from: process.env.PDH_ORDER_FROM_EMAIL, to: [order.customer_email], reply_to: brand.email, subject: `Confirmación de compra · Posada del Hechicero · ${order.id.slice(0,8)}`,
      text: receiptText(order) }),
    cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new ShopError("No se pudo enviar la confirmación escrita. Se reintentará.", 503);
  await queryDatabase("admin", "UPDATE public.pdh_orders SET receipt_sent_at=COALESCE(receipt_sent_at,now()) WHERE id=$1", [order.id]);
}

export async function sendDecision(order: ShopOrder) {
  if (order.decision_sent_at) return;
  const approved = order.status === "awaiting_payment" && !!order.approved_at && order.stock_reserved;
  const declined = order.status === "declined";
  const url = checkoutUrl(order.mp_checkout_url ?? undefined);
  if ((!approved && !declined) || (approved && !url)) return;
  if (!process.env.RESEND_API_KEY || !process.env.PDH_ORDER_FROM_EMAIL) throw new ShopError("Falta configurar Resend.", 503);
  const lines = [
    `Hola, ${order.customer_name}.`,
    approved ? "La tienda ha confirmado disponibilidad, precio y cantidades de tu pedido. Reservamos las unidades y ya puedes realizar el pago." : "No pudimos aprobar tu pedido. No se ha realizado ningún cargo.",
    `Pedido: ${order.id}`,
    ...order.items.map(line => `${line.quantity} × ${line.name} — ${clp(line.unitPrice)} c/u = ${clp(line.quantity * line.unitPrice)}`),
    "Retiro en tienda: $0", `Total con impuestos: ${clp(order.total_clp)}`,
    ...(approved ? [order.pickup_details, brand.address, "Paga en Mercado Pago usando este enlace:", url!, "El enlace tiene una vigencia de 24 horas desde su creación. Si vence, contacta a la tienda antes de volver a comprar."] : [`Motivo: ${order.decision_note ?? "Disponibilidad no confirmada."}`]),
    `Consultas: ${brand.email}`,
  ];
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `pdh-decision-${order.id}` },
    body: JSON.stringify({ from: process.env.PDH_ORDER_FROM_EMAIL, to: [order.customer_email], reply_to: brand.email,
      subject: approved ? `Tu pedido está aprobado · Paga ${clp(order.total_clp)}` : "Tu pedido no pudo ser aprobado · Posada del Hechicero",
      text: lines.join("\n\n") }), cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new ShopError("No se pudo enviar el correo. Reintenta desde el panel.", 503);
  await queryDatabase("admin", "UPDATE public.pdh_orders SET decision_sent_at=COALESCE(decision_sent_at,now()) WHERE id=$1", [order.id]);
}

export async function reconcileOpenOrders() {
  const { rows } = await queryDatabase("admin", `SELECT * FROM public.pdh_orders
    WHERE status IN ('creating','awaiting_payment','pending') OR (status='paid' AND receipt_sent_at IS NULL) OR (status='declined' AND decision_sent_at IS NULL)
    ORDER BY updated_at ASC LIMIT 8`);
  const results = await Promise.allSettled((rows as ShopOrder[]).map(async order => {
    try {
      if (order.status === "paid") await sendReceipt(order);
      else if (order.status === "declined") await sendDecision(order);
      else if (order.mp_order_id) {
        const updated = await reconcilePayment(order.mp_order_id);
        if (updated?.status === "awaiting_payment") {
          if (!updated.mp_checkout_url && shopEnabled()) await startPayment(updated);
          else await sendDecision(updated);
        }
      }
      else if (shopEnabled() && order.approved_at && Date.now() - Date.parse(order.approved_at) < 24 * 60 * 60 * 1000) await startPayment(order);
      else await queryDatabase("admin", "UPDATE public.pdh_orders SET status='review', updated_at=now() WHERE id=$1 AND status='creating' AND mp_order_id IS NULL", [order.id]);
    } catch {
      await queryDatabase("admin", "UPDATE public.pdh_orders SET updated_at=now() WHERE id=$1", [order.id]);
      throw new Error("No se pudo conciliar un pedido.");
    }
  }));
  return { checked: rows.length, errors: results.filter(r => r.status === "rejected").length };
}

