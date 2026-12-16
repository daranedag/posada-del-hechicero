"use client";

import { ShoppingCart, Check, Minus, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cartKey, clp, maxCartItems, maxQuantity, parseCart, type CartItem, type Quote } from "@/lib/shop";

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
export function AddToCartButton({ item, stock, className = "" }: { item: Pick<CartItem,"type"|"id">; stock: number; className?: string }) {
  const items = useCart();
  const quantity = items.find(i => cartKey(i) === cartKey(item))?.quantity ?? 0;
  const full = quantity >= Math.min(maxQuantity, stock) || (!quantity && items.length >= maxCartItems);
  return <button type="button" className={`pdh-button-primary disabled:opacity-60 ${className}`} disabled={full}
    onClick={() => setQuantity({ ...item, quantity: 1 }, quantity + 1)}>
    {quantity ? <Check className="size-4 shrink-0" /> : <ShoppingCart className="size-4 shrink-0" />}
    {quantity ? `En el carro (${quantity})${full ? "" : " · Agregar"}` : full ? "Carro lleno" : "Agregar al carro"}
  </button>;
}
export function ShoppingCartButton() {
  const items = useCart(), count = items.reduce((sum,item) => sum + item.quantity, 0);
  const [open, setOpen] = useState(false);
  return <Sheet open={open} onOpenChange={setOpen}>
    <SheetTrigger aria-label={`Carro de compras (${count} unidades)`} title="Carro de compras"
      className="relative grid size-10 shrink-0 place-items-center rounded-md border border-input bg-card text-foreground hover:bg-secondary">
      <ShoppingCart className="size-5" aria-hidden="true" />{count > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 rounded-full bg-brand-plum px-1.5 text-[0.68rem] font-bold leading-5 text-white">{count}</span>}
    </SheetTrigger>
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
  const itemsKey = JSON.stringify(items);
  const [result, setResult] = useState<{ key: string; quote?: Quote; error?: string } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const quote = result?.key === itemsKey ? result.quote : undefined;
  const error = result?.key === itemsKey ? result.error : undefined;
  useEffect(() => {
    if (itemsKey === "[]") return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/compras/cotizar", { method: "POST", headers: { "Content-Type": "application/json" }, body: itemsKey, cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "No pudimos consultar el carro.");
        if (!controller.signal.aborted) setResult({ key: itemsKey, quote: data.quote });
      } catch (reason) {
        if (!controller.signal.aborted) setResult({ key: itemsKey, error: reason instanceof Error ? reason.message : "No pudimos consultar el carro." });
      }
    }, 150);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [itemsKey, refresh]);
  return <div className="grid gap-4 p-6 pt-0">
    {!items.length ? <p className="text-sm text-muted-foreground">Tu carro está vacío. Agrega productos desde los catálogos.</p> : <>
      {!quote && !error && <p role="status" className="text-sm text-muted-foreground">Consultando stock y precios vigentes…</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <ul className="grid gap-3">
        {items.map(item => {
          const line = quote?.lines.find(value => cartKey(value) === cartKey(item));
          const name = line?.name ?? (quote ? "Producto no disponible" : "Producto del carro");
          return <li key={cartKey(item)} className="grid gap-3 rounded-lg border border-border bg-card p-3">
            <div className="flex items-start justify-between gap-3"><strong className="min-w-0 break-words">{name}</strong>{line && <strong className="shrink-0 tabular-nums">{clp(line.unitPrice * item.quantity)}</strong>}</div>
            {line && <p className="text-xs text-muted-foreground">{clp(line.unitPrice)} c/u · {line.stock} disponibles</p>}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2" role="group" aria-label={`Cantidad de ${name}`}>
                <button type="button" disabled={item.quantity <= 1} onClick={() => setQuantity(item, item.quantity - 1)} aria-label={`Quitar una unidad de ${name}`} className="grid size-9 place-items-center rounded-md border border-input hover:bg-secondary disabled:opacity-40"><Minus className="size-4" aria-hidden="true" /></button>
                <span className="min-w-6 text-center tabular-nums" aria-live="polite">{item.quantity}</span>
                <button type="button" disabled={!line || item.quantity >= Math.min(maxQuantity, line.stock)} onClick={() => setQuantity(item, item.quantity + 1)} aria-label={`Agregar una unidad de ${name}`} className="grid size-9 place-items-center rounded-md border border-input hover:bg-secondary disabled:opacity-40"><Plus className="size-4" aria-hidden="true" /></button>
              </div>
              <button type="button" aria-label={`Quitar ${name} del carro`} onClick={() => setQuantity(item, 0)} className="grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"><Trash2 className="size-4" aria-hidden="true" /></button>
            </div>
          </li>;
        })}
      </ul>
      {quote?.issues.map(issue => <p key={issue} role="alert" className="text-sm text-destructive">{issue}</p>)}
      {quote && !quote.issues.length && <p className="flex justify-between border-t border-border pt-4 text-lg font-bold"><span>Total estimado</span><span className="tabular-nums">{clp(quote.total)}</span></p>}
      <button type="button" className="text-left text-sm font-bold text-link hover:underline" onClick={() => { setResult(null); setRefresh(value => value + 1); }}>Actualizar stock y precios</button>
      <Link href="/carro" prefetch={false} onClick={close} className="pdh-button-primary h-11">Revisar pedido</Link>
    </>}
    <Link href="/buscar" onClick={close} className="text-sm font-bold text-link hover:underline">{items.length ? "Seguir comprando" : "Explorar tienda"}</Link>
  </div>;
}
