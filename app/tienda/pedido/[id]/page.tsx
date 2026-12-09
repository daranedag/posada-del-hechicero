import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock, CreditCard, Store, Truck, XCircle } from "lucide-react";
import { ClearCartOnPaid } from "@/components/shop-cart";
import { brand } from "@/lib/brand";
import { applyPayment, getOrder } from "@/lib/data/shop";
import { formatChileDate } from "@/lib/dates";
import { checkoutUrl, getPayment } from "@/lib/mercadopago";
import { deliveryLabels, orderStatusLabels } from "@/lib/shop";
import { formatClp } from "@/lib/store-showcase";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Estado de tu pedido", robots: { index: false, follow: false } };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ payment_id?: string; collection_id?: string }> };

export default async function OrderPage({ params, searchParams }: Props) {
  const { id } = await params;
  const query = await searchParams;
  let order = await getOrder(id);
  if (!order) notFound();

  // Al volver desde Mercado Pago se confirma el pago contra su API (por si el webhook aún no llega).
  const paymentId = query.payment_id ?? query.collection_id;
  if (paymentId && /^\d{1,20}$/.test(paymentId) && ["pending", "expired", "cancelled"].includes(order.status)) {
    try {
      const payment = await getPayment(paymentId);
      if (payment.external_reference === order.id && payment.currency_id === "CLP") {
        await applyPayment(order.id, String(payment.id), payment.status, payment.transaction_amount);
        order = (await getOrder(id)) ?? order;
      }
    } catch {
      // El webhook lo confirmará igual; la página muestra el último estado conocido.
    }
  }

  const paid = ["paid", "preparing", "ready", "shipped", "delivered"].includes(order.status);
  const pendingOpen = order.status === "pending" && new Date(order.expiresAt) > new Date() && order.preferenceId;
  const failed = ["expired", "cancelled"].includes(order.status);
  const Icon = paid ? CheckCircle2 : failed ? XCircle : Clock;
  const firstName = order.customerName.split(" ")[0];

  return (
    <section className="pdh-container max-w-3xl py-10 sm:py-14">
      {paid && <ClearCartOnPaid />}
      <div className="pdh-panel p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <Icon className={`mt-1 size-9 shrink-0 ${paid ? "text-emerald-600" : failed ? "text-red-600" : "text-amber-600"}`} aria-hidden="true" />
          <div>
            <p className="pdh-kicker">Pedido #{order.number}</p>
            <h1 className="mt-3 text-4xl leading-tight">
              {paid ? `¡Gracias, ${firstName}! Tu pago está confirmado.` : failed ? "Este pedido no se completó." :
                order.status === "paid_no_stock" ? "Recibimos tu pago" : "Tu pedido está esperando el pago."}
            </h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Estado: <b className="text-foreground">{orderStatusLabels[order.status]}</b> · {formatChileDate(order.createdAt)}
            </p>
          </div>
        </div>

        {order.status === "paid_no_stock" && <p className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
          Tu pago llegó después de que venciera la reserva y uno de los productos se agotó. Te vamos a contactar para ofrecerte una alternativa o devolver el dinero.</p>}
        {failed && <p className="mt-6 text-sm leading-6 text-muted-foreground">
          {order.status === "expired" ? "El plazo para pagar venció y liberamos los productos." : "El pago no se realizó y liberamos los productos."} Si quieres, vuelve a la tienda y arma tu compra otra vez.</p>}
        {pendingOpen && <div className="mt-6 grid gap-3 sm:flex sm:items-center">
          <a href={checkoutUrl(order.preferenceId!)} className="pdh-button-primary h-11 px-5"><CreditCard className="size-4" aria-hidden="true" /> Pagar con Mercado Pago</a>
          <p className="text-sm text-muted-foreground">Reservamos tus productos hasta las {new Date(order.expiresAt).toLocaleTimeString("es-CL", { timeZone: "America/Santiago", hour: "2-digit", minute: "2-digit" })}.</p>
        </div>}

        <ul className="mt-8 divide-y divide-border border-y border-border">
          {order.items.map(item => <li key={`${item.productId}-${item.name}`} className="flex justify-between gap-4 py-3 text-sm">
            <span><b>{item.quantity}×</b> {item.name}</span>
            <span className="shrink-0 tabular-nums">{formatClp(item.unitPrice * item.quantity)}</span>
          </li>)}
        </ul>
        <p className="mt-4 flex justify-between text-lg font-bold"><span>Total</span><span className="tabular-nums">{formatClp(order.totalClp)}</span></p>

        <div className="mt-8 rounded-xl bg-secondary/60 p-5 text-sm leading-6">
          <p className="flex items-center gap-2 font-bold">{order.delivery === "retiro" ? <Store className="size-4" aria-hidden="true" /> : <Truck className="size-4" aria-hidden="true" />}{deliveryLabels[order.delivery]}</p>
          {order.delivery === "retiro" ? <p className="mt-2 text-muted-foreground">
            {paid ? "Te avisaremos cuando esté listo. " : ""}Retira en {brand.address}. {brand.hours}. Trae tu número de pedido.</p>
            : <p className="mt-2 text-muted-foreground">Enviaremos a {order.address}, {order.commune}{order.region ? `, ${order.region}` : ""}. El costo del envío se paga al recibir.</p>}
        </div>
        <p className="mt-6 text-sm text-muted-foreground">¿Dudas? Escríbenos por Instagram indicando el pedido #{order.number}. <Link href="/" className="font-bold text-link hover:underline">Volver a la tienda</Link></p>
      </div>
    </section>
  );
}
