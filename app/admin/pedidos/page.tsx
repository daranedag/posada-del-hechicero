import Link from "next/link";
import { Mail, Phone, Search } from "lucide-react";
import { AdminNav } from "@/components/admin-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { queryDatabase } from "@/lib/db/server";
import type { ShopOrder } from "@/lib/data/shop";
import { shopEnabled } from "@/lib/mercado-pago";
import { cancellationInProgress, clp, orderLabels, orderTitle } from "@/lib/shop";
import { linkExpired } from "@/lib/shop-payment";
import { formatChileDate } from "@/lib/dates";
import { manageOrder } from "./actions";

export const metadata = { title: "Pedidos online", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function AdminOrders({ searchParams }: {searchParams: Promise<{estado?: string; filtro?: string}>}) {
  await requireAdmin();
  const { estado, filtro } = await searchParams;
  const filter = filtro && (Object.hasOwn(orderLabels,filtro) || filtro === "por-atender" || filtro === "entregados") ? filtro : null;
  let orders: ShopOrder[] = [], dbError = false;
  try {
    const result = await queryDatabase("admin", `SELECT * FROM public.pdh_orders WHERE ($1::text IS NULL OR status=$1
      OR ($1='entregados' AND fulfilled_at IS NOT NULL)
      OR ($1='por-atender' AND (status IN ('awaiting_approval','creating','awaiting_payment','pending','review')
        OR (status='paid' AND (fulfilled_at IS NULL OR receipt_sent_at IS NULL))
        OR (status='refunded' AND stock_reserved AND fulfilled_at IS NULL)
        OR (status='declined' AND decision_sent_at IS NULL)
        OR (status='cancelled' AND (no_payment_cancelled_at IS NOT NULL OR cancelled_at IS NOT NULL) AND cancellation_sent_at IS NULL)
        OR (customer_cancel_requested_at IS NOT NULL AND customer_cancel_denied_at IS NULL AND status NOT IN ('cancelled','refunded'))
        OR (refund_started_at IS NOT NULL AND refund_confirmed_at IS NULL)
        OR (refund_confirmed_at IS NOT NULL AND refund_sent_at IS NULL))))
      ORDER BY CASE WHEN status='awaiting_approval' THEN 0 ELSE 1 END, created_at DESC LIMIT 200`, [filter]);
    orders = result.rows as ShopOrder[];
  } catch { dbError = true; }
  return <section className="pdh-container py-10 sm:py-14">
    <AdminNav />
    <p className="pdh-kicker">Ventas</p><h1 className="mt-3 text-4xl">Pedidos online</h1>
    <p className="mt-3 max-w-3xl text-sm text-muted-foreground">Revisa físicamente las existencias y aprueba solo si puedes entregar todos los productos al precio confirmado. La aprobación reserva el stock y envía el enlace de pago al cliente por Resend. No se permite marcar un pago manualmente.</p>
    {!shopEnabled() && <p className="mt-4 rounded-lg border border-input bg-secondary p-4 text-sm">Compras deshabilitadas. Configura Mercado Pago, Resend y el cron antes de aprobar pedidos.</p>}
    {dbError && <p role="alert" className="mt-4 text-destructive">No se pudieron cargar los pedidos. Comprueba la migración de Neon.</p>}
    {estado && <p role="status" className="mt-4 rounded-lg border border-input bg-secondary p-3 text-sm">{estado === "actualizado" ? "Pedido actualizado." : estado}</p>}
    <nav aria-label="Filtrar pedidos" className="mt-6 flex flex-wrap gap-2">
      <Link aria-current={!filter ? "page" : undefined} className={!filter ? "pdh-button-primary" : "pdh-button-secondary"} href="/admin/pedidos">Todos</Link>
      {Object.entries({ "por-atender": "Por atender", entregados: "Entregados", ...orderLabels }).map(([value,label]) => <Link key={value} aria-current={filter===value ? "page" : undefined} href={`/admin/pedidos?filtro=${value}`} className={filter===value ? "pdh-button-primary" : "pdh-button-secondary"}>{label}</Link>)}
    </nav>
    <div className="mt-6 grid gap-4">
      {!orders.length && !dbError && <p className="pdh-panel p-8 text-center">No hay pedidos para mostrar.</p>}
      {orders.map(order => <article key={order.id} id={`pedido-${order.id}`} className="pdh-panel grid scroll-mt-28 gap-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><p className="text-sm font-bold text-link">{orderTitle(order)}</p><h2 className="mt-1 text-xl">Pedido {order.id.slice(0,8).toUpperCase()}</h2><p className="break-all text-xs text-muted-foreground">{order.id} · {formatChileDate(order.created_at)}</p>
            <p className="mt-2 font-bold">{order.customer_name} <span className="text-xs font-normal text-muted-foreground">({order.user_id ? "Mi Posada" : "Invitado"})</span></p>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm"><a href={`mailto:${encodeURIComponent(order.customer_email)}`} className="inline-flex min-w-0 items-center gap-1.5 break-all text-link hover:underline"><Mail className="size-3.5 shrink-0" aria-hidden="true" />{order.customer_email}</a><a href={`tel:${order.customer_phone.replace(/[^+\d]/g, "")}`} className="inline-flex items-center gap-1.5 text-link hover:underline"><Phone className="size-3.5 shrink-0" aria-hidden="true" />{order.customer_phone}</a></div></div>
          <div className="text-right"><p className="text-xl font-bold">{clp(order.total_clp)}</p><p className="text-xs text-muted-foreground">Retiro en tienda · $0</p></div>
        </div>
        <ul className="divide-y divide-border rounded-lg border border-input px-3">
          {order.items.map(line => <li key={line.type+line.id} className="flex justify-between gap-3 py-2 text-sm"><span>{line.quantity} × {line.name} <span className="text-muted-foreground">({clp(line.unitPrice)} c/u)</span></span><strong className="shrink-0">{clp(line.quantity*line.unitPrice)}</strong></li>)}
        </ul>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
          <span>Condiciones: {order.terms_version}</span><span>{order.fulfilled_at ? "Unidades entregadas" : order.stock_reserved ? `${order.items.reduce((sum, line) => sum + line.quantity, 0)} unidades reservadas físicamente` : "Sin reserva"}</span>
          {order.approved_at && <span>Aprobado: {formatChileDate(order.approved_at)}</span>}
          {order.mp_order_id && <span className="break-all">MP: {order.mp_order_id} · {order.mp_status}</span>}
          {order.payment_create_started_at && !order.mp_order_id && order.stock_reserved && <strong className="text-destructive">Creación de pago sin confirmar: el stock sigue apartado.</strong>}
          {cancellationInProgress(order) && <strong className="text-destructive">Cancelación solicitada; no entregar ni reenviar el enlace.</strong>}
          {order.customer_cancel_requested_at && !order.customer_cancel_denied_at && !["cancelled","refunded"].includes(order.status) && <strong className="text-destructive">Solicitud del cliente pendiente; no entregar ni reenviar el enlace.</strong>}
          {order.refund_started_at && !order.refund_confirmed_at && <strong className="text-destructive">Reembolso en gestión; stock protegido hasta confirmación.</strong>}
          {order.refund_confirmed_at && <span>{order.refund_sent_at ? "Reembolso notificado" : "Correo de reembolso pendiente"}</span>}
          {order.decision_sent_at && <span>Correo de decisión enviado</span>}
          {order.request_sent_at && <span>Correo de recepción enviado</span>}
          {order.approval_pending_sent_at && <span>Aprobación sin enlace notificada</span>}
          {order.status === "awaiting_approval" && !order.request_sent_at && <strong className="text-destructive">Correo de recepción pendiente</strong>}
          {order.status === "declined" && !order.decision_sent_at && <strong className="text-destructive">Correo de rechazo pendiente</strong>}
          {order.status==="awaiting_payment" && !order.decision_sent_at && <strong className="text-destructive">Correo de pago pendiente</strong>}
          {order.paid_at && <span>Pago: {formatChileDate(order.paid_at)}</span>}
          {order.status==="paid" && <span>{order.receipt_sent_at ? "Confirmación enviada" : "Confirmación pendiente de envío"}</span>}
          {order.fulfilled_at && <span className="font-bold text-success">Entregado: {formatChileDate(order.fulfilled_at)}</span>}
        </div>
        {order.status === "awaiting_approval" ? <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
          {!order.request_sent_at && <form action={manageOrder} className="md:col-span-2"><input type="hidden" name="id" value={order.id}/><button name="action" value="refresh" className="pdh-button-secondary">Reintentar correo de recepción</button></form>}
          <form action={manageOrder} className="grid gap-3 rounded-lg bg-secondary p-3">
            <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="approve" />
            <label className="flex items-start gap-2 text-sm"><input name="inventory" type="checkbox" required className="mt-1 size-4" /> Confirmo que revisé las unidades físicas, el detalle y el precio de este pedido y puedo entregarlo.</label>
            <button disabled={!shopEnabled()} className="pdh-button-primary disabled:opacity-50">Aprobar y enviar enlace de pago</button>
          </form>
          <form action={manageOrder} className="grid gap-3 rounded-lg border border-border p-3">
            <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="decline" />
            <label className="pdh-label">Motivo de rechazo (se enviará al cliente)<textarea required name="note" maxLength={400} className="pdh-input mt-1 min-h-20" /></label>
            <button className="pdh-button-secondary">Rechazar sin cobro</button>
          </form>
        </div> : <div className="flex flex-wrap gap-3 border-t border-border pt-3">
          {order.decision_note && <p className="w-full text-sm">Motivo: {order.decision_note}</p>}
          {order.customer_cancel_requested_at && <div className="w-full rounded-lg border border-input p-3 text-sm">
            <p className="font-bold">Solicitud del cliente · {formatChileDate(order.customer_cancel_requested_at)}</p><p>{order.customer_cancel_reason}</p>
            {order.customer_cancel_denied_at && <p>Rechazada: {order.customer_cancel_denial_reason} · {formatChileDate(order.customer_cancel_denied_at)}</p>}
            {!order.customer_cancel_denied_at && !order.cancellation_requested_at && !order.fulfilled_at && ["creating","awaiting_payment","pending","review","paid"].includes(order.status) && <form action={manageOrder} className="mt-3 grid gap-2">
              <input type="hidden" name="id" value={order.id}/><input type="hidden" name="action" value="deny-cancel"/>
              <label className="pdh-label">Motivo de rechazo de la solicitud<textarea required name="note" maxLength={400} className="pdh-input mt-1 min-h-16" /></label>
              <label className="flex gap-2 text-sm"><input name="confirm" type="checkbox" required/> Confirmo que deseo rechazar la solicitud y conservar el pedido.</label>
              <button className="pdh-button-secondary">Rechazar solicitud del cliente</button>
            </form>}
          </div>}
          {order.refund_started_at && <div className="w-full rounded-lg border border-input p-3 text-sm"><p className="font-bold">Reembolso total · {clp(order.total_clp)}</p><p>Solicitado: {formatChileDate(order.refund_started_at)} · Administrador: {order.refund_started_by}</p><p>Motivo: {order.refund_reason}</p><p>{order.refund_confirmed_at ? "Confirmado por Mercado Pago" : "Resultado pendiente de verificar. No se generará un segundo reembolso."}</p></div>}
          {order.no_payment_cancelled_at && <div className="w-full rounded-lg border border-input p-3 text-xs text-muted-foreground">
            <p className="font-bold">Cancelación excepcional: {formatChileDate(order.no_payment_cancelled_at)}</p>
            <p>Administrador: {order.no_payment_cancelled_by}</p><p>Evidencia: {order.no_payment_evidence}</p>
            <p>{order.cancellation_sent_at ? "Correo de cancelación enviado" : "Correo de cancelación pendiente"}</p>
            {order.status === "review" && <p className="font-bold text-destructive">Mercado Pago informó una orden después de liberar el stock. Contacta al proveedor y no entregues este pedido.</p>}
          </div>}
          <form action={manageOrder}><input type="hidden" name="id" value={order.id} /><button name="action" value="refresh" className="pdh-button-secondary">Verificar pago / reintentar correo</button></form>
          {order.status==="paid" && !order.fulfilled_at && !order.cancellation_requested_at && (!order.customer_cancel_requested_at || order.customer_cancel_denied_at) && <form action={manageOrder}><input type="hidden" name="id" value={order.id} /><button name="action" value="fulfill" className="pdh-button-primary">Registrar entrega</button></form>}
          {order.status === "paid" && !order.fulfilled_at && order.stock_reserved && order.mp_order_id && !order.refund_started_at && <form action={manageOrder} className="grid w-full gap-3 rounded-lg border border-destructive/40 p-4">
            <input type="hidden" name="id" value={order.id}/><input type="hidden" name="action" value="refund"/>
            <h3 className="font-bold text-destructive">Reembolsar pedido completo · {clp(order.total_clp)}</h3>
            <p className="text-sm text-muted-foreground">Se verificará el pago y se solicitará la devolución total por Mercado Pago. El stock no se libera hasta confirmar el reembolso y comprobar físicamente los productos.</p>
            <label className="pdh-label">Motivo del reembolso<textarea required name="note" maxLength={400} className="pdh-input mt-1 min-h-16" defaultValue={order.customer_cancel_reason ?? ""}/></label>
            <label className="flex gap-2 text-sm"><input name="inventory" type="checkbox" required/> Confirmo que el pedido no fue entregado.</label>
            <label className="flex gap-2 text-sm"><input name="confirm" type="checkbox" required/> Autorizo devolver {clp(order.total_clp)} al cliente.</label>
            <button className="pdh-button-secondary border-destructive/40 text-destructive">Solicitar reembolso total</button>
          </form>}
          {order.status==="paid" && order.cancellation_requested_at && !order.fulfilled_at && <p className="w-full text-sm text-destructive">Se acreditó el pago durante la cancelación. Contacta al cliente y revisa el reembolso en Mercado Pago antes de liberar stock.</p>}
          {order.stock_reserved && !order.paid_at && !order.fulfilled_at && ["creating","awaiting_payment","pending","review"].includes(order.status) && <div className="grid w-full gap-3 md:grid-cols-2">
            <form action={manageOrder} className="grid gap-3 rounded-lg border border-input p-3">
              <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="cancel" />
              <p className="text-sm font-semibold">Cancelar pedido y liberar stock</p>
              <p className="text-xs text-muted-foreground">Solo se liberará si nunca se inició el pago, si Mercado Pago confirma que fue cancelado sin cobro o si el pago falló y el enlace ya venció.</p>
              <label className="pdh-label">Motivo<textarea name="note" required maxLength={400} className="pdh-input mt-1 min-h-16" defaultValue={order.cancellation_requested_at ? order.decision_note ?? "" : order.customer_cancel_reason ?? ""} /></label>
              <label className="flex gap-2 text-sm"><input name="confirm" type="checkbox" required /> Confirmo que deseo cancelar el pedido.</label>
              <button className="pdh-button-secondary border-destructive/40 text-destructive">{order.cancellation_requested_at ? "Reintentar cancelación" : "Solicitar cancelación segura"}</button>
            </form>
            {order.status === "review" && order.cancellation_requested_at && order.mp_order_id && linkExpired(order.approved_at) && <form action={manageOrder} className="grid content-start gap-3 rounded-lg border border-input p-3">
              <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="close-expired" />
              <p className="text-sm font-semibold">Cerrar pedido vencido</p>
              <p className="text-xs text-muted-foreground">Úsalo solo si Mercado Pago ya no encuentra la orden y comprobaste en tu cuenta que no hubo cobro. Se repetirá la consulta antes de liberar el stock.</p>
              <label className="pdh-label">Motivo para el cliente<textarea name="note" required maxLength={400} className="pdh-input mt-1 min-h-16" defaultValue={order.decision_note ?? ""} /></label>
              <label className="pdh-label">Evidencia de la verificación (uso interno)<textarea name="evidence" required minLength={10} maxLength={400} className="pdh-input mt-1 min-h-16" placeholder="Qué revisaste en la cuenta de Mercado Pago" /></label>
              <label className="flex items-start gap-2 text-sm"><input name="confirm" type="checkbox" required className="mt-1 size-4" /> Confirmo que verifiqué en Mercado Pago que no existe un cobro y autorizo liberar las unidades.</label>
              <button className="pdh-button-secondary border-destructive/40 text-destructive">Cerrar pedido vencido y liberar stock</button>
            </form>}
            {order.payment_create_started_at && !order.mp_order_id && <div className="grid content-start gap-3 rounded-lg border border-input p-3">
              <p className="text-sm font-semibold">Recuperar orden existente</p>
              <p className="text-xs text-muted-foreground">Busca por la referencia del pedido, verifica el monto y el estado, sin crear otro cobro. Si no hay una coincidencia segura, las unidades seguirán reservadas.</p>
              <form action={manageOrder} className="grid">
                <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="search-payment" />
                <button className="pdh-button-primary"><Search className="size-4" aria-hidden="true" /> Buscar orden en Mercado Pago</button>
              </form>
              <form action={manageOrder} className="grid gap-3 border-t border-border pt-3">
                <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="recover" />
                <label className="pdh-label">Si ya conoces el ID de Mercado Pago<input name="remoteId" required pattern="[A-Za-z0-9_\-]{1,100}" maxLength={100} className="pdh-input mt-1" /></label>
                <button className="pdh-button-secondary">Recuperar y verificar manualmente</button>
              </form>
              {order.status === "review" && order.cancellation_requested_at && !order.mp_checkout_url && !order.decision_sent_at && <form action={manageOrder} className="grid gap-3 border-t border-border pt-3">
                <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="cancel-no-payment" />
                <p className="text-sm font-semibold">Cancelar pedido sin orden de pago</p>
                <p className="text-xs text-muted-foreground">Úsalo solo si verificaste independientemente con Mercado Pago que no existe orden ni cobro. Se repetirá la búsqueda antes de liberar el stock.</p>
                <label className="pdh-label">Motivo para el cliente<textarea name="note" required maxLength={400} className="pdh-input mt-1 min-h-16" defaultValue={order.decision_note ?? ""} /></label>
                <label className="pdh-label">Evidencia de la verificación (uso interno)<textarea name="evidence" required minLength={10} maxLength={400} className="pdh-input mt-1 min-h-16" placeholder="Referencia de soporte o comprobación en la cuenta de Mercado Pago" /></label>
                <label className="flex items-start gap-2 text-sm"><input name="confirm" type="checkbox" required /> Confirmo que verifiqué en Mercado Pago que no existe una orden ni un cobro y autorizo liberar las unidades.</label>
                <button className="pdh-button-secondary border-destructive/40 text-destructive">Cancelar pedido sin orden de pago</button>
              </form>}
            </div>}
          </div>}
          {order.status === "refunded" && order.stock_reserved && !order.fulfilled_at && <form action={manageOrder} className="grid w-full gap-3 rounded-lg border border-input p-3">
            <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="restock-refund" />
            <label className="flex gap-2 text-sm"><input name="inventory" type="checkbox" required /> Confirmo que todos los productos están físicamente en la tienda y no fueron entregados.</label>
            <button className="pdh-button-secondary">Verificar reembolso total y liberar reserva</button>
          </form>}
        </div>}
      </article>)}
    </div>
  </section>;
}
