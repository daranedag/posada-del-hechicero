"use client";

import { Check, ClipboardList, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { InstagramMessageButton } from "@/components/instagram-message-button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { consultMessage, sameConsultItem, type ConsultItem } from "@/lib/consult-cart";
import { itemKey } from "@/lib/mi-posada";
import { useMiPosada } from "@/components/mi-posada/provider";
import { HeaderTooltip, headerIconButton } from "@/components/header-tooltip";

export function AddToConsultButton({ item, className = "" }: { item: ConsultItem; className?: string }) {
  const { consultItems, toggleConsult, busy, account } = useMiPosada();
  const added = consultItems.some(existing => sameConsultItem(existing, item));
  return (
    <button type="button" aria-pressed={added} disabled={busy && !!account} onClick={() => toggleConsult(item)}
      className={`pdh-button-secondary disabled:opacity-50 ${className}`}>
      {added ? <Check className="size-4 shrink-0" aria-hidden="true" /> : <Plus className="size-4 shrink-0" aria-hidden="true" />}
      {added ? "En tu lista de consulta" : "Agregar a mi consulta"}
    </button>
  );
}

export function ConsultList({ sheet = false }: { sheet?: boolean }) {
  const { consultItems: items, account, busy, notice, guestPending, status, removeConsult, clearConsult, mergeGuest } = useMiPosada();
  const availableItems = account ? account.consult.filter(item => item.href !== null) : items;
  const message = consultMessage(availableItems);
  return (
    <div className={`grid gap-5 ${sheet ? "p-6" : ""}`}>
      <div className="rounded-lg border border-input bg-secondary/40 p-3 text-xs leading-5 text-muted-foreground">
        {account ? "Tu lista se sincroniza con tu cuenta en todos tus dispositivos." : status === "loading" ? "Comprobando sesión…" :
          <>Sin cuenta, la lista se guarda en este navegador. <Link href="/mi-posada/ingresar" className="font-bold text-link hover:underline">Inicia sesión</Link> para sincronizarla.</>}
        {" "}Agregar productos no genera una compra ni una reserva.
      </div>
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
      {account && guestPending > 0 && <button type="button" disabled={busy} onClick={() => void mergeGuest()} className="pdh-button-secondary disabled:opacity-50">Importar {guestPending} consultas de este navegador</button>}
      {items.length === 0 ? <p className="text-sm leading-6 text-muted-foreground">Tu lista está vacía. Usa «Agregar a mi consulta» en cualquier producto.</p> : <>
        <ul className="grid gap-2">
          {items.map(item => {
            const saved = account?.consult.find(entry => sameConsultItem(entry, item));
            return <li key={itemKey({ type: item.type ?? "product", id: item.id })} className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card p-3">
              <span className="min-w-0">
                <span className="block break-words text-sm font-bold">{saved?.href ? <Link href={saved.href} className="hover:text-link hover:underline">{item.name}</Link> : item.name}</span>
                <span className="block text-xs text-muted-foreground">{item.kind}{item.price ? ` · ${item.price}` : ""}</span>
              </span>
              <button type="button" disabled={busy && !!account} aria-label={`Quitar ${item.name} de la consulta`} onClick={() => removeConsult(item)}
                className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50">
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </li>;
          })}
        </ul>
        {message && <InstagramMessageButton key={message} label="Enviar consulta por Instagram" message={message} />}
        <button type="button" disabled={busy && !!account} className="text-sm font-bold text-link hover:underline disabled:opacity-50" onClick={clearConsult}>Vaciar lista</button>
      </>}
    </div>
  );
}

export function ConsultCartButton({ className = "" }: { className?: string }) {
  const { consultItems } = useMiPosada();
  const [open, setOpen] = useState(false);
  const count = consultItems.length;
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <HeaderTooltip label="Ver lista de consultas por Instagram" disabled={open}>
      <SheetTrigger aria-label={count ? `Mi consulta, ${count} ${count === 1 ? "producto" : "productos"}` : "Mi consulta"}
        className={`${headerIconButton} ${className}`}>
        <ClipboardList className="size-5" aria-hidden="true" />
        {count > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-brand-plum px-1 text-[0.68rem] font-bold leading-5 text-white">{count}</span>}
      </SheetTrigger>
      </HeaderTooltip>
      <SheetContent className="flex w-[92%] flex-col overflow-y-auto border-l-foreground/10 bg-background sm:max-w-md">
        <SheetHeader className="border-b border-foreground/10 p-6 text-left">
          <SheetTitle className="font-display text-2xl uppercase">Mi consulta</SheetTitle>
          <SheetDescription>Junta los productos que te interesan y envíanos una sola consulta por Instagram.</SheetDescription>
        </SheetHeader>
        <ConsultList sheet />
      </SheetContent>
    </Sheet>
  );
}
