import Link from "next/link";
import { listOrders, shopVisitor } from "@/lib/data/shop";
import { clp, orderLabels } from "@/lib/shop";
import { formatChileDate } from "@/lib/dates";

export const metadata = { title: "Mis pedidos", robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export const dynamic = "force-dynamic";
export default async function OrdersPage() {
  const visitor = await shopVisitor();
  const orders = visitor.identity || visitor.guestHash ? await listOrders(visitor) : [];
  return <section className="pdh-container max-w-3xl py-10 sm:py-16">
    <p className="pdh-kicker">La tienda</p><h1 className="mt-3 text-4xl">Mis pedidos</h1>
    <p className="mt-3 text-sm text-muted-foreground">{visitor.identity ? "Compras de tu cuenta y pedidos de invitado de este navegador." : "Compras como invitado realizadas desde este navegador."}</p>
    {!visitor.identity && <Link href="/mi-posada/ingresar?next=/compras" className="mt-3 inline-block font-bold text-link hover:underline">Ingresar para ver pedidos de mi cuenta</Link>}
    <ul className="mt-7 grid gap-3">
      {orders.map(order => <li key={order.id}><Link href={`/compras/${order.id}`} className="pdh-panel flex flex-wrap items-center justify-between gap-3 p-4 hover:border-primary">
        <div><strong>Pedido {order.id.slice(0,8).toUpperCase()}</strong><p className="text-xs text-muted-foreground">{formatChileDate(order.created_at)}</p><p className="text-sm">{order.fulfilled_at ? "Entregado" : orderLabels[order.status]}</p></div>
        <strong>{clp(order.total_clp)} →</strong>
      </Link></li>)}
    </ul>
    {!orders.length && <p className="mt-6">No tienes pedidos en este momento.</p>}
    <Link href="/carro" className="pdh-button-secondary mt-6">Ir a mi carro</Link>
  </section>;
}
