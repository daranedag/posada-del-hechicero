"use client";

import { ShoppingCart, Check, Minus, Plus, Trash2, Package } from "lucide-react";
import Image from "@/components/site-image";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cartKey, clp, maxCartItems, maxQuantity, parseCart, type CartItem } from "@/lib/shop";
import { HeaderTooltip, headerIconButton } from "@/components/header-tooltip";

import { useCartQuote } from "./use-cart-quote";
import { cartEstimate } from "@/lib/cart-estimate";
import { CartItemSkeleton, CartLoadingStatus } from "./cart-loading";

const key = "pdh-shopping-cart-v1";
const empty: CartItem[] = [];
const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined, cached: CartItem[] = empty, memoryOnly = false;
function read() {
  if (!memoryOnly) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== cachedRaw) { cachedRaw = raw; cached = parseCart(raw); }
    } catch { memoryOnly = true; }
  }
  return cached;
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  const storage = (event: StorageEvent) => { if (event.key === key || event.key === null) listener(); };
  window.addEventListener("storage", storage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", storage); };
}
function update(change: (items: CartItem[]) => CartItem[]) {
  cached = change(read());
  if (!memoryOnly) {
    try { cachedRaw = JSON.stringify(cached); window.localStorage.setItem(key, cachedRaw); }
    catch { memoryOnly = true; }
  }
  listeners.forEach(listener => listener());
}
export function useCart() {
  return useSyncExternalStore(subscribe, read, () => empty);
}
export function setQuantity(item: CartItem, quantity: number) {
  update(items => {
    const existing = items.some(i => cartKey(i) === cartKey(item));
    if (quantity <= 0) return items.filter(i => cartKey(i) !== cartKey(item));
    if (existing) return items.map(i => cartKey(i) === cartKey(item) ? { ...i, quantity: Math.min(maxQuantity, quantity) } : i);
    return items.length < maxCartItems ? [...items, { ...item, quantity: Math.min(maxQuantity, quantity) }] : items;
  });
}
export function clearPurchased(items: CartItem[]) {
  update(current => current.flatMap(item => {
    const bought = items.find(i => cartKey(i) === cartKey(item));
    const qty = item.quantity - (bought?.quantity ?? 0);
    return qty > 0 ? [{ ...item, quantity: qty }] : [];
  }));
}
export function AddToCartButton({ item, stock, className = "", selectQuantity = false }: { item: Pick<CartItem,"type"|"id">; stock: number; className?: string; selectQuantity?: boolean }) {
  const items = useCart();
  const quantity = items.find(i => cartKey(i) === cartKey(item))?.quantity ?? 0;
  const full = quantity >= Math.min(maxQuantity, stock) || (!quantity && items.length >= maxCartItems);
  const [requested, setRequested] = useState(1);
  const remaining = Math.max(0, Math.min(maxQuantity, stock) - quantity);
  const amount = Math.max(1, Math.min(requested, remaining));
  return <div className={`grid gap-2 ${className}`}>
    {selectQuantity && !full && <label className="flex items-center gap-3 text-sm font-semibold">Cantidad <input className="pdh-input w-24" type="number" min={1} max={remaining} value={amount} onChange={e => setRequested(Math.max(1, Math.trunc(Number(e.target.value)) || 1))} /></label>}
    <button type="button" className="pdh-button-primary w-full px-2 text-xs sm:text-sm disabled:opacity-60" disabled={full}
    onClick={() => { setQuantity({ ...item, quantity: 1 }, quantity + (selectQuantity ? amount : 1)); setRequested(1); }}>
    {quantity ? <Check className="size-4 shrink-0" /> : <ShoppingCart className="size-4 shrink-0" />}
    {quantity ? `En el carro (${quantity})${full ? "" : " · Agregar"}` : full ? "Carro lleno" : "Agregar al carro"}
  </button><span className="sr-only" role="status">{quantity} unidades en el carro</span></div>;
}
export function ShoppingCartButton() {
  const items = useCart(), count = items.reduce((sum,item) => sum + item.quantity, 0);
  const [open, setOpen] = useState(false);
  return <Sheet open={open} onOpenChange={setOpen}>
    <HeaderTooltip label="Ver carro de compras" disabled={open}><SheetTrigger aria-label={`Carro de compras (${count} unidades)`}
      className={headerIconButton}>
      <ShoppingCart className="size-5" aria-hidden="true" />{count > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 rounded-full bg-brand-plum px-1.5 text-[0.68rem] font-bold leading-5 text-white">{count}</span>}
    </SheetTrigger></HeaderTooltip>
    <SheetContent className="w-[92%] overflow-y-auto border-l-foreground/10 bg-background sm:max-w-md">
      <SheetHeader className="border-b border-border p-6 pr-12 text-left">
        <SheetTitle className="font-display text-2xl uppercase">Carro de compras</SheetTitle>
        <SheetDescription>Revisa tus productos antes de solicitar la aprobación de la tienda. No se te cobrará todavía.</SheetDescription>
      </SheetHeader>
      {open && <CartPreview items={items} close={() => setOpen(false)} />}
    </SheetContent>
  </Sheet>;
}

function CartPreview({ items, close }: { items: CartItem[]; close: () => void }) {
  const { current, display, loading, error, refresh } = useCartQuote(items, true);
  const [removed, setRemoved] = useState<CartItem | null>(null);
  const quote = current?.quote;
  const estimate = cartEstimate(items, display?.quote);
    return <div className="grid gap-4 p-6 pt-0">
    {removed && <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary p-3 text-sm">Producto quitado.<button type="button" className="font-bold text-link underline" onClick={() => { setQuantity(removed,removed.quantity);setRemoved(null); }}>Deshacer</button></div>}
    {!items.length ? <p className="text-sm text-muted-foreground">Tu carro está vacío. Agrega productos desde los catálogos.</p> : <>
      {!error && <CartLoadingStatus loading={loading} initial={!estimate.rows.some(row => row.line || row.product)} />}
      {error && <p role="alert" className="text-sm text-destructive">{error} {display && "Los datos visibles corresponden a la última consulta."}</p>}
      <ul className="grid gap-3" aria-busy={loading}>
        {estimate.rows.map(({item, line, product}) => {
          if (!line && !product && loading) return <CartItemSkeleton key={cartKey(item)} compact />;
          const name = product?.name ?? line?.name ?? "Artículo sin información";
                    return <li key={cartKey(item)} className="grid gap-3 rounded-lg border border-border bg-card p-3">
            <div className="flex items-start gap-3"><div className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-md bg-secondary">{product?.image ? <Image src={product.image} fill sizes="56px" alt="" className="object-contain p-1" /> : <Package aria-hidden="true" className="size-5 text-muted-foreground" />}</div><div className="min-w-0 flex-1"><strong className="break-words">{name}</strong>{line && <p className="tabular-nums">{clp(line.unitPrice * item.quantity)}</p>}</div></div>
            {line && <p className="text-xs text-muted-foreground">{clp(line.unitPrice)} c/u · {line.stock} disponibles</p>}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2" role="group" aria-label={`Cantidad de ${name}`}>
                <button type="button" disabled={item.quantity <= 1} onClick={() => setQuantity(item, item.quantity - 1)} aria-label={`Quitar una unidad de ${name}`} className="grid size-9 place-items-center rounded-md border border-input hover:bg-secondary disabled:opacity-40"><Minus className="size-4" aria-hidden="true" /></button>
                <span className="min-w-6 text-center tabular-nums" aria-live="polite">{item.quantity}</span>
                <button type="button" disabled={!line || item.quantity >= Math.min(maxQuantity, line.stock)} onClick={() => setQuantity(item, item.quantity + 1)} aria-label={`Agregar una unidad de ${name}`} className="grid size-9 place-items-center rounded-md border border-input hover:bg-secondary disabled:opacity-40"><Plus className="size-4" aria-hidden="true" /></button>
              </div>
              <button type="button" aria-label={`Quitar ${name} del carro`} onClick={() => {setRemoved(item);setQuantity(item, 0);}} className="grid size-11 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"><Trash2 className="size-4" aria-hidden="true" /></button>
            </div>
          </li>;
        })}
      </ul>
      {quote?.issues.map(issue => <p key={issue} role="alert" className="text-sm text-destructive">{issue}</p>)}
      {(quote ? !quote.issues.length : estimate.complete) && <p className="flex justify-between border-t border-border pt-4 text-lg font-bold"><span>Total estimado</span><span className="tabular-nums">{clp(quote?.total ?? estimate.total)}</span></p>}
      <button type="button" className="text-left text-sm font-bold text-link hover:underline" onClick={refresh} disabled={loading}>Actualizar stock y precios</button>
      <Link href="/carro" prefetch={false} onClick={close} className="pdh-button-primary h-11">Revisar pedido</Link>
    </>}
    <Link href="/buscar" onClick={close} className="text-sm font-bold text-link hover:underline">{items.length ? "Seguir comprando" : "Explorar tienda"}</Link>
  </div>;
}
