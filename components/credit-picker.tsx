"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { searchCredit, type CreditOption } from "@/lib/credit";

const clp = (n: number) => new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" }).format(n);
const shown = 6;

/** Elige de quién es el saldo con que se paga. */
export function CreditPicker({ credits, selected, onSelect }: { credits: CreditOption[]; selected: CreditOption | null; onSelect: (id: string | null) => void }) {
  const [query, setQuery] = useState("");
  if (selected) return <div className="flex items-center justify-between gap-3 rounded-lg border border-primary p-3 text-sm">
    <span className="min-w-0"><b className="break-words">{selected.name}</b><span className="block text-muted-foreground">Tiene {clp(selected.balance)} a favor</span></span>
    <button type="button" aria-label="Cambiar de cliente" onClick={() => onSelect(null)} className="grid size-9 shrink-0 place-items-center rounded-md hover:bg-secondary"><X className="size-4" /></button></div>;
  const results = searchCredit(credits, query);
  return <div className="grid gap-2 rounded-lg border border-border p-3 text-sm">
    <label className="grid gap-1 font-semibold">¿De quién es el saldo?
      <input value={query} onChange={event => setQuery(event.target.value)} maxLength={80} placeholder="Nombre del cliente" autoComplete="off" className="h-10 rounded-md border border-input bg-background px-3 font-normal" /></label>
    <ul className="grid gap-1">{results.slice(0, shown).map(credit => <li key={credit.id}>
      <button type="button" onClick={() => onSelect(credit.id)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left hover:bg-secondary">
        <span className="min-w-0 break-words font-semibold">{credit.name}{credit.phoneEnd && <span className="font-normal text-muted-foreground"> · tel. …{credit.phoneEnd}</span>}</span><span className="shrink-0 tabular-nums">{clp(credit.balance)}</span></button></li>)}
      {!results.length && <li className="px-3 py-2 text-muted-foreground">Nadie con ese nombre tiene saldo.</li>}
      {results.length > shown && <li className="px-3 text-xs text-muted-foreground">Hay {results.length - shown} más: escribe el nombre.</li>}</ul>
  </div>;
}
