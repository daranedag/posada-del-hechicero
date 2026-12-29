"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useRef } from "react";
import { ShoppingCart, ShieldCheck, Trash2, ArrowRight, ArrowLeft, Check, Package, Loader2 } from "lucide-react";
import { cartKey, clp, checkoutContactSchema, contractVersion, maxQuantity, pickupDetails, type CartItem } from "@/lib/shop";
import Image from "@/components/site-image";
import { brand } from "@/lib/brand";
import { clearPurchased, setQuantity, useCart } from "./cart";

import { useCartQuote } from "./use-cart-quote";
import { DeliveryFields, emptyShipping, type DeliveryMethod, type ShippingErrors } from "./delivery-fields";
import { shippingLines, shippingSchema, shippingTotalLabel } from "@/lib/shipping";
import { cartEstimate } from "@/lib/cart-estimate";
import { CartItemSkeleton, CartLoadingStatus } from "./cart-loading";

const attemptKey = "pdh-checkout-attempt";
function attemptFor() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(attemptKey) ?? "null");
    if (typeof saved?.id === "string") return saved.id as string;
    const id = crypto.randomUUID();
    sessionStorage.setItem(attemptKey, JSON.stringify({ id }));
    return id;
  } catch { return crypto.randomUUID(); }
}
function removeAttempt() { try { sessionStorage.removeItem(attemptKey); } catch { /* storage unavailable */ } }

export function CheckoutCart() {
  const items = useCart();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [registered, setRegistered] = useState(true);
  const [guestName, setName] = useState<string | null>(null);
  const [guestEmail, setEmail] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [method, setMethod] = useState<DeliveryMethod>("pickup");
  const [draft, setDraft] = useState(emptyShipping);
  const [shippingErrors, setShippingErrors] = useState<ShippingErrors>({});
  const [acceptedKey, setAcceptedKey] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [details, setDetails] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<"name" | "email" | "phone", string>>>({});
  const [reviewedKey, setReviewedKey] = useState("");
  const [removed, setRemoved] = useState<{ item: CartItem; name: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pending = useRef(false);
  const attempt = useRef<string | null>(null);
  const [conflictId, setConflictId] = useState<string | null>(null);
  const [attemptUnavailable, setAttemptUnavailable] = useState(false);
  const {current, display, loading, error: quoteError, itemsKey, version, refresh} = useCartQuote(items);
  const estimate = cartEstimate(items, display?.quote);
  const units = items.reduce((sum, item) => sum + item.quantity, 0);
  const previewTotal = current?.quote.total ?? (estimate.complete ? estimate.total : null);
  const name = guestName ?? display?.account?.name ?? "";
  const email = guestEmail ?? display?.account?.email ?? "";
  const reviewKey = JSON.stringify([itemsKey, current?.quote, current?.account, registered, name, email, phone, method, draft, version, contractVersion]);
  const shipping = method === "shipping" ? shippingSchema.safeParse(draft).data ?? null : null;
  const deliveryReady = method === "pickup" || !!shipping;
    const accepted = acceptedKey === reviewKey && reviewedKey === reviewKey;
  const signed = !!display?.account && registered;
  const step = confirmed ? 3 : details ? 2 : 1;
  const validQuote = !!current?.enabled && !current.quote.issues.length && current.quote.lines.length === items.length;
  function goTo(value: number) { setDetails(value >= 2); setConfirmed(value === 3); setAcceptedKey(""); requestAnimationFrame(() => heading.current?.focus()); }

  async function confirm() {
    if (!current || pending.current || conflictId || attemptUnavailable || !accepted || current.quote.issues.length || !current.enabled || !confirmed || !deliveryReady) return;
    pending.current = true; setBusy(true); setError("");
    attempt.current ??= attemptFor();
    try {
      const res = await fetch("/api/compras/confirmar", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
          id: attempt.current, items, expectedPrices: current.quote.lines.map(i => i.unitPrice), expectedNames: current.quote.lines.map(i => i.name), expectedTotal: current.quote.total,
          registered: signed, name: signed ? current.account!.name : name, email: signed ? current.account!.email : email, phone, shipping,
          version: contractVersion, accepted: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (typeof data.existingOrderId === "string") setConflictId(data.existingOrderId);
        if (res.status === 404) setAttemptUnavailable(true);
        if (res.status === 409 || res.status === 503) { goTo(1); refresh(); }
        throw new Error(data.error ?? "No pudimos confirmar el pedido.");
      }
      if (typeof data.id !== "string" || data.id !== attempt.current) throw new Error("No pudimos comprobar la recepción. Reintenta con este mismo pedido.");
      setCompleted(true); clearPurchased(items); removeAttempt(); router.replace(`/compras/${data.id}`);
    } catch (err) { setError(err instanceof Error ? err.message : "No pudimos confirmar el pedido. Reintenta."); }
    finally { pending.current = false; setBusy(false); }
  }
  function edit() { setConfirmed(false); setAcceptedKey(""); }
  function changeQuantity(item: CartItem, qty: number) { edit(); setQuantity(item, qty); }
  const undo = removed && <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary p-3 text-sm"><span>{removed.name} se quitó del carro.</span><button type="button" className="font-bold text-link underline" onClick={() => { setQuantity(removed.item, removed.item.quantity); setRemoved(null); }}>Deshacer</button></div>;

  if (completed) return <p role="status" className="pdh-panel p-6">Pedido recibido. Abriendo el seguimiento.</p>;

  if (!items.length) return <div className="pdh-panel grid justify-items-center gap-4 p-10 text-center">
    <ShoppingCart aria-hidden="true" className="size-12 text-ornament" /><h2 className="text-2xl">Tu carro está vacío</h2>{undo}
    <p className="text-muted-foreground">Explora los catálogos y agrega tus próximos tesoros.</p>
    <Link href="/buscar" className="pdh-button-primary">Explorar tienda</Link><Link href="/compras" className="font-bold text-link hover:underline">Ver mis pedidos</Link>
  </div>;
  return <div className="grid gap-6">
    <ol aria-label="Pasos de compra" className="grid grid-cols-3 gap-2 border-b border-border pb-4 sm:gap-4">{["Carro", "Datos y entrega", "Confirmación"].map((label, i) => <li key={label} aria-current={step === i + 1 ? "step" : undefined} className={`flex min-w-0 flex-col items-center gap-2 text-center text-xs sm:flex-row sm:text-sm ${step === i + 1 ? "font-bold" : "text-muted-foreground"}`}><button type="button" disabled={busy || i + 1 >= step} onClick={() => goTo(i + 1)} className={`grid size-11 shrink-0 place-items-center rounded-full border font-bold ${step === i + 1 ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card"}`} aria-label={`Paso ${i+1}: ${label}`}>{i + 1 < step ? <Check aria-hidden="true" className="size-5" /> : i + 1}</button><span>{label}</span></li>)}</ol>
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.55fr)]">
    <section className="pdh-panel grid gap-4 p-4 sm:p-6">
      <h2 ref={heading} tabIndex={-1} className="scroll-mt-28 text-2xl">{step === 1 ? "Revisa tus productos" : step === 2 ? "Datos y entrega" : "Confirma tu pedido"}</h2>
      {quoteError && <p role="alert" className="text-sm text-destructive">{quoteError} {display && "Los datos visibles corresponden a la última consulta."}</p>}
      {!quoteError && <CartLoadingStatus loading={loading} initial={!estimate.rows.some(row => row.line || row.product)} />}
      {!details && <>
      <div className="flex flex-wrap items-center justify-between gap-2"><button type="button" disabled={busy || loading} className="text-sm font-bold text-link hover:underline" onClick={() => { goTo(1); refresh(); }}>Actualizar stock y precios</button></div>{undo}

      <ul className="divide-y divide-border" aria-busy={loading}>
        {estimate.rows.map(({item, line, product}) => {
          if (!line && !product && loading) return <CartItemSkeleton key={cartKey(item)} />;
          const label = product?.name ?? line?.name ?? "Artículo sin información";
                    return <li key={cartKey(item)} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="flex min-w-0 gap-3"><div className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-secondary">{product?.image ? <Image src={product.image} alt="" fill sizes="64px" className="object-contain p-1" /> : <Package aria-hidden="true" className="size-6 text-muted-foreground" />}</div><div className="min-w-0"><h3 className="break-words text-base">{product?.href ? <Link className="hover:text-link hover:underline" href={product.href}>{label}</Link> : label}</h3>
              <p className="text-sm text-muted-foreground">{line ? `${clp(line.unitPrice)} c/u · ${line.stock} disponibles` : "Revisa la disponibilidad"}</p>
              {line && <strong>{clp(line.unitPrice * item.quantity)}</strong>}
            </div></div>
            <div className="flex items-center gap-2">
              <button type="button" disabled={busy || item.quantity <= 1} className="pdh-button-secondary size-11 p-0 disabled:opacity-40" aria-label={`Disminuir cantidad de ${label}`} onClick={() => changeQuantity(item,item.quantity-1)}>−</button>
              <span className="min-w-5 text-center tabular-nums" aria-live="polite">{item.quantity}</span>
              <button type="button" disabled={busy || !line || item.quantity >= Math.min(maxQuantity,line.stock)} className="pdh-button-secondary size-11 p-0 disabled:opacity-40" aria-label={`Aumentar cantidad de ${label}`} onClick={() => changeQuantity(item,item.quantity+1)}>+</button>
              <button type="button" disabled={busy} className="pdh-button-secondary size-11 p-0" aria-label={`Quitar ${label} del carro`} onClick={() => { setRemoved({item, name: label}); changeQuantity(item,0); }}><Trash2 aria-hidden="true" className="size-4" /></button>
            </div>
            {current && product?.issue && <p role="alert" className="text-sm text-destructive sm:col-span-2">{product.issue}{line && line.stock < item.quantity && <button type="button" className="ml-2 font-bold underline" onClick={() => changeQuantity(item,line.stock)}>Ajustar a {line.stock}</button>}</p>}
          </li>;
        })}
      </ul>
      {current?.quote.issues.length ? <p role="status" className="text-sm text-destructive">Corrige los problemas del carro antes de continuar. {current.quote.issues.filter(issue => issue.startsWith("El total")).join(" ")}</p> : null}
      {previewTotal !== null && <p className="flex justify-between border-t border-border pt-3 font-bold lg:hidden"><span>{current?.quote.issues.length ? "Total parcial" : current ? "Total (CLP)" : "Total estimado"}</span><span className="tabular-nums">{clp(previewTotal)}</span></p>}
      <button type="button" disabled={!validQuote || busy || !!conflictId || attemptUnavailable} className="pdh-button-primary disabled:opacity-50" onClick={() => goTo(2)}>Continuar a datos y entrega <ArrowRight aria-hidden="true" className="size-4" /></button>
      <Link href="/buscar" className="text-sm font-bold text-link hover:underline">← Seguir comprando</Link>
      </>}
      {!current?.enabled && current && <p role="status" className="rounded-lg border border-input bg-secondary p-3 text-sm">Las compras online no están disponibles en este momento. Puedes guardar tu carro o consultar por Instagram.</p>}
      {error && <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}
      {(conflictId || attemptUnavailable) && <div className="grid gap-2 rounded-lg border border-input p-3 text-sm">
        {attemptUnavailable && <p>No pudimos recuperar el intento con esta sesión. Revisa tus pedidos o vuelve a la cuenta anterior antes de iniciar otro.</p>}
        <Link href={conflictId ? `/compras/${conflictId}` : "/compras"} className="pdh-button-primary">Revisar pedido anterior</Link>
        <button type="button" className="pdh-button-secondary" onClick={() => {
          if (!window.confirm("El pedido anterior seguirá existiendo. ¿Quieres iniciar un pedido independiente?")) return;
          removeAttempt(); attempt.current = null; setConflictId(null); setAttemptUnavailable(false); setError(""); edit();
        }}>Iniciar otro pedido</button>
      </div>}
      {details && (!confirmed ? <form noValidate className="grid gap-4" onSubmit={e => { e.preventDefault(); if (!validQuote) return; const result = checkoutContactSchema.safeParse({name: signed ? current!.account!.name : name, email: signed ? current!.account!.email : email, phone}); const delivery = method === "shipping" ? shippingSchema.safeParse(draft) : null; if (!result.success || delivery?.success === false) { const fields = result.error?.flatten().fieldErrors ?? {}; const shippingFields = delivery?.error?.flatten().fieldErrors ?? {}; setFieldErrors({name:fields.name?.[0], email:fields.email?.[0], phone:fields.phone?.[0]}); setShippingErrors({region:shippingFields.region?.[0], comuna:shippingFields.comuna?.[0], address:shippingFields.address?.[0], rut:shippingFields.rut?.[0]}); const first = (["name", "email", "phone"] as const).find(field => fields[field]?.length) ?? (["region", "comuna", "address", "rut"] as const).find(field => shippingFields[field]?.length); if (first) document.getElementById(`checkout-${first}`)?.focus(); return; } setFieldErrors({}); setShippingErrors({}); setReviewedKey(reviewKey); goTo(3); }}>
        {display?.account ? <fieldset className="grid gap-2"><legend className="mb-1 font-bold">Comprar</legend>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="buyer" checked={registered} onChange={() => { setRegistered(true); edit(); }} /> Con mi cuenta de Mi Posada</label>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="buyer" checked={!registered} onChange={() => { setRegistered(false); edit(); }} /> Como invitado</label>
        </fieldset> : <div className="rounded-lg bg-secondary p-3 text-sm">Compra como invitado o <Link href="/mi-posada/ingresar?next=/carro" className="font-bold text-link underline">ingresa con Google</Link>. No necesitas crear una cuenta.</div>}
        {([{field:"name",label:"Nombre completo",type:"text",autoComplete:"name",max:120,value:signed ? display!.account!.name : name,set:setName}, {field:"email",label:"Correo para confirmación",type:"email",autoComplete:"email",max:150,value:signed ? display!.account!.email : email,set:setEmail}, {field:"phone",label:"Teléfono de contacto",type:"tel",autoComplete:"tel",max:22,value:phone,set:setPhone}] as const).map(input => <div key={input.field} className="grid gap-1"><label htmlFor={`checkout-${input.field}`} className="pdh-label">{input.label}</label><input id={`checkout-${input.field}`} name={input.field} type={input.type} required maxLength={input.max} autoComplete={input.autoComplete} spellCheck={input.field !== "email"} readOnly={signed && input.field !== "phone"} className="pdh-input" value={input.value} aria-invalid={!!fieldErrors[input.field]} aria-describedby={fieldErrors[input.field] ? `checkout-error-${input.field}` : undefined} onChange={e=>{input.set(e.target.value);setFieldErrors(previous=>({...previous,[input.field]:undefined}));}} />{fieldErrors[input.field] && <p id={`checkout-error-${input.field}`} className="text-sm text-destructive">{fieldErrors[input.field]}</p>}</div>)}
        <DeliveryFields method={method} onMethod={value => { setMethod(value); edit(); }} value={draft} errors={shippingErrors} onChange={value => { setDraft(value); setShippingErrors({}); edit(); }} />
        <button type="submit" className="pdh-button-primary w-full disabled:opacity-50" disabled={busy || !!conflictId || attemptUnavailable || !validQuote}>Revisar pedido <ArrowRight className="size-4" /></button>
        {previewTotal !== null && <p className="text-sm font-semibold lg:hidden">Total estimado: {clp(previewTotal)}</p>}
        <button type="button" className="pdh-button-secondary" onClick={() => goTo(1)}><ArrowLeft aria-hidden="true" className="size-4" /> Volver al carro</button>
      </form> : <div className="grid gap-4">
        {reviewedKey !== reviewKey && <p role="alert" className="text-sm text-destructive">Cambió la información del pedido. Vuelve a revisar los datos antes de confirmar.</p>}
        <div className="rounded-lg border border-input p-4 text-sm"><div className="flex justify-between gap-2"><h3 className="font-bold">Productos</h3><button type="button" disabled={busy} className="text-link underline" onClick={() => goTo(1)}>Editar</button></div><ul className="divide-y divide-border">{estimate.rows.flatMap(({item, line}) => line ? [ <li key={cartKey(line)} className="flex justify-between gap-3 py-2"><span className="min-w-0 break-words">{item.quantity} × {line.name}</span><strong className="shrink-0 tabular-nums">{clp(line.unitPrice * item.quantity)}</strong></li>] : [])}</ul></div>
        <div className="rounded-lg bg-secondary p-3 text-sm"><p className="font-bold">{signed ? display?.account?.name : name}</p><p className="break-all">{signed ? display?.account?.email : email}</p><p>{phone}</p>{shipping ? <><p>RUT {shipping.rut}</p>{shippingLines(shipping).map((line, i) => <p key={line} className={i < 2 ? "mt-2 font-bold" : "mt-2"}>{line}</p>)}</> : <><p className="mt-2 font-bold">Retiro en tienda · {brand.address}</p><p>{pickupDetails}</p></>}</div>
        <button disabled={busy} type="button" className="self-start text-sm font-bold text-link hover:underline" onClick={edit}>Editar datos y volver a revisar</button>
        {shipping && <p className="flex justify-between text-sm"><span>Envío</span><strong>{shippingTotalLabel} · no incluido</strong></p>}
        <label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" className="mt-1 size-5 shrink-0 accent-primary" checked={accepted} disabled={busy || reviewedKey !== reviewKey} onChange={e=>setAcceptedKey(e.target.checked ? reviewKey : "")} /><span>He leído y acepto los <Link className="font-bold text-link underline" target="_blank" href="/terminos-y-condiciones">Términos y condiciones</Link> y he leído la <Link className="font-bold text-link underline" target="_blank" href="/politica-de-privacidad">Política de privacidad</Link>. Confirmo los productos, cantidades y total de mi compra{shipping ? ", y que pagaré el envío al courier" : ""}.</span></label>
        <p className="flex justify-between border-t border-border pt-3 text-lg font-bold"><span>{current ? "Total (CLP)" : "Total estimado"}</span><span className="tabular-nums">{previewTotal !== null ? clp(previewTotal) : "—"}</span></p>
        <p className="flex gap-2 rounded-lg bg-secondary p-3 text-sm"><ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-ornament" /> La tienda verificará el stock. Solo si aprueba el pedido te enviará por correo el enlace de pago de Mercado Pago. No se te cobrará ahora.</p>
        <button type="button" disabled={!accepted || busy || !!conflictId || attemptUnavailable || !validQuote || completed} onClick={() => void confirm()} className="pdh-button-primary w-full disabled:opacity-50">{busy ? <><Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" /> Enviando solicitud.</> : "Solicitar aprobación del pedido"}</button>
      </div>)}
    </section>
    <aside className="pdh-panel grid gap-4 p-4 sm:p-6 lg:sticky lg:top-28" aria-label="Resumen del pedido">
      <h2 className="text-xl">Resumen del pedido</h2><p className="text-sm text-muted-foreground">{units} {units === 1 ? "unidad" : "unidades"}</p>
      <div className="grid gap-2 border-t border-border pt-4 text-sm">
        <div className="flex justify-between"><span>Productos</span><strong>{previewTotal !== null ? clp(previewTotal) : "—"}</strong></div>
        <div className="flex justify-between gap-3"><span>{step === 1 ? "Entrega" : method === "shipping" ? "Envío" : "Retiro en tienda"}</span><strong className="text-right">{step === 1 ? "Retiro gratis o envío por pagar" : method === "shipping" ? shippingTotalLabel : "$0"}</strong></div>
        <div className="flex justify-between text-lg font-bold"><span>{current ? "Total (CLP)" : "Total estimado"}</span><span>{previewTotal !== null ? clp(previewTotal) : "—"}</span></div>
        <p className="text-xs text-muted-foreground">Impuestos incluidos.{step > 1 && method === "shipping" && " El envío no está incluido: lo pagas al courier al recibir."} El stock se verifica y reserva únicamente cuando la tienda aprueba tu pedido.</p>
      </div>{current?.quote.issues.length ? <p className="text-sm text-destructive">Total parcial: hay productos que requieren revisión.</p> : null}
      <Link href="/compras" className="text-sm font-bold text-link hover:underline">Ver mis pedidos anteriores</Link>
    </aside></div>
  </div>;
}
