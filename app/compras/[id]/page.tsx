import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { findOrder, receiptText, shopVisitor } from "@/lib/data/shop";
import { cancellationInProgress, clp, orderTitle, paymentRejected } from "@/lib/shop";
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
    <p className="text-muted-foreground">Por seguridad, solo puedes ver los detalles de un pedido desde la cuenta o navegador en el que lo creaste. Si ya pagaste, la confirmación llegará al correo informado después de verificar Mercado Pago.</p>
    <Link className="pdh-button-primary" href={`/mi-posada/ingresar?next=/compras/${parsed.data}`}>Ingresar a Mi Posada</Link>
    <p className="text-sm">Si compraste como invitado, contacta a {brand.email} con el número de pedido que recibiste por correo.</p>
  </div></section>;
  const {resultado, status, payment_id} = await searchParams;
  const cancelling = cancellationInProgress(order);
  const rejected = paymentRejected(order) && !cancelling;
  const unresolved = !!order.mp_order_id && ["creating","awaiting_payment","pending"].includes(order.status);
  const pendingCancellation = order.customer_cancel_requested_at && !order.customer_cancel_denied_at && !["cancelled","refunded"].includes(order.status);
  const canRequest = !order.customer_cancel_requested_at && !order.cancellation_requested_at && !order.fulfilled_at && ["awaiting_approval","creating","awaiting_payment","pending","review","paid"].includes(order.status);
  return <section className="pdh-container max-w-3xl py-10 sm:py-16">
    <Link href="/compras" className="text-sm font-bold text-link hover:underline">← Mis pedidos</Link>
    <div className="pdh-panel mt-5 grid gap-5 p-5 sm:p-8">
      <p className="pdh-kicker">Pedido {order.id.slice(0,8).toUpperCase()}</p>
      <h1 className="text-3xl sm:text-4xl">{orderTitle(order)}</h1>
      {/* The return parameters only say that the customer is back; the status always comes from Mercado Pago. */}
      {unresolved && <PaymentCheck id={order.id} returned={status !== undefined || payment_id !== undefined} />}
      {resultado === "solicitud-no-registrada" && <p role="status" className="text-sm text-destructive">No se pudo registrar la solicitud. Revisa el estado y contacta a la tienda si necesitas ayuda.</p>}
      {pendingCancellation && <p role="status" className="rounded-lg border border-input bg-secondary p-3 text-sm">Solicitud de cancelación recibida. La tienda revisará el estado del pago; no intentes pagar o retirar el pedido mientras se resuelve.</p>}
      {order.customer_cancel_denied_at && <p className="rounded-lg border border-input p-3 text-sm">La tienda no autorizó la solicitud: {order.customer_cancel_denial_reason}.</p>}
      {order.refund_started_at && order.status !== "refunded" && <p role="status" className="rounded-lg border border-input bg-secondary p-3 text-sm">Reembolso total en gestión. Aún no está confirmada la devolución del dinero.</p>}
      {order.status === "refunded" && <p className="rounded-lg border border-input bg-secondary p-3 text-sm">Mercado Pago confirmó el reembolso total. La disponibilidad del dinero depende de tu medio de pago.</p>}
      {cancelling && <p role="status" className="rounded-lg border border-input bg-secondary p-3 text-sm">{order.paid_at ? "La tienda está revisando la cancelación de un pago ya acreditado. Contacta a la tienda antes de retirar el pedido." : "La tienda está gestionando la cancelación de este pedido. No intentes realizar el pago."}</p>}
      <p className="text-sm text-muted-foreground">{cancelling ? "Las unidades permanecen apartadas hasta que se verifique el resultado de la cancelación." : order.status === "awaiting_approval" ? "Recibimos tu solicitud. La tienda verificará el stock y, si aprueba el pedido, te enviará el enlace de pago por correo. Aún no hay reserva ni cobro." : order.status === "declined" ? `No se ha realizado ningún cobro. ${order.decision_note ?? ""}` : order.status === "cancelled" ? order.decision_note ?? "El pedido fue cancelado o el enlace venció. No intentes pagarlo." : order.status === "paid" ? "Recibimos la confirmación de Mercado Pago. Conserva el comprobante." : rejected ? "Mercado Pago rechazó el pago y no se acreditó ningún cobro. Puedes volver a intentarlo, con la misma u otra tarjeta, desde el enlace que te enviamos por correo mientras siga vigente (24 horas desde su creación). Si el enlace ya no permite pagar, contacta a la tienda." : order.status === "awaiting_payment" ? "La tienda aprobó tu pedido. Revisa tu correo y la bandeja de spam para encontrar el enlace de Mercado Pago." : order.status === "review" ? "Contacta a la tienda con tu número de pedido antes de volver a pagar." : "El estado se confirma con Mercado Pago, no con el resultado de la redirección."}</p>
      <ul className="divide-y divide-border">
        {order.items.map(item => <li key={item.type + item.id} className="flex justify-between gap-4 py-3 text-sm"><span>{item.quantity} × {item.name}<span className="block text-xs text-muted-foreground">{clp(item.unitPrice)} c/u</span></span><strong className="shrink-0">{clp(item.quantity * item.unitPrice)}</strong></li>)}
      </ul>
      <p className="flex justify-between text-xl font-bold"><span>Total (CLP)</span>{clp(order.total_clp)}</p>
      <div className="rounded-lg bg-secondary p-4 text-sm"><strong>Retiro en tienda · $0</strong><p className="mt-1">{order.pickup_details}</p><p>{brand.address}</p>{order.fulfilled_at && <p className="mt-2 font-bold text-success">Pedido entregado.</p>}</div>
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
      <p className="text-xs text-muted-foreground">Para consultas: {brand.email}. Indica el número de pedido {order.id}.</p>
    </div>
  </section>;
}
