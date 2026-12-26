import { CheckoutCart } from "@/components/shop/checkout";

export const metadata = { title: "Carro de compras", robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export default function CartPage() {
  return <section className="pdh-container py-10 sm:py-14">
    <p className="pdh-kicker">Tu próxima aventura</p>
    <h1 className="mb-3 mt-3 text-4xl sm:text-5xl">Carro de compras</h1>
    <p className="mb-8 max-w-2xl text-sm text-muted-foreground">Revisa tus productos, cantidades y datos antes de confirmar. La tienda aprobará el pedido y te enviará el enlace de pago por correo.</p>
    <CheckoutCart />
  </section>;
}
