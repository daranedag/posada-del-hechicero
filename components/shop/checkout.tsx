"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { ShoppingCart, ShieldCheck, Store, Trash2, ArrowRight } from "lucide-react";
import { cartKey, clp, contractVersion, maxQuantity, pickupDetails, type Quote, type CartItem } from "@/lib/shop";
import { brand } from "@/lib/brand";
import { clearPurchased, setQuantity, useCart } from "./cart";

type Account = { name: string; email: string };
type QuoteResponse = { quote: Quote; enabled: boolean; account: Account | null };
const attemptKey = "pdh-checkout-attempt";
function attemptFor(signature: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(attemptKey) ?? "null");
    if (saved?.signature === signature && typeof saved.id === "string") return saved.id as string;
    const id = crypto.randomUUID();
    sessionStorage.setItem(attemptKey, JSON.stringify({ id, signature }));
    return id;
  } catch { return crypto.randomUUID(); }
}
function removeAttempt() { try { sessionStorage.removeItem(attemptKey); } catch { /* storage unavailable */ } }

export function CheckoutCart() {
  const items = useCart();
  const router = useRouter();
  const [reply, setReply] = useState<QuoteResponse | null>(null);
  const [loadedKey, setLoadedKey] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [registered, setRegistered] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [acceptedKey, setAcceptedKey] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const pending = useRef(false);
  const attempt = useRef<{signature:string; id:string} | null>(null);
  const itemsKey = JSON.stringify(items);
  const current = loadedKey === itemsKey ? reply : null;
  const reviewKey = JSON.stringify([itemsKey, current?.quote, registered, name, email, phone, refresh]);
  const accepted = acceptedKey === reviewKey;
  const signed = !!current?.account && registered;

  useEffect(() => {
    const controller = new AbortController();
    if (itemsKey === "[]") return;
    const timer = setTimeout(async () => {
      setError("");
      try {
        const res = await fetch("/api/compras/cotizar", { method: "POST", headers: { "Content-Type": "application/json" }, body: itemsKey, signal: controller.signal, cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "No pudimos consultar el carro.");
        if (controller.signal.aborted) return;
        setReply(data);
        setLoadedKey(itemsKey);
        if (data.account) {
          setName(value => value || data.account.name);
          setEmail(value => value || data.account.email);
        }
      } catch (err) {
        if (!controller.signal.aborted) { setReply(null); setLoadedKey(itemsKey); setError(err instanceof Error ? err.message : "No pudimos consultar el carro."); }
      }
    }, 150);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [itemsKey, refresh]);

  async function confirm() {
    if (!current || pending.current || !accepted || current.quote.issues.length || !current.enabled || !confirmed) return;
    pending.current = true; setBusy(true); setError("");
    const signature = JSON.stringify([itemsKey, contractVersion, signed]);
    if (attempt.current?.signature !== signature) attempt.current = { signature, id: attemptFor(signature) };
    try {
      const res = await fetch("/api/compras/confirmar", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
          id: attempt.current.id, items, expectedPrices: current.quote.lines.map(i => i.unitPrice), expectedNames: current.quote.lines.map(i => i.name), expectedTotal: current.quote.total,
          registered: signed, name: signed ? current.account!.name : name, email: signed ? current.account!.email : email, phone,
          version: contractVersion, accepted: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) { setConfirmed(false); setAcceptedKey(""); setLoadedKey(""); setRefresh(v => v+1); }
        throw new Error(data.error ?? "No pudimos confirmar el pedido.");
      }
      clearPurchased(items); removeAttempt(); router.push(`/compras/${data.id}`);
    } catch (err) { setError(err instanceof Error ? err.message : "No pudimos confirmar el pedido. Reintenta."); }
    finally { pending.current = false; setBusy(false); }
  }
  function edit() { setConfirmed(false); setAcceptedKey(""); }
  function changeQuantity(item: CartItem, qty: number) { edit(); setQuantity(item, qty); }

  if (!items.length) return <div className="pdh-panel grid justify-items-center gap-4 p-10 text-center">
    <ShoppingCart className="size-12 text-ornament" /><h2 className="text-2xl">Tu carro está vacío</h2>
    <p className="text-muted-foreground">Explora los catálogos y agrega tus próximos tesoros.</p>
    <Link href="/buscar" className="pdh-button-primary">Explorar tienda</Link><Link href="/compras" className="font-bold text-link hover:underline">Ver mis pedidos</Link>
  </div>;
  return <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.8fr)]">
    <section className="pdh-panel grid gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-2xl">1. Tus productos</h2><button type="button" disabled={busy} className="text-sm font-bold text-link hover:underline" onClick={() => { edit(); setLoadedKey(""); setRefresh(v=>v+1); }}>Actualizar stock y precios</button></div>
      {loadedKey !== itemsKey && <p role="status" className="text-sm text-muted-foreground">Consultando stock y precios vigentes…</p>}
      <ul className="divide-y divide-border">
        {items.map(item => {
          const line = current?.quote.lines.find(i => cartKey(i) === cartKey(item));
          return <li key={cartKey(item)} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div><h3 className="break-words text-base">{line?.name ?? (current ? "Producto no disponible" : "Producto del carro")}</h3>
              <p className="text-sm text-muted-foreground">{line ? `${clp(line.unitPrice)} c/u · ${line.stock} disponibles` : "Revisa la disponibilidad"}</p>
              {line && <strong>{clp(line.unitPrice * item.quantity)}</strong>}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" disabled={busy || item.quantity <= 1} className="pdh-button-secondary h-9 px-3 disabled:opacity-40" aria-label="Disminuir cantidad" onClick={() => changeQuantity(item,item.quantity-1)}>−</button>
              <span className="min-w-5 text-center tabular-nums">{item.quantity}</span>
              <button type="button" disabled={busy || !line || item.quantity >= Math.min(maxQuantity,line.stock)} className="pdh-button-secondary h-9 px-3 disabled:opacity-40" aria-label="Aumentar cantidad" onClick={() => changeQuantity(item,item.quantity+1)}>+</button>
              <button type="button" disabled={busy} className="pdh-button-secondary h-9 px-2" aria-label="Quitar del carro" onClick={() => changeQuantity(item,0)}><Trash2 className="size-4" /></button>
            </div>
          </li>;
        })}
      </ul>
      {current?.quote.issues.map(issue => <p key={issue} role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{issue}</p>)}
      <Link href="/buscar" className="text-sm font-bold text-link hover:underline">← Seguir comprando</Link>
    </section>
    <section className="pdh-panel grid gap-5 p-4 sm:p-6">
      <h2 className="text-2xl">{confirmed ? "3. Confirma tu pedido" : "2. Datos y entrega"}</h2>
      {!current?.enabled && current && <p className="rounded-lg border border-input bg-secondary p-3 text-sm">El pago online aún no está habilitado. Puedes guardar tu carro o consultar por Instagram.</p>}
      {error && <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}
      {!confirmed ? <form className="grid gap-4" onSubmit={e => { e.preventDefault(); setConfirmed(true); setAcceptedKey(""); }}>
        {current?.account ? <fieldset className="grid gap-2"><legend className="mb-1 font-bold">Comprar</legend>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="buyer" checked={registered} onChange={() => { setRegistered(true); edit(); }} /> Con mi cuenta de Mi Posada</label>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="buyer" checked={!registered} onChange={() => { setRegistered(false); edit(); }} /> Como invitado</label>
        </fieldset> : <div className="rounded-lg bg-secondary p-3 text-sm">Compra como invitado o <Link href="/mi-posada/ingresar?next=/carro" className="font-bold text-link underline">ingresa con Google</Link>. No necesitas crear una cuenta.</div>}
        <label className="pdh-label">Nombre completo<input required minLength={2} maxLength={120} className="pdh-input mt-1" autoComplete="name" readOnly={signed} value={signed ? current!.account!.name : name} onChange={e => setName(e.target.value)} /></label>
        <label className="pdh-label">Correo para confirmación<input required type="email" maxLength={150} autoComplete="email" className="pdh-input mt-1" readOnly={signed} value={signed ? current!.account!.email : email} onChange={e=>setEmail(e.target.value)} /></label>
        <label className="pdh-label">Teléfono de contacto<input required type="tel" minLength={7} maxLength={22} autoComplete="tel" className="pdh-input mt-1" value={phone} onChange={e=>setPhone(e.target.value)} /></label>
        <div className="rounded-lg border border-input p-3 text-sm"><Store className="mb-2 size-5 text-ornament" /><strong>Retiro gratuito en tienda</strong><p className="mt-1">{brand.address}</p><p className="mt-1 text-muted-foreground">{pickupDetails} {brand.hours}</p><p className="mt-2 text-muted-foreground">¿Necesitas despacho? <a href={brand.instagramUrl} target="_blank" rel="noreferrer" className="font-bold text-link">Consulta costo y plazo con la tienda.</a></p></div>
        <button type="submit" className="pdh-button-primary w-full disabled:opacity-50" disabled={busy || !current?.enabled || !!current.quote.issues.length}>Revisar pedido <ArrowRight className="size-4" /></button>
      </form> : <div className="grid gap-4">
        <div className="rounded-lg bg-secondary p-3 text-sm"><p className="font-bold">{signed ? current?.account?.name : name}</p><p className="break-all">{signed ? current?.account?.email : email}</p><p>{phone}</p><p className="mt-2 font-bold">Retiro en tienda · {brand.address}</p><p>{pickupDetails}</p></div>
        <button disabled={busy} type="button" className="self-start text-sm font-bold text-link hover:underline" onClick={edit}>Editar datos y volver a revisar</button>
        <label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" className="mt-1 size-4 shrink-0 accent-primary" checked={accepted} disabled={busy} onChange={e=>setAcceptedKey(e.target.checked ? reviewKey : "")} /><span>He leído y acepto los <Link className="font-bold text-link underline" target="_blank" href="/terminos-y-condiciones">Términos y condiciones</Link> y he leído la <Link className="font-bold text-link underline" target="_blank" href="/politica-de-privacidad">Política de privacidad</Link>. Confirmo los productos, cantidades y total de mi compra.</span></label>
        <p className="flex gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-5 shrink-0 text-ornament" /> La tienda verificará el stock. Solo si aprueba el pedido te enviará por correo el enlace de pago de Mercado Pago. No se te cobrará ahora.</p>
        <button type="button" disabled={!accepted || busy || !current?.enabled || !!current.quote.issues.length} onClick={() => void confirm()} className="pdh-button-primary w-full disabled:opacity-50">{busy ? "Enviando…" : "Confirmar y solicitar aprobación"}</button>
      </div>}
      <div className="grid gap-2 border-t border-border pt-4 text-sm">
        <div className="flex justify-between"><span>Productos</span><strong>{current ? clp(current.quote.total) : "—"}</strong></div>
        <div className="flex justify-between"><span>Retiro en tienda</span><strong>$0</strong></div>
        <div className="flex justify-between text-lg font-bold"><span>Total (CLP)</span><span>{current ? clp(current.quote.total) : "—"}</span></div>
        <p className="text-xs text-muted-foreground">Impuestos incluidos. El stock se verifica y reserva únicamente cuando la tienda aprueba tu pedido.</p>
      </div>
      <Link href="/compras" className="text-sm font-bold text-link hover:underline">Ver mis pedidos anteriores</Link>
    </section>
  </div>;
}
