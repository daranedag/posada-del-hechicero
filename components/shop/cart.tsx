"use client";

import { ShoppingCart, Check } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { cartKey, maxCartItems, maxQuantity, parseCart, type CartItem } from "@/lib/shop";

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
  return <Link href="/carro" prefetch={false} aria-label={`Carro de compras (${count} unidades)`} title="Carro de compras"
    className="relative grid size-10 shrink-0 place-items-center rounded-md border border-input bg-card text-foreground hover:bg-secondary">
    <ShoppingCart className="size-5" aria-hidden="true" />{count > 0 && <span className="absolute -right-1.5 -top-1.5 rounded-full bg-brand-plum px-1.5 text-[0.68rem] font-bold leading-5 text-white">{count}</span>}
  </Link>;
}
