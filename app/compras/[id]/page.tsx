import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { findOrder, receiptText, shopVisitor } from "@/lib/data/shop";
import { cancellationInProgress, clp } from "@/lib/shop";
import { orderMilestones, orderStatusView } from "@/lib/order-status";
import { formatChileDate } from "@/lib/dates";
import { RecoverOrder } from "@/components/shop/recover-order";
import { CheckCircle2, Clock, CreditCard, Store, Truck } from "lucide-react";
import { isShipping, shippingTotalLabel } from "@/lib/shipping";
import { brand } from "@/lib/brand";
import { cancelPendingRequest, refreshOrder } from "../actions";
import { PaymentCheck } from "@/components/shop/payment-check";
import { PrintReceipt } from "@/components/shop/print-receipt";

export const metadata = { title: "Estado de tu compra", robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export const dynamic = "force-dynamic";
export default async function OrderPage({ params, searchParams }: { params: Promise<{id: string}>; searchParams: Promise<{resultado?: string; status?: string | string[]; payment_id?: string | string[]}> }) {
  const parsed = z.string().uuid().safeParse((await params).id);
  if (!parsed.success) notFound();
  const order = await findOrder(parsed.data, await shopVisitor());
  if (!order) return <section className="pdh-container max-w-2xl py-12"><div className="pdh-panel grid gap-4 p-6">
    <h1 className="text-3xl">Consulta tu pedido</h1>
    <p className="text-muted-foreground">Por seguridad, accede desde la cuenta o el navegador que usaste al comprar, o abre tu enlace personal recibido por correo.</p>
    <RecoverOrder id={parsed.data} />
    <Link className="pdh-button-primary" href={`/mi-posada/ingresar?next=/compras/${parsed.data}`}>Ingresar a Mi Posada</Link>
    <p className="text-sm">Si compraste como invitado, contacta a {brand.email} con el número de pedido que recibiste por correo.</p>
  </div></section>;
  const {resultado, status, payment_id} = await searchParams;
  const state = orderStatusView(order);
  const shipped = isShipping(order);
  const events = orderMilestones(order);
  const unresolved = !!order.mp_order_id && ["creating","awaiting_payment","pending"].includes(order.status);
  const pendingCancellation = order.customer_cancel_requested_at && !order.customer_cancel_denied_at && !["cancelled","refunded"].includes(order.status);
  const canRequest = !order.customer_cancel_requested_at && !order.cancellation_requested_at && !order.fulfilled_at && ["awaiting_approval","creating","awaiting_payment","pending","review","paid"].includes(order.status);
  return <section className="pdh-container max-w-3xl py-10 sm:py-16">
    <Link href="/compras" className="text-sm font-bold text-link hover:underline">← Mis pedidos</Link>
    <div className="pdh-panel mt-5 grid gap-5 p-5 sm:p-8">
      <p className="pdh-kicker">Pedido {order.id.slice(0,8).toUpperCase()}</p>
      <div className="flex items-start gap-3">{state.closed || order.status === "paid" ? <CheckCircle2 aria-hidden="true" className="mt-1 size-7 shrink-0 text-ornament" /> : <Clock aria-hidden="true" className="mt-1 size-7 shrink-0 text-ornament" />}<div className="min-w-0"><h1 className="text-3xl sm:text-4xl">{state.title}</h1><p className="mt-2 text-sm leading-6 text-muted-foreground">{state.next}</p></div></div>
      {/* The return parameters only say that the customer is back; the status always comes from Mercado Pago. */}
      {unresolved && <PaymentCheck id={order.id} returned={status !== undefined || payment_id !== undefined} />}
      {resultado === "solicitud-recibida" && <p role="status" className="text-sm text-success">Tu solicitud fue registrada correctamente.</p>}
      {resultado === "cancelado" && order.status === "cancelled" && <p role="status" className="text-sm text-success">La solicitud se canceló sin haber realizado el cobro.</p>}
      {resultado === "solicitud-no-registrada" && <p role="status" className="text-sm text-destructive">No se pudo registrar la solicitud. Revisa el estado y contacta a la tienda si necesitas ayuda.</p>}
      {resultado === "estado-actualizado" && <p role="status" className="text-sm text-success">Mostramos el estado registrado más reciente.</p>}
      {resultado === "estado-no-verificado" && <p role="status" className="text-sm text-destructive">No pudimos verificar Mercado Pago. Conservamos el último estado confirmado; reintenta más tarde.</p>}
      {pendingCancellation && <p role="status" className="rounded-lg border border-input bg-secondary p-3 text-sm">Solicitud de cancelación recibida. La tienda revisará el estado del pago; no intentes pagar o retirar el pedido mientras se resuelve.</p>}
      {order.customer_cancel_denied_at && <p className="rounded-lg border border-input p-3 text-sm">La tienda no autorizó la solicitud: {order.customer_cancel_denial_reason}.</p>}
      {order.refund_started_at && order.status !== "refunded" && <p role="status" className="rounded-lg border border-input bg-secondary p-3 text-sm">Reembolso total en gestión. Aún no está confirmada la devolución del dinero.</p>}
      {order.status === "refunded" && <p className="rounded-lg border border-input bg-secondary p-3 text-sm">Mercado Pago confirmó el reembolso total. La disponibilidad del dinero depende de tu medio de pago.</p>}
      {cancellationInProgress(order) && <p role="status" className="rounded-lg border border-input bg-secondary p-3 text-sm">{order.paid_at ? "La tienda está revisando la cancelación de un pago ya acreditado. Contacta a la tienda antes de retirar el pedido." : "La tienda está gestionando la cancelación de este pedido. No intentes realizar el pago."}</p>}
      {order.decision_note && ["declined", "cancelled"].includes(order.status) && <p className="break-words text-sm text-muted-foreground">{order.decision_note}</p>}
      {state.paymentUrl && <div className="grid gap-2 rounded-lg border border-primary p-4"><p className="font-bold">Tu pedido está listo para pagar</p><p className="text-sm">Total: <strong>{clp(order.total_clp)}</strong>{state.paymentExpires && <span className="block text-muted-foreground">Enlace disponible hasta {formatChileDate(state.paymentExpires)}.</span>}</p><a href={state.paymentUrl} className="pdh-button-primary" rel="noreferrer"><CreditCard aria-hidden="true" className="size-5" /> Pagar con Mercado Pago</a><p className="text-xs text-muted-foreground">También recibirás el enlace por correo. El pago se confirma únicamente desde Mercado Pago.</p></div>}
      {order.status === "paid" && !order.fulfilled_at && !pendingCancellation && !order.cancellation_requested_at && !order.refund_started_at && <div className="flex gap-3 rounded-lg bg-secondary p-4 text-sm">{shipped ? <><Truck aria-hidden="true" className="size-6 shrink-0 text-ornament" /><div><strong>Envío por pagar</strong><p className="whitespace-pre-line break-words">{order.pickup_details}</p></div></> : <><Store aria-hidden="true" className="size-6 shrink-0 text-ornament" /><div><strong>Retiro en tienda</strong><p>{order.pickup_details}</p><p>{brand.address} · {brand.hours}</p></div></>}</div>}
      <section aria-labelledby="order-timeline"><h2 id="order-timeline" className="mb-4 text-lg">Historial del pedido</h2><ol className="grid gap-4 border-l border-border pl-5">{events.map(event => <li key={event.label} className="relative text-sm"><span aria-hidden="true" className="absolute -left-[1.6rem] top-1.5 size-3 rounded-full border-2 border-background bg-primary" /><p className="font-semibold">{event.label}</p><time className="text-xs text-muted-foreground" dateTime={new Date(event.date).toISOString()}>{formatChileDate(event.date)}</time></li>)}</ol></section>
      <h2 className="text-lg">Detalle de la compra</h2>
      <ul className="divide-y divide-border">
        {order.items.map(item => <li key={item.type + item.id} className="flex justify-between gap-4 py-3 text-sm"><span>{item.quantity} × {item.name}<span className="block text-xs text-muted-foreground">{clp(item.unitPrice)} c/u</span></span><strong className="shrink-0">{clp(item.quantity * item.unitPrice)}</strong></li>)}
      </ul>
      <p className="flex justify-between text-xl font-bold"><span>Total (CLP)</span>{clp(order.total_clp)}</p>
      <div className="rounded-lg bg-secondary p-4 text-sm"><strong>{shipped ? `Envío · ${shippingTotalLabel} (no incluido en el total)` : "Retiro en tienda · $0"}</strong><p className="mt-1 whitespace-pre-line break-words">{order.pickup_details}</p>{!shipped && <p>{brand.address}</p>}{order.fulfilled_at && <p className="mt-2 font-bold text-success">{shipped ? "Pedido despachado." : "Pedido entregado."}</p>}</div>
      <div className="flex flex-wrap gap-3">
        {!["cancelled","refunded","declined"].includes(order.status) && <form action={refreshOrder}><input type="hidden" name="id" value={order.id} /><button className="pdh-button-secondary">Actualizar estado</button></form>}
        {order.status === "paid" && <PrintReceipt text={receiptText(order)} id={order.id} />}
        <Link href="/carro" className="pdh-button-secondary">Volver al carro</Link>
      </div>
      {canRequest && <form action={cancelPendingRequest} className="grid gap-3 rounded-lg border border-input p-4">
        <input type="hidden" name="id" value={order.id} />
        <h2 className="text-lg">{order.status === "awaiting_approval" ? "Cancelar solicitud" : order.paid_at ? "Solicitar reembolso total" : "Solicitar cancelación"}</h2>
        <p className="text-sm text-muted-foreground">{order.status === "awaiting_approval" ? "Se cancelará sin cobro." : "La tienda deberá verificar el estado del pago y resolver tu solicitud. No se devuelve dinero automáticamente."}</p>
        <label className="pdh-label">Motivo<textarea required name="reason" maxLength={400} className="pdh-input mt-1 min-h-20" /></label>
        <label className="flex gap-2 text-sm"><input type="checkbox" name="confirm" required /> Confirmo que deseo cancelar este pedido.</label>
        <button className="pdh-button-secondary border-destructive/40 text-destructive">{order.status === "awaiting_approval" ? "Cancelar sin cobro" : "Enviar solicitud"}</button>
      </form>}
      <p className="break-words text-sm text-muted-foreground">¿Necesitas ayuda? <a href={`mailto:${brand.email}?subject=${encodeURIComponent(`Consulta pedido ${order.id}`)}`} className="font-bold text-link underline">Contactar a la tienda</a>. Número de pedido: <span className="break-all" translate="no">{order.id}</span>.</p>
    </div>
  </section>;
}
