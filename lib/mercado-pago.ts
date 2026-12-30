import "server-only";
import { checkoutUrl, classifyRemote, linkExpired, mpResponse, orderSearchPath, paymentItems, selectOrderSearchResult, type RemoteOrder } from "@/lib/shop-payment";
export { verifySignature } from "@/lib/shop-payment";
import { queryDatabase, withDatabaseTransaction } from "@/lib/db/server";
import { beginPaymentCreation, cancelUnstartedOrder, receiptText, releaseRefundedStock, ShopError, type ShopOrder } from "@/lib/data/shop";
import { brand } from "@/lib/brand";
import { lifecycleEmail, orderEmail, type LifecycleNotice } from "@/lib/order-email";
import { orderTrackingUrl, recoverySecret } from "@/lib/order-access";
import { shopCredentialsReady } from "@/lib/data/shop-settings";
import { recordStockChange } from "@/lib/data/stock-cache";
export { shopEnabled } from "@/lib/data/shop-settings";
const trackingFor = (order: ShopOrder) => orderTrackingUrl(order, process.env.NEXT_PUBLIC_APP_URL ?? "", recoverySecret());

class ProviderError extends ShopError {
  constructor(message: string, readonly providerStatus: number, readonly codes: string[]) { super(message, 503); }
}
const orderMissing = (error: unknown) => error instanceof ProviderError && error.providerStatus === 404 && error.codes.includes("order_not_found");

async function mpJson(path: string, body?: unknown, idempotencyKey?: string) {
  if (!process.env.MERCADO_PAGO_ACCESS_TOKEN) throw new ShopError("Mercado Pago todavía no está configurado.", 503);
  const response = await fetch(`https://api.mercadopago.com${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${process.env.MERCADO_PAGO_ACCESS_TOKEN}`,
      Accept: "application/json", ...(body ? { "Content-Type": "application/json", "X-Idempotency-Key": idempotencyKey! } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000), cache: "no-store",
  }).catch(error => {
    console.error("[Mercado Pago] fallo de transporte", { path, type: error instanceof Error ? error.name : "unknown" });
    throw new ShopError("No se recibió respuesta de Mercado Pago. Verifica la orden antes de reintentar.", 503);
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const codes = providerCodes(body);
    console.error("[Mercado Pago] solicitud rechazada", { path, status: response.status, codes });
    const hint = response.status === 401 || response.status === 403 ? " Revisa las credenciales y permisos de Checkout Pro." : response.status === 400 ? " Revisa los parámetros de la orden." : " Revisa el pedido antes de reintentar.";
    throw new ProviderError(`Mercado Pago respondió HTTP ${response.status}${codes.length ? ` (${codes.join(", ")})` : ""}.${hint}`, response.status, codes);
  }
  return response.json().catch(() => null) as Promise<unknown>;
}

async function mpRequest(path: string, body?: unknown, idempotencyKey?: string) {
  const parsed = mpResponse.safeParse(await mpJson(path, body, idempotencyKey));
  if (!parsed.success) {
    console.error("[Mercado Pago] respuesta inesperada", { path, fields: parsed.error.issues.map(issue => issue.path.join(".")) });
    throw new ShopError("Mercado Pago devolvió una respuesta inesperada. Verifica la orden antes de reintentar.", 503);
  }
  return parsed.data;
}

// Log only machine-readable provider codes, never payloads, customer data or credentials.
function providerCodes(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  const body = value as { error?: unknown; code?: unknown; name?: unknown; errors?: unknown[]; cause?: unknown[] };
  const entries = [body.error, body.code, body.name, ...[body.errors, body.cause].flatMap(list => Array.isArray(list) ? list.slice(0, 8).map(entry => entry && typeof entry === "object" && "code" in entry ? entry.code : undefined) : [])];
  return [...new Set(entries.filter((code): code is string => typeof code === "string" && /^[a-zA-Z][a-zA-Z0-9_.-]{0,60}$/.test(code) && !/^(APP_USR|TEST)-/i.test(code)))];
}

export async function applyRemote(remote: RemoteOrder) {
  let stockReleased = false;
  const order = await withDatabaseTransaction("admin", async client => {
    const current = (await client.query<ShopOrder>("SELECT * FROM public.pdh_orders WHERE id=$1 FOR UPDATE", [remote.external_reference])).rows[0];
    if (!current) return undefined;
    const status = classifyRemote(current, remote);
    if (!status) return current;
    // Refunds and chargebacks do not restock automatically: merchandise may have been delivered.
    if (status === "cancelled") await client.query("SAVEPOINT release_stock");
    try {
      const result = await client.query<ShopOrder>(`UPDATE public.pdh_orders SET
        status=$2, mp_order_id=$3, mp_status=$4, mp_version=GREATEST(mp_version,$5),
        mp_checkout_url=COALESCE($6,mp_checkout_url),
        stock_reserved=CASE WHEN $2='cancelled' THEN false ELSE stock_reserved END,
        decision_note=CASE WHEN $2='cancelled' AND $7 THEN COALESCE(decision_note,'El enlace de pago venció sin un pago acreditado.') ELSE decision_note END,
        paid_at=CASE WHEN $2='paid' THEN COALESCE(paid_at,now()) ELSE paid_at END,updated_at=now()
        WHERE id=$1 RETURNING *`,
        [current.id, status, remote.id, remote.status + (remote.status_detail ? ":" + remote.status_detail : ""),
          remote.version ?? 0, checkoutUrl(remote.checkout_url), remote.status === "failed"]);
      if (status === "cancelled") await client.query("RELEASE SAVEPOINT release_stock");
      stockReleased = current.stock_reserved && !current.fulfilled_at && !result.rows[0].stock_reserved;
      return result.rows[0];
    } catch (error) {
      if (status !== "cancelled") throw error;
      await client.query("ROLLBACK TO SAVEPOINT release_stock");
      if (remote.status !== "canceled") {
        // Expired failure rejected by the database checks: keep the order and its reservation as they were.
        console.error("[Mercado Pago] no se liberó un pedido vencido", { orderId: current.id });
        return current;
      }
      // Keep the inventory physically held if the database cannot safely restore it.
      const result = await client.query<ShopOrder>(`UPDATE public.pdh_orders SET status='review',mp_order_id=$2,mp_status=$3,mp_version=GREATEST(mp_version,$4),
        decision_note='Mercado Pago confirmó la cancelación; no se pudo liberar el inventario. Revisa las unidades reservadas y vuelve a conciliar.',updated_at=now()
        WHERE id=$1 RETURNING *`, [current.id,remote.id,remote.status + (remote.status_detail ? ":" + remote.status_detail : ""),remote.version ?? 0]);
      return result.rows[0];
    }
  });
  if (order && stockReleased) recordStockChange(order.items);
  if (order?.status === "paid" && !order.receipt_sent_at) await sendReceipt(order);
  if (order) await sendLifecycleNotices(order.id);
  return order;
}

export async function startPayment(order: ShopOrder) {
  // Recover a create whose webhook arrived before its HTTP response (which
  // may leave us with a provider id but no checkout_url). Same idempotency key.
  if (!["creating","awaiting_payment"].includes(order.status) || order.mp_checkout_url || !order.approved_at || !order.stock_reserved
    || Date.now() - Date.parse(order.approved_at) >= 24 * 60 * 60 * 1000) return order;
  const returnUrl = new URL(`/compras/${order.id}`, process.env.NEXT_PUBLIC_APP_URL).toString();
  if (!process.env.MERCADO_PAGO_ACCESS_TOKEN) throw new ShopError("Mercado Pago todavía no está configurado.", 503);
  const creating = await beginPaymentCreation(order.id);
  if (!creating) return order; // cancelled, paid or already linked while waiting for the row lock
  order = creating;
  let remote: RemoteOrder;
  try {
    remote = await mpRequest("/v1/orders", {
      type: "online", processing_mode: "manual", capture_mode: "automatic_async",
      external_reference: order.id, total_amount: String(order.total_clp),
      expiration_time: "P1D",
      payer: { email: order.customer_email },
      items: paymentItems(order.items),
      config: { online: { success_url: returnUrl, failure_url: returnUrl, pending_url: returnUrl, auto_return: "all" } },
    }, order.id);
  } catch (error) {
    // The shop already approved and reserved the order, even if the payment API failed.
    await sendApprovalPending(order).catch(() => undefined);
    throw error;
  }
  if (remote.external_reference !== order.id || (order.mp_order_id && remote.id !== order.mp_order_id)) throw new ShopError("No pudimos verificar el identificador del pago.", 503);
  // Persist even a response without a usable link; an existing provider ID is
  // essential for safe cancellation/recovery and must never be discarded.
  const saved = (await applyRemote(remote)) ?? order;
  if (saved.status === "awaiting_payment" && !saved.mp_checkout_url) {
    await sendApprovalPending(saved).catch(() => undefined);
    throw new ShopError("Mercado Pago creó una orden sin enlace válido. Verifica el pedido o cancélalo desde el panel.", 503);
  }
  if (saved.status === "awaiting_payment") await sendDecision(saved);
  return saved;
}

export async function reconcilePayment(id: string) {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw new ShopError("Orden inválida.", 400);
  const remote = await mpRequest(`/v1/orders/${encodeURIComponent(id)}`);
  if (remote.id !== id) throw new ShopError("Orden no válida.", 502);
  return applyRemote(remote);
}

const remoteIdPattern = /^[A-Za-z0-9_-]{1,100}$/;
async function readOrder(id: string) {
  if (!remoteIdPattern.test(id)) throw new ShopError("Identificador de Mercado Pago inválido.", 400);
  const remote = await mpRequest(`/v1/orders/${encodeURIComponent(id)}`);
  if (remote.id !== id) throw new ShopError("Mercado Pago devolvió una orden distinta.", 502);
  return remote;
}

/** Recover an uncertain creation without ever creating a new payment. */
function assertRecoverable(order: ShopOrder) {
  if (!order.stock_reserved || order.fulfilled_at || !order.payment_create_started_at || order.paid_at || order.mp_order_id || !["creating","review","awaiting_payment","pending"].includes(order.status))
    throw new ShopError("Este pedido no tiene una creación pendiente de recuperar.");
}

export async function recoverPayment(order: ShopOrder, remoteId: string, requireCurrency = false) {
  assertRecoverable(order);
  const remote = await readOrder(remoteId);
  if (remote.external_reference !== order.id || remote.total_amount !== order.total_clp || (remote.currency_id && remote.currency_id !== "CLP") || (requireCurrency && remote.currency_id !== "CLP"))
    throw new ShopError("La orden de Mercado Pago no corresponde al pedido y monto confirmados.");
  const saved = await applyRemote(remote);
  if (saved?.mp_order_id !== remoteId) throw new ShopError("El pedido cambió durante la recuperación. Actualiza el panel.");
  if (saved.status === "awaiting_payment") await sendDecision(saved);
  return saved;
}

/** Search by the original reference, then read the unique candidate by ID.
 * A missing search result is NOT evidence that no payment exists. */
export async function searchExistingPayment(order: ShopOrder) {
  assertRecoverable(order);
  const path = orderSearchPath(order.id, order.payment_create_started_at!);
  if (!path) throw new ShopError("No se pudo determinar la fecha del intento de pago. Usa el ID manual o contacta a Mercado Pago.");
  const result = selectOrderSearchResult(await mpJson(path), order.id);
  if (result.kind === "invalid") {
    // Only report schema paths and a fixed explanation, never the response body.
    console.warn("[Mercado Pago] búsqueda de órdenes no reconocida", { orderId: order.id, reason: result.reason });
    throw new ShopError(`Mercado Pago devolvió una búsqueda inesperada (${result.reason}). El stock sigue reservado. Reintenta o verifica el ID manualmente.`, 503);
  }
  console.info("[Mercado Pago] búsqueda de órdenes", { orderId: order.id, result: result.kind });
  if (result.kind === "none") throw new ShopError("No encontramos una orden en Mercado Pago para este pedido. La búsqueda no confirma que no exista un pago: el stock sigue reservado. Reintenta más tarde o contacta a Mercado Pago.");
  if (result.kind === "ambiguous") throw new ShopError("Mercado Pago devolvió varias órdenes para esta referencia. No se asociará ninguna automáticamente. El stock sigue reservado; revisa las órdenes con Mercado Pago.");
  if (result.kind === "found") return recoverPayment(order, result.id, true);
  throw new ShopError("No se pudo verificar la búsqueda. El stock sigue reservado.", 503);
}

/** Exceptional admin resolution, only with external verification and a fresh empty search.
 * The cancellation request blocks new POST attempts before this operation. */
export async function cancelWithoutPaymentOrder(order: ShopOrder, adminId: string, note: string, evidence: string) {
  assertRecoverable(order);
  if (order.status !== "review" || !order.cancellation_requested_at || order.mp_checkout_url || order.decision_sent_at || order.no_payment_cancelled_at)
    throw new ShopError("Primero solicita la cancelación segura. Esta opción solo corresponde a pedidos en revisión sin enlace de pago emitido.");
  if (Date.now() - Date.parse(order.cancellation_requested_at) < 60_000) throw new ShopError("Espera un minuto desde la solicitud de cancelación antes de volver a verificar.");
  if (!note.trim() || note.length > 400 || evidence.trim().length < 10 || evidence.length > 400) throw new ShopError("Indica el motivo y cómo verificaste con Mercado Pago que no existe orden ni cobro.");
  const path = orderSearchPath(order.id, order.payment_create_started_at!);
  if (!path) throw new ShopError("No se pudo determinar el intervalo de búsqueda. La reserva sigue protegida.");
  const result = selectOrderSearchResult(await mpJson(path), order.id);
  if (result.kind !== "none") throw new ShopError("No se pudo confirmar una búsqueda vacía. Usa Buscar orden en Mercado Pago; la reserva sigue protegida.");
  // The trigger independently checks the same transition and restores inventory atomically.
  const { rows } = await queryDatabase("admin", `UPDATE public.pdh_orders SET status='cancelled',stock_reserved=false,
    no_payment_cancelled_at=now(),no_payment_cancelled_by=$2,no_payment_evidence=$3,decision_note=$4,updated_at=now()
    WHERE id=$1 AND status='review' AND stock_reserved AND paid_at IS NULL AND fulfilled_at IS NULL
      AND payment_create_started_at IS NOT NULL AND cancellation_requested_at <= now() - interval '1 minute'
      AND mp_order_id IS NULL AND mp_checkout_url IS NULL AND decision_sent_at IS NULL AND no_payment_cancelled_at IS NULL RETURNING *`,
    [order.id,adminId,evidence.trim(),note.trim()]);
  const saved = rows[0] as ShopOrder | undefined;
  if (!saved) throw new ShopError("El pedido cambió durante la búsqueda. Actualiza el panel antes de continuar.");
  recordStockChange(saved.items);
  await sendCancellationNotice(saved);
  return saved;
}

/** Exceptional admin resolution of an expired link whose order Mercado Pago no longer
 * finds. A 404 alone is not evidence (other credentials also produce it): it also needs
 * an empty search, the full expiry period and an administrator's independent check. */
export async function cancelMissingOrder(order: ShopOrder, adminId: string, note: string, evidence: string) {
  if (order.status !== "review" || !order.cancellation_requested_at || !order.mp_order_id || !order.payment_create_started_at
    || !order.stock_reserved || order.paid_at || order.fulfilled_at || order.no_payment_cancelled_at)
    throw new ShopError("Primero solicita la cancelación segura. Esta opción solo corresponde a pedidos en revisión sin pago acreditado.");
  if (Date.now() - Date.parse(order.cancellation_requested_at) < 60_000) throw new ShopError("Espera un minuto desde la solicitud de cancelación antes de volver a verificar.");
  if (!linkExpired(order.approved_at)) throw new ShopError("Espera al menos 48 horas desde la aprobación para asegurar que el enlace de pago venció.");
  if (!note.trim() || note.length > 400 || evidence.trim().length < 10 || evidence.length > 400) throw new ShopError("Indica el motivo y cómo verificaste con Mercado Pago que no existe cobro.");
  let exists = true;
  try { await readOrder(order.mp_order_id); }
  catch (error) { if (!orderMissing(error)) throw error; exists = false; }
  if (exists) throw new ShopError("La orden todavía existe en Mercado Pago. Usa Verificar pago o Reintentar cancelación; la reserva sigue protegida.");
  const path = orderSearchPath(order.id, order.payment_create_started_at);
  if (!path) throw new ShopError("No se pudo determinar el intervalo de búsqueda. La reserva sigue protegida.");
  if (selectOrderSearchResult(await mpJson(path), order.id).kind !== "none") throw new ShopError("No se pudo confirmar una búsqueda vacía en Mercado Pago. La reserva sigue protegida.");
  // The trigger independently checks the same transition and restores inventory atomically.
  const { rows } = await queryDatabase("admin", `UPDATE public.pdh_orders SET status='cancelled',stock_reserved=false,
    no_payment_cancelled_at=now(),no_payment_cancelled_by=$2,no_payment_evidence=$3,decision_note=$4,updated_at=now()
    WHERE id=$1 AND status='review' AND stock_reserved AND paid_at IS NULL AND fulfilled_at IS NULL AND mp_order_id=$5
      AND cancellation_requested_at <= now() - interval '1 minute' AND approved_at <= now() - interval '48 hours'
      AND no_payment_cancelled_at IS NULL RETURNING *`,
    [order.id,adminId,evidence.trim(),note.trim(),order.mp_order_id]);
  const saved = rows[0] as ShopOrder | undefined;
  if (!saved) throw new ShopError("El pedido cambió durante la búsqueda. Actualiza el panel antes de continuar.");
  recordStockChange(saved.items);
  await sendCancellationNotice(saved);
  return saved;
}

/** An expired order that the provider no longer finds needs a person: never release it here. */
async function reviewMissingOrder(order: ShopOrder) {
  if (!linkExpired(order.approved_at)) return false;
  await queryDatabase("admin", `UPDATE public.pdh_orders SET status='review',updated_at=now()
    WHERE id=$1 AND status IN ('creating','awaiting_payment','pending') AND stock_reserved AND paid_at IS NULL AND fulfilled_at IS NULL`, [order.id]);
  return true;
}

/** No release on a timeout, failed request or unverified payment response. */
export async function cancelApprovedOrder(id: string, note: string, adminId?: string) {
  if (adminId) await queryDatabase("admin", `UPDATE public.pdh_orders SET cancellation_admin_id=COALESCE(cancellation_admin_id,$2) WHERE id=$1 AND stock_reserved AND paid_at IS NULL AND fulfilled_at IS NULL AND status IN ('creating','awaiting_payment','pending','review')`,[id,adminId]);
  const cancelled = await cancelUnstartedOrder(id,note);
  if (cancelled) { await sendLifecycleNotices(id); return cancelled; }
  const order = (await queryDatabase("admin", `UPDATE public.pdh_orders SET cancellation_requested_at=COALESCE(cancellation_requested_at,now()),decision_note=$2,updated_at=now()
    WHERE id=$1 AND paid_at IS NULL AND fulfilled_at IS NULL AND stock_reserved AND status IN ('creating','awaiting_payment','pending','review') RETURNING *`, [id,note])).rows[0] as ShopOrder | undefined;
  if (!order)
    throw new ShopError("Este pedido no se puede cancelar sin revisar su pago.");
  if (!order.mp_order_id) {
    await queryDatabase("admin", `UPDATE public.pdh_orders SET status='review',updated_at=now()
      WHERE id=$1 AND stock_reserved AND mp_order_id IS NULL AND payment_create_started_at IS NOT NULL AND paid_at IS NULL`, [id]);
    throw new ShopError("Mercado Pago pudo haber recibido la creación. Recupera su ID antes de liberar las unidades; por seguridad siguen reservadas.");
  }
  let remote: RemoteOrder;
  try { remote = await readOrder(order.mp_order_id); }
  catch (error) {
    if (!orderMissing(error)) throw error;
    throw new ShopError(await reviewMissingOrder(order)
      ? "Mercado Pago ya no encuentra esta orden vencida. Comprueba en tu cuenta de Mercado Pago que no hubo cobro y, después de un minuto, usa «Cerrar pedido vencido»."
      : "Mercado Pago no encuentra esta orden, pero el enlace aún podría estar vigente. El inventario sigue protegido; reintenta pasadas 48 horas desde la aprobación.");
  }
  if (remote.external_reference !== order.id || remote.total_amount !== order.total_clp || (remote.currency_id && remote.currency_id !== "CLP"))
    throw new ShopError("La orden remota no coincide con el pedido. El inventario sigue reservado.");
  if (["created","action_required"].includes(remote.status) && remote.total_paid_amount === 0) {
    try { await mpRequest(`/v1/orders/${encodeURIComponent(remote.id)}/cancel`, {}, `cancel-${order.id}`); }
    catch { /* A timeout could still mean the cancel succeeded; always query again. */ }
    remote = await readOrder(order.mp_order_id);
  }
  if (remote.external_reference !== order.id) throw new ShopError("La referencia del pedido no coincide.");
  const saved = await applyRemote(remote);
  if (saved?.status === "awaiting_payment" && remote.status === "failed") throw new ShopError(linkExpired(saved.approved_at, remote.created_date)
    ? "El enlace venció sin cobro, pero la base de datos no permitió liberar el stock. Comprueba que la migración 20261224_compras_enlaces_vencidos.sql esté aplicada."
    : "Mercado Pago rechazó el pago y no permite cancelar esta orden. Las unidades se liberarán al verificar el pedido cuando el enlace venza, 24 horas después de su creación.");
  if (saved?.status !== "cancelled" || saved.stock_reserved) throw new ShopError("Mercado Pago aún no confirma una cancelación sin cobro. El inventario sigue protegido.");
  const { rows } = await queryDatabase("admin", "UPDATE public.pdh_orders SET decision_note=$2,updated_at=now() WHERE id=$1 AND status='cancelled' RETURNING *", [id,note]);
  return (rows[0] as ShopOrder | undefined) ?? saved;
}

/** Initiate at most one full refund POST. An ambiguous response is reconciled by GET,
 * never by issuing a second refund. Only an authorized admin may call this function. */
export async function refundPaidOrder(id: string, adminId: string, reason: string) {
  if (!reason.trim() || reason.length > 400) throw new ShopError("Indica el motivo del reembolso.");
  const order = (await queryDatabase("admin", "SELECT * FROM public.pdh_orders WHERE id=$1", [id])).rows[0] as ShopOrder | undefined;
  if (!order?.mp_order_id || order.status !== "paid" || !order.paid_at || !order.stock_reserved || order.fulfilled_at) throw new ShopError("Solo se puede iniciar un reembolso total de un pedido pagado y no entregado.");
  const remote = await readOrder(order.mp_order_id);
  if (remote.external_reference !== id || remote.total_amount !== order.total_clp || remote.currency_id !== "CLP" || (remote.version !== undefined && remote.version < Number(order.mp_version))) throw new ShopError("No pudimos verificar la referencia, monto o moneda del pago.");
  if (remote.status === "refunded" && remote.status_detail === "refunded") {
    const existing = await applyRemote(remote);
    if (existing?.id === id && existing.status === "refunded" && existing.mp_status === "refunded:refunded") return;
    throw new ShopError("El reembolso requiere conciliación manual.");
  }
  if (remote.status !== "processed" || remote.status_detail !== "accredited" || remote.total_paid_amount !== order.total_clp) throw new ShopError("El pago no está acreditado por el total. Verifica el estado en Mercado Pago antes de reembolsar.");
  if (order.refund_started_at) throw new ShopError("Ya existe un intento de reembolso. Verifica el pago o contacta a Mercado Pago; no se enviará otro reembolso automáticamente.");
  // Persist the attempt and block delivery atomically BEFORE calling the provider.
  const claim = await queryDatabase("admin", `UPDATE public.pdh_orders SET refund_started_at=now(),refund_started_by=$2,refund_reason=$3,
    cancellation_requested_at=COALESCE(cancellation_requested_at,now()),updated_at=now()
    WHERE id=$1 AND status='paid' AND paid_at IS NOT NULL AND stock_reserved AND fulfilled_at IS NULL AND refund_started_at IS NULL AND mp_order_id=$4 AND mp_version=$5 RETURNING id`,[id,adminId,reason.trim(),order.mp_order_id,order.mp_version]);
  if (!claim.rows[0]) throw new ShopError("El pedido cambió o el reembolso ya fue iniciado. Actualiza el panel.");
  try { await mpJson(`/v1/orders/${encodeURIComponent(order.mp_order_id)}/refund`, {}, `pdh-full-refund-${id}`); }
  catch { /* Provider may have processed the operation despite the error. */ }
  try {
    const verified = await reconcilePayment(order.mp_order_id);
    if (verified?.id === id && verified.status === "refunded" && verified.mp_status === "refunded:refunded") return;
  } catch { /* Retain reservation and refund attempt for reconciliation. */ }
  await sendLifecycleNotices(id);
  throw new ShopError("Reembolso solicitado; Mercado Pago aún no confirma el resultado. No entregues ni liberes el stock. Usa Verificar pago o contacta al proveedor.",503);
}

/** The operator has confirmed the merchandise is still physically present.
 * Never restock partial refunds, chargebacks or already delivered purchases. */
export async function restockVerifiedRefund(order: ShopOrder) {
  if (!order.mp_order_id || !order.stock_reserved || order.fulfilled_at || order.status !== "refunded")
    throw new ShopError("No hay una reserva de un pedido reembolsado pendiente de liberar.");
  const remote = await readOrder(order.mp_order_id);
  if (remote.external_reference !== order.id || remote.total_amount !== order.total_clp ||
      remote.currency_id !== "CLP" || remote.status !== "refunded" || remote.status_detail !== "refunded")
    throw new ShopError("Mercado Pago no confirma el reembolso total de este pedido.");
  await applyRemote(remote);
  const released = await releaseRefundedStock(order.id);
  if (!released) throw new ShopError("La reserva ya cambió. Actualiza el panel.");
  return released;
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
  const tracking = trackingFor(order);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `pdh-order-${order.id}` },
    body: JSON.stringify({ from: process.env.PDH_ORDER_FROM_EMAIL, to: [order.customer_email], reply_to: brand.email, ...orderEmail("receipt", order, undefined, tracking), text: receiptText(order) + (tracking ? `\n\nVer estado de mi pedido (enlace personal): ${tracking}` : "") }),
    cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    console.error("[Resend] confirmación de compra rechazada", { orderId: order.id, status: response.status, codes: providerCodes(await response.json().catch(() => null)) });
    throw new ShopError("No se pudo enviar la confirmación escrita. Se reintentará.", 503);
  }
  await queryDatabase("admin", "UPDATE public.pdh_orders SET receipt_sent_at=COALESCE(receipt_sent_at,now()) WHERE id=$1", [order.id]);
}

async function sendStatusEmail(id: string, kind: "request" | "approval_pending") {
  const order = (await queryDatabase("admin", "SELECT * FROM public.pdh_orders WHERE id=$1", [id])).rows[0] as ShopOrder | undefined;
  if (!order) return;
  const received = kind === "request";
  if (received ? order.request_sent_at || order.status !== "awaiting_approval" : order.approval_pending_sent_at || order.decision_sent_at || order.mp_checkout_url || !order.stock_reserved || !!order.cancellation_requested_at || (!!order.customer_cancel_requested_at && !order.customer_cancel_denied_at) || !["creating", "awaiting_payment"].includes(order.status)) return;
  if (!process.env.RESEND_API_KEY || !process.env.PDH_ORDER_FROM_EMAIL) throw new ShopError("Falta configurar Resend.", 503);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `pdh-${kind}-${id}` },
    body: JSON.stringify({ from: process.env.PDH_ORDER_FROM_EMAIL, to: [order.customer_email], reply_to: brand.email,
      ...orderEmail(kind, order, undefined, trackingFor(order)) }),
    cache: "no-store", signal: AbortSignal.timeout(10000),
  }).catch(error => {
    console.error("[Resend] fallo de transporte", { orderId: id, kind, type: error instanceof Error ? error.name : "unknown" });
    throw new ShopError("No se pudo enviar el correo de estado. Se reintentará.", 503);
  });
  if (!response.ok) {
    console.error("[Resend] correo de estado rechazado", { orderId: id, kind, status: response.status, codes: providerCodes(await response.json().catch(() => null)) });
    throw new ShopError("No se pudo enviar el correo de estado. Se reintentará.", 503);
  }
  const column = received ? "request_sent_at" : "approval_pending_sent_at";
  await queryDatabase("admin", `UPDATE public.pdh_orders SET ${column}=COALESCE(${column},now()) WHERE id=$1`, [id]);
}

export const sendRequestConfirmation = (order: ShopOrder) => sendStatusEmail(order.id, "request");
const sendApprovalPending = (order: ShopOrder) => sendStatusEmail(order.id, "approval_pending");

export async function sendCancellationNotice(order: ShopOrder) {
  const current = (await queryDatabase("admin", "SELECT * FROM public.pdh_orders WHERE id=$1", [order.id])).rows[0] as ShopOrder | undefined;
  if (!current?.no_payment_cancelled_at || current.status !== "cancelled" || current.cancellation_sent_at) return;
  if (!process.env.RESEND_API_KEY || !process.env.PDH_ORDER_FROM_EMAIL) throw new ShopError("Pedido cancelado y stock liberado; falta configurar Resend. Reintenta el correo desde el panel.", 503);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `pdh-cancel-no-payment-${current.id}` },
    body: JSON.stringify({ from: process.env.PDH_ORDER_FROM_EMAIL, to: [current.customer_email], reply_to: brand.email,
      ...orderEmail("cancelled", current, undefined, trackingFor(current)) }),
    cache: "no-store", signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  if (!response?.ok) {
    console.error("[Resend] cancelación pendiente de notificar", { orderId: current.id, status: response?.status });
    throw new ShopError("Pedido cancelado y stock liberado; el correo está pendiente. Reintenta desde el panel.", 503);
  }
  await queryDatabase("admin", "UPDATE public.pdh_orders SET cancellation_sent_at=COALESCE(cancellation_sent_at,now()) WHERE id=$1", [current.id]);
}

export async function sendDecision(order: ShopOrder) {
  // A cancellation may have happened while a previous creation was in flight.
  const current = (await queryDatabase("admin", "SELECT * FROM public.pdh_orders WHERE id=$1", [order.id])).rows[0] as ShopOrder | undefined;
  if (!current) return;
  order = current;
  if (order.decision_sent_at) return;
  const approved = order.status === "awaiting_payment" && !!order.approved_at && order.stock_reserved && !order.cancellation_requested_at && (!order.customer_cancel_requested_at || !!order.customer_cancel_denied_at);
  const declined = order.status === "declined";
  const url = checkoutUrl(order.mp_checkout_url ?? undefined);
  if ((!approved && !declined) || (approved && !url)) return;
  if (approved && Date.now() - Date.parse(order.payment_create_started_at ?? order.approved_at!) >= 24 * 60 * 60 * 1000) return;
  if (!process.env.RESEND_API_KEY || !process.env.PDH_ORDER_FROM_EMAIL) throw new ShopError("Falta configurar Resend.", 503);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `pdh-decision-${order.id}` },
    body: JSON.stringify({ from: process.env.PDH_ORDER_FROM_EMAIL, to: [order.customer_email], reply_to: brand.email,
      ...orderEmail(approved ? "approved" : "declined", order, url ?? undefined, trackingFor(order)) }), cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    console.error("[Resend] decisión rechazada", { orderId: order.id, status: response.status, codes: providerCodes(await response.json().catch(() => null)) });
    throw new ShopError(`Resend respondió HTTP ${response.status}. El pedido fue actualizado; reintenta el correo desde el panel.`, 503);
  }
  await queryDatabase("admin", "UPDATE public.pdh_orders SET decision_sent_at=COALESCE(decision_sent_at,now()) WHERE id=$1", [order.id]);
}

export async function refreshOrderPayment(order: ShopOrder) {
  await sendLifecycleNotices(order.id);
  if (order.status === "cancelled" && order.no_payment_cancelled_at) return sendCancellationNotice(order);
  if (order.status === "awaiting_approval") return sendRequestConfirmation(order);
  if (order.status === "declined") return sendDecision(order);
  if (order.mp_order_id) {
    let updated: ShopOrder | undefined;
    try { updated = await reconcilePayment(order.mp_order_id); }
    catch (error) {
      if (orderMissing(error) && order.stock_reserved && !order.paid_at && await reviewMissingOrder(order)) return;
      throw error;
    }
    if (updated?.status === "awaiting_payment" && !updated.cancellation_requested_at) {
      if (!updated.mp_checkout_url && shopCredentialsReady()) await startPayment(updated);
      else await sendDecision(updated);
    }
    return;
  }
  if (order.status === "paid") return sendReceipt(order);
  if (!order.stock_reserved || !order.approved_at || order.paid_at || order.fulfilled_at) return;
  const expired = Date.now() - Date.parse(order.approved_at) >= 24 * 60 * 60 * 1000;
  if (expired) {
    const cancelled = await cancelUnstartedOrder(order.id,"La reserva venció sin que se iniciara la creación del pago.");
    if (!cancelled) await queryDatabase("admin", `UPDATE public.pdh_orders SET status='review',updated_at=now()
      WHERE id=$1 AND status IN ('creating','awaiting_payment','pending') AND mp_order_id IS NULL AND stock_reserved AND paid_at IS NULL`, [order.id]);
  } else if (order.status === "creating" && !order.cancellation_requested_at && shopCredentialsReady()) await startPayment(order);
}

/** Event-specific, durable mail markers. Failed notifications do not roll back the payment. */
export async function sendLifecycleNotices(id: string) {
  if (!process.env.RESEND_API_KEY || !process.env.PDH_ORDER_FROM_EMAIL) return;
  const order = (await queryDatabase("admin", "SELECT * FROM public.pdh_orders WHERE id=$1",[id])).rows[0] as ShopOrder | undefined;
  if (!order) return;
  type Notice = {kind: LifecycleNotice; column: keyof ShopOrder; reason?: string | null; admin?: boolean};
  const notices: Notice[] = [];
  const active = !!order.customer_cancel_requested_at && !order.customer_cancel_denied_at && !["cancelled","refunded"].includes(order.status);
  if (active && !order.customer_cancel_sent_at) notices.push({kind:"cancel-request",column:"customer_cancel_sent_at",reason:order.customer_cancel_reason});
  if (active && !order.customer_cancel_admin_sent_at) notices.push({kind:"cancel-admin",column:"customer_cancel_admin_sent_at",reason:order.customer_cancel_reason,admin:true});
  if (order.customer_cancel_denied_at && !order.customer_cancel_denial_sent_at) notices.push({kind:"cancel-denied",column:"customer_cancel_denial_sent_at",reason:order.customer_cancel_denial_reason});
  if (order.status === "cancelled" && order.cancelled_at && !order.no_payment_cancelled_at && !order.cancellation_sent_at) notices.push({kind:"cancel-confirmed",column:"cancellation_sent_at",reason:order.decision_note});
  if (order.refund_started_at && !order.refund_confirmed_at && !order.refund_started_sent_at) notices.push({kind:"refund-started",column:"refund_started_sent_at",reason:order.refund_reason});
  if (order.status === "refunded" && order.refund_confirmed_at && !order.refund_sent_at) notices.push({kind:"refund-confirmed",column:"refund_sent_at",reason:order.refund_reason});
  await Promise.all(notices.map(async notice => {
    try {
      const response = await fetch("https://api.resend.com/emails", {method:"POST",headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,"Content-Type":"application/json","Idempotency-Key":`pdh-${notice.kind}-${id}`},body:JSON.stringify({from:process.env.PDH_ORDER_FROM_EMAIL,to:[notice.admin ? brand.email : order.customer_email],reply_to:brand.email,...lifecycleEmail(notice.kind,order,notice.reason,notice.admin ? undefined : trackingFor(order))}),cache:"no-store",signal:AbortSignal.timeout(10000)});
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await queryDatabase("admin", `UPDATE public.pdh_orders SET ${notice.column}=COALESCE(${notice.column},now()) WHERE id=$1`,[id]);
    } catch { console.error("[Resend] Notificación de pedido pendiente",{orderId:id,kind:notice.kind}); }
  }));
}

export async function reconcileOpenOrders() {
  const { rows } = await queryDatabase("admin", `SELECT * FROM public.pdh_orders
    WHERE status IN ('creating','awaiting_payment','pending') OR (status='paid' AND receipt_sent_at IS NULL)
      OR (status='awaiting_approval' AND request_sent_at IS NULL)
      OR (status='declined' AND decision_sent_at IS NULL)
      OR (status='cancelled' AND no_payment_cancelled_at IS NOT NULL AND cancellation_sent_at IS NULL)
      OR (status='cancelled' AND cancelled_at IS NOT NULL AND cancellation_sent_at IS NULL)
      OR (customer_cancel_requested_at IS NOT NULL AND customer_cancel_denied_at IS NULL AND status NOT IN ('cancelled','refunded') AND (customer_cancel_sent_at IS NULL OR customer_cancel_admin_sent_at IS NULL))
      OR (customer_cancel_denied_at IS NOT NULL AND customer_cancel_denial_sent_at IS NULL)
      OR (refund_started_at IS NOT NULL AND refund_confirmed_at IS NULL AND status IN ('paid','review'))
      OR (status='refunded' AND refund_confirmed_at IS NOT NULL AND refund_sent_at IS NULL)
      OR (status='review' AND mp_order_id IS NOT NULL AND paid_at IS NULL AND stock_reserved)
    ORDER BY updated_at ASC LIMIT 64`);
  let checked = 0, errors = 0;
  const started = Date.now();
  // Limit parallel provider traffic and leave time for in-flight requests within
  // the 60s cron runtime. Rotate attempted rows even when no status changed.
  while (checked < rows.length && (checked === 0 || Date.now() - started < 12_000)) {
    const batch = (rows as ShopOrder[]).slice(checked, checked + 6);
    const results = await Promise.allSettled(batch.map(async order => {
      try { await refreshOrderPayment(order); }
      finally { await queryDatabase("admin", "UPDATE public.pdh_orders SET updated_at=now() WHERE id=$1", [order.id]); }
    }));
    checked += batch.length;
    errors += results.filter(r => r.status === "rejected").length;
  }
  return { checked, errors, deferred: rows.length - checked };
}

