import type { Metadata } from "next";
import { CheckoutForm } from "@/components/shop-cart";

export const metadata: Metadata = { title: "Carrito y pago", robots: { index: false, follow: true } };

export default function CartPage() {
  return (
    <section className="pdh-container py-10 sm:py-14">
      <div className="pdh-heading-rule mb-8">
        <p className="pdh-kicker">Tienda online</p>
        <h1 className="mt-3 pdh-display-lg">Carrito y pago</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Pagas en Mercado Pago con tarjeta de débito, crédito o saldo, y recibes la confirmación por correo.</p>
      </div>
      <CheckoutForm termsHref="/terminos-y-condiciones" />
    </section>
  );
}
