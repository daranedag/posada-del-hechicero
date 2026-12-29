import { AlertCircle, ChevronDown, Clock3, PackageCheck, Truck } from "lucide-react";
import { formatChileDate } from "@/lib/dates";
import type { ShopOrder } from "@/lib/data/shop";
import { cancellationInProgress, paymentRejected } from "@/lib/shop";
import { couriers, isShipping, shippingDestinations } from "@/lib/shipping";

/** Datos para llenar el envío en el courier. */
export function AdminOrderDelivery({ order }: { order: ShopOrder }) {
  const { shipping } = order;
  if (!isShipping(order) || !shipping) return null;
  const rows = [["Courier", `${couriers[shipping.courier]} · por pagar`], ["Entrega", shippingDestinations[shipping.destination]], ["Recibe", order.customer_name], ["RUT", shipping.rut],
    ["Teléfono", order.customer_phone], [shipping.destination === "sucursal" ? "Sucursal" : "Dirección", shipping.address], ["Comuna", shipping.comuna], ["Región", shipping.region]];
  return <section aria-label="Datos de envío" className="rounded-lg border border-primary bg-secondary/50 p-3">
    <h3 className="flex items-center gap-2 text-sm font-bold"><Truck className="size-4 text-ornament" aria-hidden="true" /> Envío por pagar</h3>
    <dl className="mt-2 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">{rows.map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words font-semibold">{value}</dd></div>)}</dl>
    <p className="mt-3 text-xs text-muted-foreground">El comprador paga el envío al courier; no está en el total. Despacha solo con el pago confirmado y envíale el número de seguimiento.</p>
  </section>;
}

export function AdminOrderOverview({ order }: { order: ShopOrder }) {
  const units = order.items.reduce((sum, line) => sum + line.quantity, 0);
  const warnings = [
    order.payment_create_started_at && !order.mp_order_id && order.stock_reserved && "Creación de pago sin confirmar. El stock sigue reservado.",
    cancellationInProgress(order) && "Cancelación solicitada: no entregar ni reenviar el enlace.",
    order.customer_cancel_requested_at && !order.customer_cancel_denied_at && !["cancelled", "refunded"].includes(order.status) && "Solicitud de cancelación del cliente pendiente. No entregar ni reenviar el enlace.",
    order.refund_started_at && !order.refund_confirmed_at && "Reembolso en gestión. El stock continúa protegido hasta la confirmación.",
    order.no_payment_cancelled_at && order.status === "review" && "Mercado Pago informó una orden después de liberar el stock. Contacta al proveedor y no entregues el pedido.",
  ].filter(Boolean);
  const pendingMail = [
    order.status === "awaiting_approval" && !order.request_sent_at && "Recepción del pedido",
    order.status === "declined" && !order.decision_sent_at && "Rechazo del pedido",
    order.status === "awaiting_payment" && !order.decision_sent_at && "Enlace de pago",
    order.status === "paid" && !order.receipt_sent_at && "Confirmación del pago",
    order.refund_confirmed_at && !order.refund_sent_at && "Confirmación del reembolso",
    order.no_payment_cancelled_at && !order.cancellation_sent_at && "Cancelación del pedido",
  ].filter(Boolean);
  return <section aria-label="Situación actual" className="grid gap-3">
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="rounded-lg border border-border bg-secondary/50 p-3">
        <p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><PackageCheck className="size-4" aria-hidden="true" /> Inventario</p>
        <p className="mt-1 text-sm font-bold">{order.fulfilled_at ? isShipping(order) ? "Unidades despachadas" : "Unidades entregadas" : order.stock_reserved ? units === 1 ? "1 unidad reservada" : `${units} unidades reservadas` : "Sin reserva"}</p>
      </div>
      <div className="rounded-lg border border-border bg-secondary/50 p-3">
        <p className="text-xs font-semibold text-muted-foreground">Pago</p>
        <p className="mt-1 text-sm font-bold">{order.refund_confirmed_at ? "Reembolso confirmado" : order.paid_at ? "Pago confirmado" : paymentRejected(order) ? "Pago rechazado, sin cobro" : order.mp_order_id ? "Orden de Mercado Pago asociada" : "Sin orden de pago asociada"}</p>
      </div>
    </div>
    {warnings.length > 0 && <ul className="grid gap-2 rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{warnings.map(warning => <li key={String(warning)} className="flex gap-2"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{warning}</li>)}</ul>}
    {pendingMail.length > 0 && <p className="rounded-lg border border-border bg-secondary/50 p-3 text-sm"><strong>Correos pendientes:</strong> {pendingMail.join(" · ")}</p>}
  </section>;
}

export function AdminOrderHistory({ order }: { order: ShopOrder }) {
  const events = [
    ["Solicitud recibida", order.created_at],
    ["Pedido aprobado", order.approved_at],
    ["Creación de pago iniciada", order.payment_create_started_at],
    ["Pago confirmado", order.paid_at],
    ["Solicitud de cancelación del cliente", order.customer_cancel_requested_at],
    ["Solicitud de cancelación rechazada", order.customer_cancel_denied_at],
    ["Cancelación iniciada", order.cancellation_requested_at],
    ["Reembolso solicitado", order.refund_started_at],
    ["Reembolso confirmado", order.refund_confirmed_at],
    ["Cancelación registrada", order.cancelled_at],
    ["Cancelación excepcional sin orden", order.no_payment_cancelled_at],
    [isShipping(order) ? "Pedido despachado" : "Pedido entregado", order.fulfilled_at],
  ].flatMap(([label, date]) => label && date ? [{label, date}] : []).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const emails = [
    ["Recepción del pedido", order.request_sent_at],
    ["Aprobación sin enlace", order.approval_pending_sent_at],
    [order.status === "declined" ? "Rechazo" : "Enlace de pago", order.decision_sent_at],
    ["Confirmación de pago", order.receipt_sent_at],
    ["Recepción de solicitud de cancelación", order.customer_cancel_sent_at],
    ["Aviso de cancelación al administrador", order.customer_cancel_admin_sent_at],
    ["Rechazo de solicitud de cancelación", order.customer_cancel_denial_sent_at],
    ["Confirmación de cancelación", order.cancellation_sent_at],
    ["Inicio del reembolso", order.refund_started_sent_at],
    ["Confirmación del reembolso", order.refund_sent_at],
  ].flatMap(([label, date]) => label && date ? [{label, date}] : []).sort((a,b) => Date.parse(a.date)-Date.parse(b.date));
  return <section className="grid gap-3 border-t border-border pt-4">
    <h3 className="text-lg font-bold">Historial y seguimiento</h3>
    <div className="grid gap-3 md:grid-cols-2">
      <div className="rounded-lg border border-border p-4">
        <h4 className="mb-3 flex items-center gap-2 text-sm font-bold"><Clock3 className="size-4 text-ornament" aria-hidden="true" /> Actividad del pedido</h4>
        <ol className="grid gap-3 border-l border-border pl-4">{events.map(event => <li key={event.label} className="relative text-sm"><span aria-hidden="true" className="absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-card bg-primary" /><p className="font-semibold">{event.label}</p><time dateTime={event.date} className="text-xs text-muted-foreground">{formatChileDate(event.date)}</time></li>)}</ol>
      </div>
      <div className="rounded-lg border border-border p-4">
        <h4 className="mb-3 text-sm font-bold">Correos enviados</h4>
        {emails.length ? <ul className="divide-y divide-border">{emails.map(email => <li key={email.label} className="grid gap-0.5 py-2 first:pt-0"><span className="text-sm font-medium">{email.label}</span><time dateTime={email.date} className="text-xs text-muted-foreground">{formatChileDate(email.date)}</time></li>)}</ul> : <p className="text-sm text-muted-foreground">Aún no hay envíos registrados.</p>}
      </div>
    </div>
    <details className="group/technical rounded-lg border border-border px-4">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">Información técnica y de auditoría <ChevronDown className="size-4 group-open/technical:rotate-180" aria-hidden="true" /></summary>
      <dl className="grid gap-2 pb-4 text-xs sm:grid-cols-2">
        <div><dt className="text-muted-foreground">Condiciones aceptadas</dt><dd>{order.terms_version}</dd></div>
        <div><dt className="text-muted-foreground">Estado de Mercado Pago</dt><dd>{order.mp_status ?? "Sin información"}</dd></div>
        {order.mp_order_id && <div className="sm:col-span-2"><dt className="text-muted-foreground">ID de Mercado Pago</dt><dd className="break-all">{order.mp_order_id}</dd></div>}
        {order.refund_started_by && <div><dt className="text-muted-foreground">Administrador del reembolso</dt><dd className="break-all">{order.refund_started_by}</dd></div>}
        {order.no_payment_cancelled_by && <div><dt className="text-muted-foreground">Administrador de cancelación excepcional</dt><dd className="break-all">{order.no_payment_cancelled_by}</dd></div>}
        {order.no_payment_evidence && <div className="sm:col-span-2"><dt className="text-muted-foreground">Evidencia de cancelación excepcional</dt><dd className="break-words">{order.no_payment_evidence}</dd></div>}
      </dl>
    </details>
  </section>;
}
