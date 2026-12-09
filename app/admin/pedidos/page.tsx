import Link from "next/link";
import { AdminNav } from "@/components/admin-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { queryDatabase } from "@/lib/db/server";
import type { ShopOrder } from "@/lib/data/shop";
import { shopEnabled } from "@/lib/mercado-pago";
import { clp, orderLabels } from "@/lib/shop";
import { formatChileDate } from "@/lib/dates";
import { manageOrder } from "./actions";

export const metadata = { title: "Pedidos online", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function AdminOrders({ searchParams }: {searchParams: Promise<{estado?: string; filtro?: string}>}) {
  await requireAdmin();
  const { estado, filtro } = await searchParams;
  const filter = filtro && Object.hasOwn(orderLabels,filtro) ? filtro : null;
  let orders: ShopOrder[] = [], dbError = false;
  try {
    const result = await queryDatabase("admin", "SELECT * FROM public.pdh_orders WHERE ($1::text IS NULL OR status=$1) ORDER BY CASE WHEN status='awaiting_approval' THEN 0 ELSE 1 END, created_at DESC LIMIT 200", [filter]);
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
      <Link className={!filter ? "pdh-button-primary" : "pdh-button-secondary"} href="/admin/pedidos">Todos</Link>
      {Object.entries(orderLabels).map(([value,label]) => <Link key={value} href={`/admin/pedidos?filtro=${value}`} className={filter===value ? "pdh-button-primary" : "pdh-button-secondary"}>{label}</Link>)}
    </nav>
    <div className="mt-6 grid gap-4">
      {!orders.length && !dbError && <p className="pdh-panel p-8 text-center">No hay pedidos para mostrar.</p>}
      {orders.map(order => <article key={order.id} id={`pedido-${order.id}`} className="pdh-panel grid scroll-mt-28 gap-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><p className="text-sm font-bold text-link">{orderLabels[order.status]}</p><h2 className="mt-1 text-xl">Pedido {order.id.slice(0,8).toUpperCase()}</h2><p className="break-all text-xs text-muted-foreground">{order.id} · {formatChileDate(order.created_at)}</p>
            <p className="mt-2 font-bold">{order.customer_name} <span className="text-xs font-normal text-muted-foreground">({order.user_id ? "Mi Posada" : "Invitado"})</span></p><p className="break-all text-sm">{order.customer_email} · {order.customer_phone}</p></div>
          <div className="text-right"><p className="text-xl font-bold">{clp(order.total_clp)}</p><p className="text-xs text-muted-foreground">Retiro en tienda · $0</p></div>
        </div>
        <ul className="divide-y divide-border rounded-lg border border-input px-3">
          {order.items.map(line => <li key={line.type+line.id} className="flex justify-between gap-3 py-2 text-sm"><span>{line.quantity} × {line.name} <span className="text-muted-foreground">({clp(line.unitPrice)} c/u)</span></span><strong className="shrink-0">{clp(line.quantity*line.unitPrice)}</strong></li>)}
        </ul>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
          <span>Condiciones: {order.terms_version}</span><span>{order.stock_reserved ? "Stock descontado/reservado" : "Sin reserva"}</span>
          {order.approved_at && <span>Aprobado: {formatChileDate(order.approved_at)}</span>}
          {order.mp_order_id && <span className="break-all">MP: {order.mp_order_id} · {order.mp_status}</span>}
          {order.decision_sent_at && <span>Correo de decisión enviado</span>}
          {order.status==="awaiting_payment" && !order.decision_sent_at && <strong className="text-destructive">Correo de pago pendiente</strong>}
          {order.paid_at && <span>Pago: {formatChileDate(order.paid_at)}</span>}
          {order.status==="paid" && <span>{order.receipt_sent_at ? "Confirmación enviada" : "Confirmación pendiente de envío"}</span>}
          {order.fulfilled_at && <span className="font-bold text-success">Entregado: {formatChileDate(order.fulfilled_at)}</span>}
        </div>
        {order.status === "awaiting_approval" ? <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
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
          <form action={manageOrder}><input type="hidden" name="id" value={order.id} /><button name="action" value="refresh" className="pdh-button-secondary">Verificar pago / reintentar correo</button></form>
          {order.status==="paid" && !order.fulfilled_at && <form action={manageOrder}><input type="hidden" name="id" value={order.id} /><button name="action" value="fulfill" className="pdh-button-primary">Registrar entrega</button></form>}
        </div>}
      </article>)}
    </div>
  </section>;
}
