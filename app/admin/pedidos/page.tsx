import Link from "next/link";
import { ExternalLink, Mail, Package, Phone } from "lucide-react";
import { AdminNav } from "@/components/admin-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { expireOrders, listOrders, type OrderSummary } from "@/lib/data/shop";
import { formatChileDate } from "@/lib/dates";
import { mercadoPagoConfigured } from "@/lib/mercadopago";
import { deliveryLabels, orderStatusLabels, type OrderStatus } from "@/lib/shop";
import { formatClp } from "@/lib/store-showcase";
import { updateOrderStatusAction } from "@/app/admin/pedidos/actions";

export const metadata = { title: "Pedidos online" };
export const dynamic = "force-dynamic";

const filters = { activos: "Por atender", todos: "Todos", delivered: "Entregados", expired: "Vencidos", cancelled: "Cancelados" } as const;
type Filter = keyof typeof filters;

const tone: Record<OrderStatus, string> = {
  pending: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  paid: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  paid_no_stock: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
  preparing: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  ready: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  shipped: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  delivered: "bg-muted text-muted-foreground",
  expired: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground",
};

const nextSteps = (order: OrderSummary): { value: string; label: string }[] => {
  if (!["paid", "preparing", "ready", "shipped", "paid_no_stock"].includes(order.status)) return [];
  const steps = order.status === "paid_no_stock" ? [] : order.delivery === "retiro"
    ? [{ value: "preparing", label: "En preparación" }, { value: "ready", label: "Listo para retiro" }, { value: "delivered", label: "Entregado" }]
    : [{ value: "preparing", label: "En preparación" }, { value: "shipped", label: "Enviado" }, { value: "delivered", label: "Entregado" }];
  return [...steps.filter(step => step.value !== order.status), { value: "cancelled", label: "Cancelar (devuelve stock)" }];
};

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ ver?: string; estado?: string }> }) {
  await requireAdmin();
  const { ver, estado } = await searchParams;
  const filter: Filter = ver && ver in filters ? ver as Filter : "activos";
  await expireOrders().catch(() => 0);
  const orders = await listOrders(filter);
  const paidToday = orders.filter(o => o.paidAt && new Date(o.paidAt).toDateString() === new Date().toDateString());

  return (
    <section className="pdh-container py-10 sm:py-14">
      <AdminNav />
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div><p className="pdh-kicker">Tienda online</p><h1 className="mt-4 text-5xl leading-none">Pedidos</h1></div>
        <p className="max-w-md text-sm leading-6 text-muted-foreground">Los pedidos pagados ya descontaron stock. Cancelar un pedido devuelve el stock; el reembolso del dinero se hace en el panel de Mercado Pago.</p>
      </div>

      {!mercadoPagoConfigured() && <p className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
        Faltan las variables MP_ACCESS_TOKEN y MP_WEBHOOK_SECRET: el botón de pago está desactivado.</p>}
      {estado && <p className={`mt-6 rounded-lg border p-3 text-sm font-semibold ${estado === "guardado" ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200" : "border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"}`}>
        {estado === "guardado" ? "Pedido actualizado." : estado === "no-corresponde" ? "Ese cambio no corresponde al estado actual del pedido." : "No pudimos actualizar el pedido."}</p>}

      <nav aria-label="Filtrar pedidos" className="mt-8 flex flex-wrap gap-2">
        {(Object.keys(filters) as Filter[]).map(key => <Link key={key} href={`/admin/pedidos?ver=${key}`} aria-current={key === filter ? "page" : undefined}
          className={`h-9 px-4 ${key === filter ? "pdh-button-primary" : "pdh-button-secondary"}`}>{filters[key]}</Link>)}
      </nav>
      {filter === "activos" && paidToday.length > 0 && <p className="mt-4 text-sm text-muted-foreground">Pagados hoy: <b className="text-foreground">{paidToday.length}</b> · {formatClp(paidToday.reduce((s, o) => s + o.totalClp, 0))}</p>}

      <div className="mt-6 grid gap-4">
        {orders.length ? orders.map(order => (
          <article key={order.id} className={`pdh-panel p-5 sm:p-6 ${order.status === "paid" || order.status === "paid_no_stock" ? "border-copper/45" : ""}`}>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${tone[order.status]}`}>{orderStatusLabels[order.status]}</span>
                  <span className="text-xs text-muted-foreground">{formatChileDate(order.createdAt)}</span>
                </div>
                <h2 className="mt-3 text-2xl">#{order.number} · {order.customerName} · <span className="tabular-nums">{formatClp(order.totalClp)}</span></h2>
                <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <a href={`mailto:${order.customerEmail}`} className="inline-flex items-center gap-1.5 text-link hover:underline"><Mail className="size-3.5" />{order.customerEmail}</a>
                  {order.customerPhone && <a href={`tel:${order.customerPhone}`} className="inline-flex items-center gap-1.5 text-link hover:underline"><Phone className="size-3.5" />{order.customerPhone}</a>}
                  {order.customerRut && <span className="text-muted-foreground">RUT {order.customerRut}</span>}
                </p>
              </div>
              {nextSteps(order).length > 0 && <form action={updateOrderStatusAction} className="flex shrink-0 flex-wrap gap-2">
                <input type="hidden" name="id" value={order.id} /><input type="hidden" name="filter" value={filter} />
                <select name="status" aria-label={`Nuevo estado del pedido ${order.number}`} className="h-9 rounded-lg border border-input bg-background px-3 text-sm font-semibold">
                  {nextSteps(order).map(step => <option key={step.value} value={step.value}>{step.label}</option>)}
                </select>
                <button className="pdh-button-secondary h-9 px-4 text-xs">Actualizar</button>
              </form>}
            </div>
            <ul className="mt-4 grid gap-1 rounded-xl bg-secondary/55 p-4 text-sm">
              {order.items.map(item => <li key={`${item.productId}-${item.name}`} className="flex justify-between gap-3"><span><b>{item.quantity}×</b> {item.name}</span><span className="tabular-nums">{formatClp(item.quantity * item.unitPrice)}</span></li>)}
            </ul>
            <p className="mt-3 flex items-start gap-2 text-sm"><Package className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span><b>{deliveryLabels[order.delivery]}</b>{order.delivery === "envio" && <> · {order.address}, {order.commune}{order.region ? `, ${order.region}` : ""}</>}</span></p>
            {order.notes && <p className="mt-2 text-sm text-muted-foreground">Comentario: {order.notes}</p>}
            {order.adminNote && <p className="mt-2 text-sm text-muted-foreground">Nota interna: {order.adminNote}</p>}
            <p className="mt-3 flex flex-wrap gap-x-4 text-xs text-muted-foreground">
              {order.paymentId && <span>Pago Mercado Pago N° {order.paymentId} ({order.mpStatus})</span>}
              <Link href={`/tienda/pedido/${order.id}`} target="_blank" className="inline-flex items-center gap-1 text-link hover:underline">Ver como cliente <ExternalLink className="size-3" /></Link>
            </p>
          </article>
        )) : (
          <div className="pdh-panel p-8 text-center text-sm text-muted-foreground">No hay pedidos en esta vista.</div>
        )}
      </div>
    </section>
  );
}
