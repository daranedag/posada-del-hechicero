"use client";

import { Check, ClipboardList, Plus, Trash2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { InstagramMessageButton } from "@/components/instagram-message-button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { addConsultItem, consultMessage, parseConsultItems, type ConsultItem } from "@/lib/consult-cart";

const storageKey = "pdh-consulta";
const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedItems: ConsultItem[] = [];
const emptyItems: ConsultItem[] = [];

function read(): ConsultItem[] {
  let raw: string | null = null;
  try { raw = window.localStorage.getItem(storageKey); } catch { raw = null; }
  if (raw !== cachedRaw) { cachedRaw = raw; cachedItems = parseConsultItems(raw); }
  return cachedItems;
}

function write(items: ConsultItem[]) {
  try { window.localStorage.setItem(storageKey, JSON.stringify(items)); } catch { /* Private mode: keep working in memory. */ }
  cachedRaw = JSON.stringify(items);
  cachedItems = items;
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === storageKey) listener(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}

function useConsultItems() {
  return useSyncExternalStore(subscribe, read, () => emptyItems);
}

export function AddToConsultButton({ item, className = "" }: { item: ConsultItem; className?: string }) {
  const items = useConsultItems();
  const added = items.some(existing => existing.id === item.id);
  return (
    <button type="button" aria-pressed={added} onClick={() => write(added ? items.filter(existing => existing.id !== item.id) : addConsultItem(items, item))}
      className={`pdh-button-secondary ${className}`}>
      {added ? <Check className="size-4 shrink-0" aria-hidden="true" /> : <Plus className="size-4 shrink-0" aria-hidden="true" />}
      {added ? "En tu lista de consulta" : "Agregar a mi consulta"}
    </button>
  );
}

export function ConsultCartButton() {
  const items = useConsultItems();
  const [open, setOpen] = useState(false);
  const count = items.length;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger aria-label={count ? `Mi consulta, ${count} ${count === 1 ? "producto" : "productos"}` : "Mi consulta"}
        className="relative grid size-10 place-items-center rounded-md border border-input bg-card text-foreground hover:bg-secondary">
        <ClipboardList className="size-5" aria-hidden="true" />
        {count > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-brand-plum px-1 text-[0.68rem] font-bold leading-5 text-white">{count}</span>}
      </SheetTrigger>
      <SheetContent className="flex w-[92%] flex-col overflow-y-auto border-l-foreground/10 bg-background sm:max-w-md">
        <SheetHeader className="border-b border-foreground/10 p-6 text-left">
          <SheetTitle className="font-display text-2xl uppercase">Mi consulta</SheetTitle>
          <SheetDescription>Junta los productos que te interesan y envíanos una sola consulta por Instagram.</SheetDescription>
        </SheetHeader>
        {count === 0 ? (
          <p className="p-6 text-sm leading-6 text-muted-foreground">Tu lista está vacía. Usa «Agregar a mi consulta» en cualquier producto.</p>
        ) : (
          <div className="grid gap-5 p-6">
            <ul className="grid gap-2">
              {items.map(item => (
                <li key={item.id} className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card p-3">
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-bold">{item.name}</span>
                    <span className="block text-xs text-muted-foreground">{item.kind}{item.price ? ` · ${item.price}` : ""}</span>
                  </span>
                  <button type="button" aria-label={`Quitar ${item.name} de la consulta`} onClick={() => write(items.filter(existing => existing.id !== item.id))}
                    className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground">
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            <InstagramMessageButton label="Enviar consulta por Instagram" message={consultMessage(items)} />
            <button type="button" className="text-sm font-bold text-link hover:underline" onClick={() => write([])}>Vaciar lista</button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
