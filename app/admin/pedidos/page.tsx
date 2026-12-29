import { AdminActionForm } from "@/components/admin-action-form";
import Link from "next/link";
import { ChevronDown, Mail, Phone } from "lucide-react";
import { orderGroups, orderGroupSql, orderManagementReasonSql, orderPageSize, orderAdminHref, parseOrderFilter } from "@/lib/admin-order-filters";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { queryDatabase } from "@/lib/db/server";
import type { ShopOrder } from "@/lib/data/shop";
import { shopEnabled } from "@/lib/mercado-pago";
import { clp, orderLabels, orderTitle } from "@/lib/shop";
import { isShipping } from "@/lib/shipping";
import { linkExpired } from "@/lib/shop-payment";
import { formatChileDate } from "@/lib/dates";
import { AdminOrderActionButton } from "@/components/admin-order-action-button";
import { AdminOrderDelivery, AdminOrderOverview, AdminOrderHistory } from "@/components/admin-order-detail";
import { manageOrder } from "./actions";

export const metadata = { title: "Pedidos online", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function AdminOrders({ searchParams }: {searchParams: Promise<{estado?: string; filtro?: string; pagina?: string; pedido?: string}>}) {
  await requireAdmin();
  const enabled = await shopEnabled();
  const { estado, filtro, pagina, pedido } = await searchParams;
  const filter = parseOrderFilter(filtro, !!estado);
  const requestedPage = typeof pagina === "string" && /^\d{1,6}$/.test(pagina) ? Math.max(1, Number(pagina)) : 1;
  const target = z.string().uuid().safeParse(pedido);
  let orders: (ShopOrder & { management_group: string; management_reason: string | null })[] = [], dbError = false, total = 0, page = requestedPage;
  let counts: Record<string, number> = {};
  try {
    const { rows: [result] } = await queryDatabase("admin", `
      WITH classified AS (SELECT *, ${orderManagementReasonSql} AS management_reason FROM public.pdh_orders),
      grouped AS (SELECT *, ${orderGroupSql} AS management_group FROM classified),
      matching AS (
        SELECT * FROM grouped WHERE $1='todos' OR management_group=$1 OR status=$1 OR ($1='entregados' AND fulfilled_at IS NOT NULL)
      ), totals AS (SELECT count(*)::int AS total FROM matching),
      pages AS (SELECT total, LEAST($2::int, GREATEST(1, CEIL(total::numeric / $3::int)::int)) AS page FROM totals)
      SELECT total, page,
        (SELECT jsonb_object_agg(management_group, amount) FROM (SELECT management_group, count(*)::int AS amount FROM grouped GROUP BY management_group) c) AS counts,
        ARRAY(SELECT to_jsonb(m) FROM matching m ORDER BY (id=$4::uuid) DESC NULLS LAST,
          CASE WHEN status='awaiting_approval' THEN 0 WHEN management_group='por-atender' THEN 1 ELSE 2 END, created_at DESC, id
          LIMIT $3 OFFSET (pages.page - 1) * $3) AS orders
      FROM pages`, [filter, requestedPage, orderPageSize, target.success ? target.data : null]);
    orders = result.orders as typeof orders;
    total = Number(result.total);
    page = Number(result.page);
    counts = (result.counts ?? {}) as Record<string, number>;
  } catch { dbError = true; }
  const lastPage = Math.max(1, Math.ceil(total / orderPageSize));
  const advanced = !orderGroups.some(group => group.id === filter);
  return <section className="pdh-container py-10 sm:py-14">
    <p className="pdh-kicker">Ventas</p><h1 className="mt-3 text-4xl">Pedidos online</h1>
    <p className="mt-3 max-w-3xl text-sm text-muted-foreground">Revisa físicamente las existencias y aprueba solo si puedes entregar todos los productos al precio confirmado. La aprobación reserva el stock y envía el enlace de pago al cliente por Resend. No se permite marcar un pago manualmente.</p>
    {!enabled && <p className="mt-4 rounded-lg border border-input bg-secondary p-4 text-sm">Compras deshabilitadas. Revisa Integraciones antes de aprobar nuevos pedidos. Puedes seguir gestionando los pedidos existentes.</p>}
    {dbError && <p role="alert" className="mt-4 text-destructive">No se pudieron cargar los pedidos. Comprueba la migración de Neon.</p>}
    {estado && <p role="status" className="mt-4 rounded-lg border border-input bg-secondary p-3 text-sm">{estado === "actualizado" ? "Pedido actualizado." : estado}</p>}
    <nav aria-label="Grupos de pedidos" className="mt-6 grid grid-cols-2 gap-2 xl:grid-cols-4">
      {orderGroups.map(group => <Link key={group.id} href={orderAdminHref(group.id)} prefetch={false}
        aria-current={filter === group.id ? "page" : undefined}
        className={`rounded-lg border p-3 text-foreground hover:bg-secondary sm:p-4 ${filter === group.id ? "border-primary bg-secondary ring-1 ring-primary" : "border-border bg-card"}`}>
        <span className="block text-sm font-bold">{group.label}</span>
        <span className="mt-1 block text-2xl font-bold tabular-nums">{dbError ? "—" : group.id === "todos" ? Object.values(counts).reduce((sum, n) => sum + n, 0) : counts[group.id] ?? 0}</span>
        <span className="mt-1 hidden text-xs text-muted-foreground sm:block">{group.description}</span>
      </Link>)}
    </nav>
    <details className="group mt-3 rounded-lg border border-border bg-card px-4" open={advanced || undefined}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        {advanced ? `Estado: ${filter === "entregados" ? "Entregados" : orderLabels[filter]}` : "Filtrar por estado específico"}
        <ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" />
      </summary>
      <nav aria-label="Estados específicos" className="flex flex-wrap gap-2 pb-3">
        {Object.entries({ entregados: "Entregados", ...orderLabels }).map(([value, label]) =>
          <Link key={value} href={orderAdminHref(value)} prefetch={false} aria-current={filter === value ? "page" : undefined}
            className={filter === value ? "pdh-button-primary" : "pdh-button-secondary"}>{label}</Link>)}
      </nav>
    </details>
    {!dbError && <p className="mt-5 text-sm text-muted-foreground">{total} {total === 1 ? "pedido" : "pedidos"} · Selecciona uno para ver el detalle y gestionarlo.</p>}    <div className="mt-6 grid gap-4">
      {!orders.length && !dbError && <p className="pdh-panel p-8 text-center">No hay pedidos para mostrar.</p>}
      {orders.map(order => <details key={order.id} id={`pedido-${order.id}`} open={target.success && target.data === order.id || undefined} className="pdh-panel group scroll-mt-28">
        <summary className="flex cursor-pointer list-none items-center gap-3 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold text-link">{orderTitle(order)}{order.management_group === "por-atender" ? " · " + (order.management_reason ?? "Requiere gestión") : ""}</span>
            <span className="mt-1 block break-words font-bold">{order.customer_name} · #{order.id.slice(0,8).toUpperCase()}</span>
            <span className="block text-xs text-muted-foreground">{formatChileDate(order.created_at)}{isShipping(order) ? " · Envío por pagar" : ""}</span>
          </span>
          <strong className="shrink-0 text-sm tabular-nums sm:text-base">{clp(order.total_clp)}</strong>
          <ChevronDown aria-hidden="true" className="size-5 shrink-0 group-open:rotate-180" />
        </summary>
        <div className="grid gap-4 border-t border-border p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><p className="text-sm font-bold text-link">{orderTitle(order)}</p><h2 className="mt-1 text-xl">Pedido {order.id.slice(0,8).toUpperCase()}</h2><p className="break-all text-xs text-muted-foreground">{order.id} · {formatChileDate(order.created_at)}</p>
            <p className="mt-2 font-bold">{order.customer_name} <span className="text-xs font-normal text-muted-foreground">({order.user_id ? "Mi Posada" : "Invitado"})</span></p>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm"><a href={`mailto:${encodeURIComponent(order.customer_email)}`} className="inline-flex min-w-0 items-center gap-1.5 break-all text-link hover:underline"><Mail className="size-3.5 shrink-0" aria-hidden="true" />{order.customer_email}</a><a href={`tel:${order.customer_phone.replace(/[^+\d]/g, "")}`} className="inline-flex items-center gap-1.5 text-link hover:underline"><Phone className="size-3.5 shrink-0" aria-hidden="true" />{order.customer_phone}</a></div></div>
          <div className="text-right"><p className="text-xl font-bold">{clp(order.total_clp)}</p><p className="text-xs text-muted-foreground">{isShipping(order) ? "Envío por pagar" : "Retiro en tienda · $0"}</p></div>
        </div>
        <ul className="divide-y divide-border rounded-lg border border-input px-3">
          {order.items.map(line => <li key={line.type+line.id} className="flex justify-between gap-3 py-2 text-sm"><span>{line.quantity} × {line.name} <span className="text-muted-foreground">({clp(line.unitPrice)} c/u)</span></span><strong className="shrink-0">{clp(line.quantity*line.unitPrice)}</strong></li>)}
        </ul>
        <AdminOrderDelivery order={order} />
        <AdminOrderOverview order={order} />
        <div className="border-t border-border pt-4">
          <h3 className="text-lg font-bold">Acciones del pedido</h3>
          <p className="mt-1 text-sm text-muted-foreground">Las acciones disponibles dependen del estado actual del pedido.</p>
        </div>
                {order.status === "awaiting_approval" ? <div className="grid gap-4 md:grid-cols-2">
          {!order.request_sent_at && <AdminActionForm action={manageOrder} className="md:col-span-2"><input type="hidden" name="id" value={order.id}/><AdminOrderActionButton action="receipt" label="Reintentar correo de recepción" className="pdh-button-secondary" submitAction="refresh" /></AdminActionForm>}
          <AdminActionForm action={manageOrder} className="grid gap-3 rounded-lg bg-secondary p-3">
            <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="approve" />
            <h4 className="font-bold">Aprobar pedido</h4>
            <label className="flex items-start gap-2 text-sm"><input name="inventory" type="checkbox" required className="mt-1 size-4" /> Confirmo que revisé las unidades físicas, el detalle y el precio de este pedido y puedo entregarlo.</label>
            <AdminOrderActionButton action="approve" label="Aprobar y enviar enlace de pago" className="pdh-button-primary disabled:opacity-50" disabled={!enabled} />
          </AdminActionForm>
          <AdminActionForm action={manageOrder} className="grid gap-3 rounded-lg border border-border p-3">
            <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="decline" />
            <h4 className="font-bold">Rechazar pedido</h4>
            <label className="pdh-label">Motivo de rechazo (se enviará al cliente)<textarea required name="note" maxLength={400} className="pdh-input mt-1 min-h-20" /></label>
            <AdminOrderActionButton action="decline" label="Rechazar sin cobro" className="pdh-button-secondary" />
          </AdminActionForm>
        </div> : <div className="flex flex-wrap items-start gap-3">
          <div className="flex w-full flex-wrap gap-2 rounded-lg border border-border p-3">
            <h4 className="w-full text-sm font-bold">Gestión del estado</h4>
          <AdminActionForm action={manageOrder}><input type="hidden" name="id" value={order.id} /><AdminOrderActionButton action="refresh" label="Verificar pago / reintentar correo" className="pdh-button-secondary" submitAction="refresh" /></AdminActionForm>
          {order.status==="paid" && !order.fulfilled_at && !order.cancellation_requested_at && (!order.customer_cancel_requested_at || order.customer_cancel_denied_at) && <AdminActionForm action={manageOrder}><input type="hidden" name="id" value={order.id} /><AdminOrderActionButton action="fulfill" label={isShipping(order) ? "Registrar despacho" : "Registrar entrega"} className="pdh-button-primary" submitAction="fulfill" /></AdminActionForm>}
          </div>
          {order.decision_note && <p className="w-full text-sm">Motivo: {order.decision_note}</p>}
          {order.customer_cancel_requested_at && <div className="w-full rounded-lg border border-input p-3 text-sm">
            <p className="font-bold">Solicitud del cliente · {formatChileDate(order.customer_cancel_requested_at)}</p><p>{order.customer_cancel_reason}</p>
            {order.customer_cancel_denied_at && <p>Rechazada: {order.customer_cancel_denial_reason} · {formatChileDate(order.customer_cancel_denied_at)}</p>}
            {!order.customer_cancel_denied_at && !order.cancellation_requested_at && !order.fulfilled_at && ["creating","awaiting_payment","pending","review","paid"].includes(order.status) && <AdminActionForm action={manageOrder} className="mt-3 grid gap-2">
              <input type="hidden" name="id" value={order.id}/><input type="hidden" name="action" value="deny-cancel"/>
              <label className="pdh-label">Motivo de rechazo de la solicitud<textarea required name="note" maxLength={400} className="pdh-input mt-1 min-h-16" /></label>
              <label className="flex gap-2 text-sm"><input name="confirm" type="checkbox" required/> Confirmo que deseo rechazar la solicitud y conservar el pedido.</label>
              <AdminOrderActionButton action="deny-cancel" label="Rechazar solicitud del cliente" className="pdh-button-secondary" />
            </AdminActionForm>}
          </div>}
          {order.refund_started_at && <div className="w-full rounded-lg border border-input p-3 text-sm"><p className="font-bold">Reembolso total · {clp(order.total_clp)}</p><p>Solicitado: {formatChileDate(order.refund_started_at)}</p><p>Motivo: {order.refund_reason}</p><p>{order.refund_confirmed_at ? "Confirmado por Mercado Pago" : "Resultado pendiente de verificar. No se generará un segundo reembolso."}</p></div>}
          {order.status === "paid" && !order.fulfilled_at && order.stock_reserved && order.mp_order_id && !order.refund_started_at && <AdminActionForm action={manageOrder} className="grid w-full gap-3 rounded-lg border border-destructive/40 p-4">
            <input type="hidden" name="id" value={order.id}/><input type="hidden" name="action" value="refund"/>
            <h3 className="font-bold text-destructive">Reembolsar pedido completo · {clp(order.total_clp)}</h3>
            <p className="text-sm text-muted-foreground">Se verificará el pago y se solicitará la devolución total por Mercado Pago. El stock no se libera hasta confirmar el reembolso y comprobar físicamente los productos.</p>
            <label className="pdh-label">Motivo del reembolso<textarea required name="note" maxLength={400} className="pdh-input mt-1 min-h-16" defaultValue={order.customer_cancel_reason ?? ""}/></label>
            <label className="flex gap-2 text-sm"><input name="inventory" type="checkbox" required/> Confirmo que el pedido no fue entregado.</label>
            <label className="flex gap-2 text-sm"><input name="confirm" type="checkbox" required/> Autorizo devolver {clp(order.total_clp)} al cliente.</label>
            <AdminOrderActionButton action="refund" label="Solicitar reembolso total" className="pdh-button-secondary border-destructive/40 text-destructive" />
          </AdminActionForm>}
          {order.status==="paid" && order.cancellation_requested_at && !order.fulfilled_at && <p className="w-full text-sm text-destructive">Se acreditó el pago durante la cancelación. Contacta al cliente y revisa el reembolso en Mercado Pago antes de liberar stock.</p>}
          {order.stock_reserved && !order.paid_at && !order.fulfilled_at && ["creating","awaiting_payment","pending","review"].includes(order.status) && <div className="grid w-full gap-3 md:grid-cols-2">
            <AdminActionForm action={manageOrder} className="grid gap-3 rounded-lg border border-input p-3">
              <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="cancel" />
              <p className="text-sm font-semibold">Cancelar pedido y liberar stock</p>
              <p className="text-xs text-muted-foreground">Solo se liberará si nunca se inició el pago, si Mercado Pago confirma que fue cancelado sin cobro o si el pago falló y el enlace ya venció.</p>
              <label className="pdh-label">Motivo<textarea name="note" required maxLength={400} className="pdh-input mt-1 min-h-16" defaultValue={order.cancellation_requested_at ? order.decision_note ?? "" : order.customer_cancel_reason ?? ""} /></label>
              <label className="flex gap-2 text-sm"><input name="confirm" type="checkbox" required /> Confirmo que deseo cancelar el pedido.</label>
              <AdminOrderActionButton action="cancel" label={order.cancellation_requested_at ? "Reintentar cancelación" : "Solicitar cancelación segura"} className="pdh-button-secondary border-destructive/40 text-destructive" />
            </AdminActionForm>
            {order.status === "review" && order.cancellation_requested_at && order.mp_order_id && linkExpired(order.approved_at) && <AdminActionForm action={manageOrder} className="grid content-start gap-3 rounded-lg border border-input p-3">
              <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="close-expired" />
              <p className="text-sm font-semibold">Cerrar pedido vencido</p>
              <p className="text-xs text-muted-foreground">Úsalo solo si Mercado Pago ya no encuentra la orden y comprobaste en tu cuenta que no hubo cobro. Se repetirá la consulta antes de liberar el stock.</p>
              <label className="pdh-label">Motivo para el cliente<textarea name="note" required maxLength={400} className="pdh-input mt-1 min-h-16" defaultValue={order.decision_note ?? ""} /></label>
              <label className="pdh-label">Evidencia de la verificación (uso interno)<textarea name="evidence" required minLength={10} maxLength={400} className="pdh-input mt-1 min-h-16" placeholder="Qué revisaste en la cuenta de Mercado Pago" /></label>
              <label className="flex items-start gap-2 text-sm"><input name="confirm" type="checkbox" required className="mt-1 size-4" /> Confirmo que verifiqué en Mercado Pago que no existe un cobro y autorizo liberar las unidades.</label>
              <AdminOrderActionButton action="close-expired" label="Cerrar pedido vencido y liberar stock" className="pdh-button-secondary border-destructive/40 text-destructive" />
            </AdminActionForm>}
            {order.payment_create_started_at && !order.mp_order_id && <div className="grid content-start gap-3 rounded-lg border border-input p-3">
              <p className="text-sm font-semibold">Recuperar orden existente</p>
              <p className="text-xs text-muted-foreground">Busca por la referencia del pedido, verifica el monto y el estado, sin crear otro cobro. Si no hay una coincidencia segura, las unidades seguirán reservadas.</p>
              <AdminActionForm action={manageOrder} className="grid">
                <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="search-payment" />
                <AdminOrderActionButton action="search-payment" label="Buscar orden en Mercado Pago" className="pdh-button-primary" />
              </AdminActionForm>
              <AdminActionForm action={manageOrder} className="grid gap-3 border-t border-border pt-3">
                <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="recover" />
                <label className="pdh-label">Si ya conoces el ID de Mercado Pago<input name="remoteId" required pattern="[A-Za-z0-9_\-]{1,100}" maxLength={100} className="pdh-input mt-1" /></label>
                <AdminOrderActionButton action="recover" label="Recuperar y verificar manualmente" className="pdh-button-secondary" />
              </AdminActionForm>
              {order.status === "review" && order.cancellation_requested_at && !order.mp_checkout_url && !order.decision_sent_at && <AdminActionForm action={manageOrder} className="grid gap-3 border-t border-border pt-3">
                <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="cancel-no-payment" />
                <p className="text-sm font-semibold">Cancelar pedido sin orden de pago</p>
                <p className="text-xs text-muted-foreground">Úsalo solo si verificaste independientemente con Mercado Pago que no existe orden ni cobro. Se repetirá la búsqueda antes de liberar el stock.</p>
                <label className="pdh-label">Motivo para el cliente<textarea name="note" required maxLength={400} className="pdh-input mt-1 min-h-16" defaultValue={order.decision_note ?? ""} /></label>
                <label className="pdh-label">Evidencia de la verificación (uso interno)<textarea name="evidence" required minLength={10} maxLength={400} className="pdh-input mt-1 min-h-16" placeholder="Referencia de soporte o comprobación en la cuenta de Mercado Pago" /></label>
                <label className="flex items-start gap-2 text-sm"><input name="confirm" type="checkbox" required /> Confirmo que verifiqué en Mercado Pago que no existe una orden ni un cobro y autorizo liberar las unidades.</label>
                <AdminOrderActionButton action="cancel-no-payment" label="Cancelar pedido sin orden de pago" className="pdh-button-secondary border-destructive/40 text-destructive" />
              </AdminActionForm>}
            </div>}
          </div>}
          {order.status === "refunded" && order.stock_reserved && !order.fulfilled_at && <AdminActionForm action={manageOrder} className="grid w-full gap-3 rounded-lg border border-input p-3">
            <input type="hidden" name="id" value={order.id} /><input type="hidden" name="action" value="restock-refund" />
            <label className="flex gap-2 text-sm"><input name="inventory" type="checkbox" required /> Confirmo que todos los productos están físicamente en la tienda y no fueron entregados.</label>
            <AdminOrderActionButton action="restock-refund" label="Verificar reembolso total y liberar reserva" className="pdh-button-secondary" />
          </AdminActionForm>}
        </div>}
        <AdminOrderHistory order={order} />
        </div>
      </details>)}
    </div>
    {!dbError && lastPage > 1 && <nav aria-label="Páginas de pedidos" className="mt-5 flex flex-wrap items-center justify-between gap-2">
      {page > 1 ? <Link href={orderAdminHref(filter, page - 1)} className="pdh-button-secondary">Anterior</Link> : <span />}
      <span className="text-sm">Página {page} de {lastPage}</span>
      {page < lastPage ? <Link href={orderAdminHref(filter, page + 1)} className="pdh-button-secondary">Siguiente</Link> : <span />}
    </nav>}
  </section>;
}
