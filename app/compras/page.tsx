import Link from "next/link";
import { listOrders, shopVisitor } from "@/lib/data/shop";
import { clp } from "@/lib/shop";
import { orderStatusView } from "@/lib/order-status";
import { formatChileDate } from "@/lib/dates";
import { ChevronRight, Package } from "lucide-react";

export const metadata = { title: "Mis pedidos", robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export const dynamic = "force-dynamic";
export default async function OrdersPage() {
  const visitor = await shopVisitor();
  const orders = visitor.identity || visitor.guestHash || visitor.recoveredId ? await listOrders(visitor) : [];
  const views = orders.map(order => ({order,state:orderStatusView(order)}));
  const groups = [{ id: "accion", title: "Requieren tu atención" }, { id: "seguimiento", title: "En seguimiento" }, { id: "cerrados", title: "Historial" }] as const;
  return <section className="pdh-container max-w-3xl py-10 sm:py-16">
    <h1 className="text-4xl">Mis pedidos</h1>
    <p className="mt-3 text-sm text-muted-foreground">{visitor.identity ? "Compras de tu cuenta y pedidos de invitado con acceso en este navegador." : "Compras de invitado de este navegador o recuperadas desde el correo del pedido."}</p>
    {!visitor.identity && <Link href="/mi-posada/ingresar?next=/compras" className="mt-3 inline-block font-bold text-link hover:underline">Ingresar para ver pedidos de mi cuenta</Link>}
    {groups.map(group => {const entries = views.filter(entry => entry.state.group === group.id); return entries.length > 0 && <section key={group.id} className="mt-8" aria-labelledby={'pedidos-'+group.id}><h2 id={'pedidos-'+group.id} className="mb-3 text-xl">{group.title} ({entries.length})</h2><ul className="grid gap-3">{entries.map(({ order, state }) => <li key={order.id}><Link href={'/compras/'+order.id} className="pdh-panel flex items-center justify-between gap-3 p-4 hover:border-primary"><div className="min-w-0"><strong>Pedido {order.id.slice(0,8).toUpperCase()}</strong><p className="text-xs text-muted-foreground">{formatChileDate(order.created_at)}</p><p className={'mt-1 text-sm font-semibold '+(group.id === "accion" ? "text-link" : "text-foreground")}>{state.title}</p></div><div className="flex shrink-0 items-center gap-2"><strong className="tabular-nums">{clp(order.total_clp)}</strong><ChevronRight className="size-4" aria-hidden="true" /></div></Link></li>)}</ul></section>; })}
    {!orders.length && <div className="pdh-panel mt-6 grid gap-3 p-6"><Package aria-hidden="true" className="size-8 text-ornament" /><h2 className="text-lg">No encontramos pedidos en esta sesión</h2><p className="text-sm text-muted-foreground">Si compraste como invitado desde otro dispositivo, abre el enlace personal de seguimiento enviado a tu correo. Si no lo tienes, contacta a la tienda indicando tu número de pedido.</p><Link href="/buscar" className="pdh-button-primary justify-self-start">Explorar tienda</Link></div>}
    <Link href="/carro" className="pdh-button-secondary mt-6">Ir a mi carro</Link>
  </section>;
}
