"use client";

import { Check, Loader2, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { addToCart, cartCount, cartTotal, parseCart, reservationMinutes, setCartQuantity, type CartItem } from "@/lib/shop";

const storageKey = "pdh-carrito";
const clp = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });
const empty: CartItem[] = [];

/* Carrito en el navegador, sincronizado entre pestañas. Si el almacenamiento falla, vive en memoria. */
let cache: CartItem[] = empty;
let cachedRaw: string | null | undefined;
const listeners = new Set<() => void>();
function read() {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw !== cachedRaw) { cachedRaw = raw; cache = parseCart(raw); }
  } catch { /* memoria */ }
  return cache;
}
function write(next: CartItem[]) {
  cache = next;
  try { cachedRaw = JSON.stringify(next); window.localStorage.setItem(storageKey, cachedRaw); } catch { /* memoria */ }
  listeners.forEach(listener => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === storageKey) listener(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}
export function useCart() {
  const items = useSyncExternalStore(subscribe, read, () => empty);
  return {
    items,
    add: (item: Omit<CartItem, "quantity">, quantity = 1) => write(addToCart(read(), item, quantity)),
    setQuantity: (id: string, quantity: number) => write(setCartQuantity(read(), id, quantity)),
    clear: () => write([]),
  };
}

export function AddToCartButton({ product, className = "" }: { product: Omit<CartItem, "quantity">; className?: string }) {
  const { items, add } = useCart();
  const inCart = items.find(item => item.id === product.id);
  const full = !!inCart && inCart.quantity >= product.max;
  const [added, setAdded] = useState(false);
  useEffect(() => { if (!added) return; const t = setTimeout(() => setAdded(false), 1800); return () => clearTimeout(t); }, [added]);
  return (
    <button type="button" disabled={full} onClick={() => { add(product); setAdded(true); }}
      className={`pdh-button-primary disabled:opacity-60 ${className}`}>
      {added ? <Check className="size-4 shrink-0" aria-hidden="true" /> : <ShoppingBag className="size-4 shrink-0" aria-hidden="true" />}
      {full ? "Agregaste todo el stock" : added ? "Agregado al carrito" : inCart ? `Agregar otro (${inCart.quantity} en el carrito)` : "Agregar al carrito"}
    </button>
  );
}

export function CartLines({ compact = false }: { compact?: boolean }) {
  const { items, setQuantity } = useCart();
  if (!items.length) return <p className="text-sm leading-6 text-muted-foreground">Tu carrito está vacío. Usa «Agregar al carrito» en los productos con stock.</p>;
  return (
    <ul className="grid gap-2">
      {items.map(item => (
        <li key={item.id} className="grid gap-2 rounded-lg border border-border bg-card p-3">
          <div className="flex items-start justify-between gap-3">
            <Link href={item.href} className="min-w-0 break-words text-sm font-bold hover:text-link hover:underline">{item.name}</Link>
            <span className="shrink-0 text-sm font-bold tabular-nums">{clp.format(item.price * item.quantity)}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1" role="group" aria-label={`Cantidad de ${item.name}`}>
              <button type="button" aria-label="Quitar uno" onClick={() => setQuantity(item.id, item.quantity - 1)}
                className="grid size-9 place-items-center rounded-md border border-input hover:bg-secondary"><Minus className="size-4" aria-hidden="true" /></button>
              <span className="w-8 text-center text-sm font-bold tabular-nums" aria-live="polite">{item.quantity}</span>
              <button type="button" aria-label="Agregar uno" disabled={item.quantity >= item.max} onClick={() => setQuantity(item.id, item.quantity + 1)}
                className="grid size-9 place-items-center rounded-md border border-input hover:bg-secondary disabled:opacity-40"><Plus className="size-4" aria-hidden="true" /></button>
              {!compact && <span className="ml-2 text-xs text-muted-foreground">{clp.format(item.price)} c/u</span>}
            </div>
            <button type="button" aria-label={`Quitar ${item.name} del carrito`} onClick={() => setQuantity(item.id, 0)}
              className="grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"><Trash2 className="size-4" aria-hidden="true" /></button>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ShopCartButton() {
  const { items } = useCart();
  const [open, setOpen] = useState(false);
  const count = cartCount(items);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger aria-label={count ? `Carrito, ${count} ${count === 1 ? "producto" : "productos"}` : "Carrito"}
        className="relative grid size-10 place-items-center rounded-md border border-input bg-card text-foreground hover:bg-secondary">
        <ShoppingBag className="size-5" aria-hidden="true" />
        {count > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-brand-plum px-1 text-[0.68rem] font-bold leading-5 text-white">{count}</span>}
      </SheetTrigger>
      <SheetContent className="flex w-[92%] flex-col overflow-y-auto border-l-foreground/10 bg-background sm:max-w-md">
        <SheetHeader className="border-b border-foreground/10 p-6 text-left">
          <SheetTitle className="font-display text-2xl uppercase">Carrito</SheetTitle>
          <SheetDescription>Paga online con Mercado Pago y retira en la tienda o recibe por envío.</SheetDescription>
        </SheetHeader>
        <div className="grid gap-5 p-6">
          <CartLines compact />
          {items.length > 0 && <>
            <p className="flex justify-between text-lg font-bold"><span>Total</span><span className="tabular-nums">{clp.format(cartTotal(items))}</span></p>
            <Link href="/tienda/carrito" onClick={() => setOpen(false)} className="pdh-button-primary h-11">Continuar al pago</Link>
          </>}
        </div>
      </SheetContent>
    </Sheet>
  );
}

const field = "h-11 w-full rounded-lg border border-input bg-background px-3 text-base";

export function CheckoutForm({ termsHref }: { termsHref: string }) {
  const { items } = useCart();
  const [delivery, setDelivery] = useState<"retiro" | "envio">("retiro");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!items.length || busy) return;
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    setBusy(true); setError(null);
    try {
      const response = await fetch("/api/tienda/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map(item => ({ productId: item.id, quantity: item.quantity })),
          customer: {
            name: value("name"), email: value("email"), phone: value("phone"), rut: value("rut"), delivery,
            address: value("address"), commune: value("commune"), region: value("region"), notes: value("notes"),
            acceptTerms: data.get("terms") === "on",
          },
        }),
      });
      const result = await response.json().catch(() => ({})) as { url?: string; error?: string };
      if (!response.ok || !result.url) throw new Error(result.error ?? "No pudimos iniciar el pago.");
      window.location.assign(result.url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No pudimos iniciar el pago.");
      setBusy(false);
    }
  }

  if (!items.length) return <div className="pdh-panel p-6"><CartLines /><Link href="/juegos-de-mesa" className="mt-5 inline-flex font-bold text-link hover:underline">Ver juegos de mesa</Link></div>;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
      <div className="pdh-panel grid gap-5 p-5 sm:p-6 lg:sticky lg:top-28">
        <h2 className="text-xl">Tu compra</h2>
        <CartLines />
        <p className="flex justify-between border-t border-border pt-4 text-xl font-bold"><span>Total</span><span className="tabular-nums">{clp.format(cartTotal(items))}</span></p>
        <p className="text-xs leading-5 text-muted-foreground">El total se confirma con los precios y el stock de la tienda al pagar. Reservamos los productos por {reservationMinutes} minutos mientras completas el pago.</p>
      </div>
      <form onSubmit={submit} className="pdh-panel grid gap-4 p-5 sm:p-6">
        <h2 className="text-xl">Tus datos</h2>
        <label className="grid gap-1.5 text-sm font-bold">Nombre y apellido<input name="name" required minLength={2} maxLength={120} autoComplete="name" className={field} /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-bold">Correo<input name="email" type="email" required maxLength={200} autoComplete="email" className={field} /></label>
          <label className="grid gap-1.5 text-sm font-bold">Teléfono<input name="phone" type="tel" required minLength={8} maxLength={40} autoComplete="tel" className={field} /></label>
        </div>
        <label className="grid gap-1.5 text-sm font-bold">RUT <span className="font-normal text-muted-foreground">(opcional, si necesitas boleta a tu nombre)</span><input name="rut" maxLength={20} className={field} /></label>
        <fieldset className="grid gap-2">
          <legend className="mb-1.5 text-sm font-bold">Entrega</legend>
          {(["retiro", "envio"] as const).map(option => (
            <label key={option} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${delivery === option ? "border-primary bg-secondary/60" : "border-input"}`}>
              <input type="radio" name="delivery" value={option} checked={delivery === option} onChange={() => setDelivery(option)} className="mt-1 size-4" />
              <span><b>{option === "retiro" ? "Retiro en la tienda" : "Envío a domicilio"}</b><br />
                <span className="text-muted-foreground">{option === "retiro" ? "Aníbal Pinto 1843, Local 3, Valdivia. Sin costo." : "Por Starken o Chilexpress. El envío se paga al recibir."}</span></span>
            </label>
          ))}
        </fieldset>
        {delivery === "envio" && <div className="grid gap-4">
          <label className="grid gap-1.5 text-sm font-bold">Dirección<input name="address" required maxLength={300} autoComplete="street-address" className={field} /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-bold">Comuna<input name="commune" required maxLength={80} autoComplete="address-level2" className={field} /></label>
            <label className="grid gap-1.5 text-sm font-bold">Región<input name="region" maxLength={80} autoComplete="address-level1" className={field} /></label>
          </div>
        </div>}
        <label className="grid gap-1.5 text-sm font-bold">Comentarios <span className="font-normal text-muted-foreground">(opcional)</span><textarea name="notes" maxLength={500} rows={2} className="w-full rounded-lg border border-input bg-background p-3 text-base" /></label>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="terms" required className="mt-1 size-4" />
          <span>Acepto los <Link href={termsHref} target="_blank" className="font-bold text-link hover:underline">términos y condiciones</Link> de la tienda.</span></label>
        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-900 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">{error}</p>}
        <button disabled={busy} className="pdh-button-primary h-12 text-base disabled:opacity-60">
          {busy ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : null}{busy ? "Conectando con Mercado Pago…" : `Pagar ${clp.format(cartTotal(items))} con Mercado Pago`}
        </button>
      </form>
    </div>
  );
}

/** Vacía el carrito cuando el pedido quedó pagado. */
export function ClearCartOnPaid() {
  const { clear } = useCart();
  useEffect(() => { clear(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
