"use client";

import { TriangleAlert, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { suggestProducts, type BarcodeReference, type LookupBarcode } from "@/lib/barcode-reference";
import { searchPosCatalog, type PosCatalogItem } from "@/lib/pos";

const clp = (n: number) => new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" }).format(n);
const input = "h-11 w-full rounded-lg border border-input bg-background px-3 text-base text-foreground";

/**
 * Un código que la web no conoce. Busca su nombre en la lista del sistema anterior y propone el producto;
 * si no está en la web, `children` permite resolverlo de otra forma con el nombre y precio ya escritos.
 * Usar con key={code}.
 */
export function UnknownCode({ code, catalog, lookup, busy, onPick, onDismiss, children }: {
  code: string;
  catalog: PosCatalogItem[];
  lookup: LookupBarcode;
  busy: boolean;
  onPick: (item: PosCatalogItem) => void;
  onDismiss: () => void;
  children: (reference: BarcodeReference | null, primary: boolean) => ReactNode;
}) {
  const [reference, setReference] = useState<BarcodeReference | null | undefined>(undefined);
  const [query, setQuery] = useState("");
  useEffect(() => {
    let active = true;
    // Sin conexión o sin lista cargada se resuelve a mano: nunca bloquea la venta.
    lookup(code).catch(() => null).then(found => { if (active) setReference(found); });
    return () => { active = false; };
  }, [code, lookup]);
  const options = useMemo(() => query.trim() ? searchPosCatalog(catalog.filter(item => item.type === "product"), query, 6)
    : reference ? suggestProducts(catalog, reference.name) : [], [catalog, query, reference]);

  // Se sabe qué es y nada en la web se le parece (un snack, por ejemplo): lo más probable va primero.
  const resolvedElsewhere = !!reference && !options.length && !query.trim();

  return <section aria-label="Código nuevo" className="grid gap-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-4 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
    <div className="flex items-start justify-between gap-3">
      <p role="alert" className="flex items-start gap-2 text-sm"><TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>{reference === undefined ? <>Buscando el código {code}…</>
          : reference ? <>Código nuevo: <b className="text-base">{reference.name}</b>{reference.price !== null && <> · {clp(reference.price)}</>}</>
          : <><b>Código nuevo:</b> {code}</>}</span></p>
      <button type="button" aria-label="Descartar este código" onClick={onDismiss} className="grid size-9 shrink-0 place-items-center rounded-md hover:bg-amber-100 dark:hover:bg-amber-900/40"><X className="size-4" /></button>
    </div>
    {reference !== undefined && <div className="grid gap-3">
      <div className={`grid gap-2 ${resolvedElsewhere ? "order-2" : ""}`}>
        <p className="text-sm font-semibold">{options.length && !query.trim() ? "¿Es alguno de estos?" : resolvedElsewhere ? "¿Sí está en la web? Búscalo" : "¿Qué producto es?"}</p>
        {options.length > 0 && <ul className="grid gap-1">{options.map(item => <li key={item.id}>
          <button type="button" disabled={busy} onClick={() => onPick(item)} className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2.5 text-left text-sm text-foreground hover:border-primary">
            <span className="min-w-0"><b className="block break-words">{item.name}</b><span className="text-xs text-muted-foreground">{item.price === null ? "Sin precio" : clp(item.price)}{item.barcode ? " · ya tiene otro código" : ""}</span></span>
            <span className="shrink-0 font-semibold">Es este</span></button></li>)}</ul>}
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar otro por nombre…" aria-label="Buscar el producto por nombre" className={input} />
      </div>
      {children(reference, resolvedElsewhere)}
    </div>}
  </section>;
}

/** Nombre y precio, con lo que se sepa del sistema anterior ya escrito. */
export function NamePriceForm({ reference, title, button, busy, primary, extra, onSubmit }: {
  reference: BarcodeReference | null;
  title: string;
  button: string;
  busy: boolean;
  primary: boolean;
  extra?: ReactNode;
  onSubmit: (name: string, price: number, form: FormData) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name")).trim(), price = String(form.get("price")).replace(/[.$\s]/g, "");
    if (name && /^\d{1,8}$/.test(price)) onSubmit(name.slice(0, 160), Number(price), form);
  }
  return <form onSubmit={submit} className={`grid gap-2 ${primary ? "" : "border-t border-amber-300 pt-3 dark:border-amber-900"}`}>
    <p className="text-sm font-semibold">{title}</p>
    <div className="flex flex-wrap items-center gap-2">
      <input name="name" required maxLength={160} defaultValue={reference?.name ?? ""} placeholder="Nombre" aria-label="Nombre" className={`${input} min-w-0 flex-[2_1_12rem]`} />
      <input name="price" required inputMode="numeric" pattern="\$?\s*[0-9.]{1,10}" title="Precio en pesos" defaultValue={reference?.price ?? ""} placeholder="Precio" aria-label="Precio" className={`${input} min-w-0 flex-[1_1_6rem]`} />
      {extra}
      <button disabled={busy} className={`${primary ? "pdh-button-primary" : "pdh-button-secondary"} h-11 px-4`}>{button}</button>
    </div>
  </form>;
}
