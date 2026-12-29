import { checkoutUrl } from "./shop-payment";
import { orderLabels, paymentRejected } from "./shop";
import { isShipping, type OrderDelivery } from "./shipping";

export type OrderStatusInput = {
  status: string; mp_status?: string | null; fulfilled_at: string | null; customer_cancel_requested_at: string | null; customer_cancel_denied_at: string | null;
  cancellation_requested_at: string | null; refund_started_at: string | null; payment_create_started_at: string | null;
  approved_at: string | null; paid_at: string | null; stock_reserved: boolean; mp_checkout_url: string | null; decision_sent_at: string | null; mp_order_id: string | null;
} & OrderDelivery;
export function orderStatusView(order: OrderStatusInput, now = Date.now()) {
  const closed = ["cancelled", "refunded", "declined"].includes(order.status);
  const cancellation = !closed && !order.fulfilled_at && (!!order.cancellation_requested_at || (!!order.customer_cancel_requested_at && !order.customer_cancel_denied_at));
  const refund = !closed && !!order.refund_started_at;
  const expires = Date.parse(order.payment_create_started_at ?? order.approved_at ?? "") + 86400000;
  const expired = Number.isFinite(expires) && expires <= now;
  // Payment is enabled after the store's approval AND the email has been issued.
  const url = order.status === "awaiting_payment" && !!order.approved_at && !!order.decision_sent_at && !!order.mp_order_id && order.stock_reserved && !order.paid_at && !order.fulfilled_at && !cancellation && !refund && !expired && Number.isFinite(expires) ? checkoutUrl(order.mp_checkout_url ?? undefined) : null;
  const base = { paymentUrl: url, paymentExpires: Number.isFinite(expires) ? new Date(expires).toISOString() : null, closed: closed || !!order.fulfilled_at };
  if (order.status === "refunded") return { ...base, title: "Reembolso confirmado", next: "Mercado Pago confirmó el reembolso total. El plazo depende de tu medio de pago.", group: "cerrados" as const };
  if (order.status === "cancelled" || order.status === "declined") return { ...base, title: orderLabels[order.status], next: "Este pedido está cerrado. No intentes pagarlo; si observas un cargo, contacta a la tienda.", group: "cerrados" as const };
  if (refund || cancellation) return { ...base, paymentUrl: null, title: refund ? "Reembolso en gestión" : "Cancelación en revisión", next: "La tienda verificará el resultado. No intentes pagar ni retirar el pedido mientras se resuelve.", group: "seguimiento" as const };
  const shipped = isShipping(order);
  if (order.fulfilled_at) return { ...base, title: shipped ? "Pedido despachado" : "Pedido entregado", next: shipped ? "Entregamos tu paquete al courier. El envío lo pagas al recibirlo o retirarlo." : "Tu pedido fue entregado. Conserva tu confirmación de compra.", group: "cerrados" as const };
  if (order.status === "paid") return { ...base, title: "Pago confirmado", next: shipped ? "Prepararemos tu paquete y lo despacharemos por pagar. Conserva tu comprobante." : "Consulta los datos de retiro en tienda y conserva tu comprobante.", group: "accion" as const };
  if (paymentRejected(order) && !expired) return { ...base, title: "Pago rechazado", next: url ? "Mercado Pago rechazó el pago y no se acreditó ningún cobro. Puedes volver a intentarlo, con la misma u otra tarjeta, antes del vencimiento." : "Mercado Pago rechazó el pago y no se acreditó ningún cobro. Contacta a la tienda antes de volver a intentarlo.", group: "accion" as const };
  if (order.status === "awaiting_payment") return { ...base, title: expired ? "Enlace de pago vencido" : url ? "Pedido aprobado · listo para pagar" : "Pedido aprobado", next: expired ? "No intentes pagar. Actualiza el estado o contacta a la tienda para confirmar qué ocurrió." : url ? "Paga en Mercado Pago antes del vencimiento. El enlace también se envía por correo." : !order.decision_sent_at ? "Estamos preparando el correo de habilitación del pago. Todavía no necesitas pagar." : "Revisa tu correo o contacta a la tienda si no encuentras el enlace de pago.", group: url || expired ? "accion" as const : "seguimiento" as const };
  if (order.status === "awaiting_approval") return { ...base, title: "Solicitud recibida", next: "La tienda verificará stock y precios. Aún no hay reserva ni cobro; recibirás un correo con la decisión.", group: "seguimiento" as const };
  if (order.status === "creating") return { ...base, title: "Pedido aprobado · preparando pago", next: "La tienda reservó los productos. Te avisará por correo cuando el enlace esté listo.", group: "seguimiento" as const };
  if (order.status === "pending") return { ...base, title: "Pago en verificación", next: "Espera la confirmación de Mercado Pago. No vuelvas a pagar mientras se verifica.", group: "seguimiento" as const };
  return { ...base, title: "Pedido en revisión", next: "Contacta a la tienda con tu número de pedido antes de intentar un nuevo pago.", group: "accion" as const };
}

export function orderMilestones(order: OrderStatusInput & { created_at: string; cancelled_at: string | null; refund_confirmed_at: string | null; customer_cancel_requested_at: string | null; customer_cancel_denied_at: string | null }) {
  const events = [["Solicitud recibida", order.created_at], ["Pedido aprobado", order.approved_at && order.status !== "declined" ? order.approved_at : null], [order.status === "declined" ? "Pedido no aprobado (correo enviado)" : "Enlace de pago enviado", order.decision_sent_at], ["Pago confirmado", order.paid_at], ["Solicitud de cancelación", order.customer_cancel_requested_at], ["Solicitud no autorizada", order.customer_cancel_denied_at], ["Reembolso en gestión", order.refund_started_at], ["Cancelación registrada", order.cancelled_at], ["Reembolso confirmado", order.refund_confirmed_at], [isShipping(order) ? "Pedido despachado" : "Pedido entregado", order.fulfilled_at]] as const;
  return events.flatMap(([label, date]) => date && Number.isFinite(Date.parse(date)) ? [{ label, date }] : []).sort((a,b) => Date.parse(a.date)-Date.parse(b.date));
}
