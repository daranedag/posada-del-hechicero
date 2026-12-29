"use client";

import { Barcode, Check, LoaderCircle, Minus, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ProductThumb } from "@/components/product-thumb";
import { NamePriceForm, UnknownCode } from "@/components/unknown-code";
import type { LookupBarcode } from "@/lib/barcode-reference";
import { productCatalogKeys, productCatalogs } from "@/lib/board-games";
import { barcodePattern, normalizeBarcode, searchPosCatalog, type PosCatalogItem } from "@/lib/pos";
import { stockEntryMaxLines, type StockEntryKind, type StockEntryResult } from "@/lib/stock-entries";

interface Line { key: string; item: PosCatalogItem; quantity: number }
type Message = { tone: "ok" | "error"; text: string };

const physical = (item: PosCatalogItem) => item.stock === null ? null : item.stock + item.reserved;
const keyOf = (item: PosCatalogItem) => `${item.type}:${item.id}`;
const input = "h-11 w-full rounded-lg border border-input bg-background px-3 text-base";

export function StockEntryForm({ catalog, save, assign, lookup, create }: {
  catalog: PosCatalogItem[];
  save: (input: unknown) => Promise<StockEntryResult>;
  assign: (productId: string, barcode: string) => Promise<{ ok: boolean; message: string }>;
  lookup: LookupBarcode;
  create: (input: unknown) => Promise<{ ok: true; item: PosCatalogItem } | { ok: false; message: string }>;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<StockEntryKind>("entrada");
  // El producto se guarda tal como estaba al escanearlo: así un conteo detecta ventas hechas mientras se contaba.
  const [lines, setLines] = useState<Line[]>([]);
  const [entryId, setEntryId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<Message | null>(null);
  // Se puede seguir escaneando: los códigos nuevos esperan en fila.
  const [codes, setCodes] = useState<string[]>([]);
  const unknownCode = codes[0];
  const [pending, startTransition] = useTransition();
  const search = useRef<HTMLInputElement>(null);

  const results = useMemo(() => searchPosCatalog(catalog, query), [catalog, query]);
  const units = lines.reduce((sum, line) => sum + line.quantity, 0);

  useEffect(() => {
    if (!lines.length) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [lines.length]);

  // Cualquier cambio en la lista es una entrada distinta: el id solo se reutiliza al reintentar la misma.
  function change(update: (lines: Line[]) => Line[]) {
    setLines(update); setEntryId(null);
  }

  function resolveCode() { setCodes(current => current.slice(1)); search.current?.focus(); }

  function add(item: PosCatalogItem) {
    const key = keyOf(item);
    setQuery("");
    search.current?.focus();
    if (!lines.some(line => line.key === key) && lines.length >= stockEntryMaxLines) {
      setMessage({ tone: "error", text: `La lista llegó a ${stockEntryMaxLines} productos. Guárdala y sigue con otra.` });
      return;
    }
    setMessage(null);
    change(current => {
      const existing = current.find(line => line.key === key);
      return [{ key, item: existing?.item ?? item, quantity: Math.min((existing?.quantity ?? 0) + 1, 9999) }, ...current.filter(line => line.key !== key)];
    });
  }

  function onEnter() {
    const code = normalizeBarcode(query);
    if (!code || pending) return;
    const exact = catalog.filter(item => item.barcode?.toLowerCase() === code.toLowerCase());
    if (exact.length === 1) return add(exact[0]);
    if (exact.length > 1) return;
    if (results.length === 1) return add(results[0]);
    if (!results.length && barcodePattern.test(code) && /\d{6,}/.test(code)) { setCodes(current => current.includes(code) ? current : [...current, code]); setQuery(""); setMessage(null); }
  }

  function setQuantity(key: string, quantity: number) {
    change(current => current.map(line => line.key === key ? { ...line, quantity: Math.max(0, Math.min(quantity, 9999)) } : line));
  }

  function assignTo(item: PosCatalogItem) {
    if (!unknownCode) return;
    const code = unknownCode;
    startTransition(async () => {
      const result = await assign(item.id, code);
      if (result.ok) { add({ ...item, barcode: code }); resolveCode(); router.refresh(); }
      setMessage({ tone: result.ok ? "ok" : "error", text: result.message });
    });
  }

  function createNew(name: string, price: number, form: FormData) {
    if (!unknownCode) return;
    startTransition(async () => {
      const result = await create({ name, price, barcode: unknownCode, catalog: form.get("catalog") });
      if (result.ok) { add(result.item); resolveCode(); router.refresh(); }
      setMessage(result.ok ? { tone: "ok", text: `«${name}» creado. Ya se puede vender en la caja; aparecerá en la web cuando le agregues una foto en Catálogos.` } : { tone: "error", text: result.message });
    });
  }

  const hasZero = kind === "entrada" && lines.some(line => line.quantity === 0);

  function submit() {
    if (!lines.length || hasZero || pending) return;
    const id = entryId ?? crypto.randomUUID();
    setEntryId(id); setMessage(null);
    startTransition(async () => {
      let result: StockEntryResult;
      try {
        result = await save({ id, kind, note, items: [...lines].reverse().map(({ item, quantity }) => ({
          type: item.type, id: item.id, quantity, ...(kind === "conteo" ? { seen: item.stock } : {}) })) });
      } catch {
        result = { ok: false, error: "Se cortó la conexión. La lista sigue aquí: vuelve a guardar sin cambiarla y no se sumará dos veces." };
      }
      if (result.ok) {
        setMessage({ tone: "ok", text: `${kind === "entrada" ? "Entrada" : "Conteo"} N° ${result.number}: stock actualizado en ${lines.length} ${lines.length === 1 ? "producto" : "productos"}.` });
        change(() => []); setNote("");
        search.current?.focus();
      } else {
        const changed = result.changed;
        if (changed?.length) change(current => current.filter(line => !changed.includes(line.item.name)));
        setMessage({ tone: "error", text: result.error });
      }
      router.refresh();
    });
  }

  return (
    <div className="grid gap-4">
      <fieldset disabled={lines.length > 0 || pending}>
        <legend className="mb-2 text-sm font-semibold">¿Qué vas a hacer?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {([["entrada", "Llegó mercadería", "Suma lo que escanees al stock que ya hay."], ["conteo", "Contar lo que tengo", "Reemplaza el stock por la cantidad que cuentes. Sirve para corregir."]] as const).map(([value, title, help]) =>
            <label key={value} className={`cursor-pointer rounded-xl border-2 p-4 ${kind === value ? "border-primary bg-secondary" : "border-input"}`}>
              <input type="radio" name="entry-kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="sr-only" />
              <b className="block">{title}</b><span className="text-sm text-muted-foreground">{help}</span>
            </label>)}
        </div>
      </fieldset>
      {lines.length > 0 && <p className="text-xs text-muted-foreground">Para cambiar de modo, guarda o vacía la lista.</p>}

      <div className="relative">
        <Barcode aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-6 -translate-y-1/2 text-link" />
        <input ref={search} autoFocus value={query} onChange={event => { setQuery(event.target.value); }}
          onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); onEnter(); } }}
          aria-label="Escanea un código de barras o busca por nombre" placeholder="Escanea o escribe el nombre…"
          className="h-16 w-full rounded-xl border-2 border-primary bg-card pl-14 pr-4 text-xl" />
      </div>

      {message && <p role={message.tone === "ok" ? "status" : "alert"} className={`flex items-start gap-2 rounded-lg border p-3 text-sm font-semibold ${message.tone === "ok" ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" : "border-red-300 bg-red-50 text-red-950 dark:border-red-900 dark:bg-red-950/40 dark:text-red-100"}`}>
        {message.tone === "ok" ? <Check className="mt-0.5 size-4 shrink-0" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0" />}{message.text}</p>}

      {unknownCode && <UnknownCode key={unknownCode} code={unknownCode} catalog={catalog} lookup={lookup} busy={pending} onPick={assignTo} onDismiss={resolveCode}>
        {(reference, primary) => <NamePriceForm primary={primary} reference={reference} title="¿No está en la web? Créalo aquí" button="Crear y agregar" busy={pending} onSubmit={createNew}
          extra={<select name="catalog" aria-label="Catálogo" className="h-11 rounded-lg border border-input bg-background px-3 text-foreground">
            {productCatalogKeys.map(key => <option key={key} value={key}>{productCatalogs[key].title}</option>)}</select>} />}
      </UnknownCode>}
      {codes.length > 1 && <p className="text-sm text-muted-foreground">Hay {codes.length - 1} {codes.length === 2 ? "código nuevo más" : "códigos nuevos más"} después de este.</p>}

      {query.trim() && <ul className="grid gap-2" aria-label="Resultados">
        {results.map(item => <li key={keyOf(item)}><button type="button" onClick={() => add(item)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 text-left hover:border-primary">
          <ProductThumb src={item.image} />
          <span className="min-w-0 flex-1"><b className="block break-words">{item.name}</b><span className="text-xs text-muted-foreground">{item.detail}</span></span>
          <span className="shrink-0 text-sm">{physical(item) === null ? "Sin cargar" : `${physical(item)} en stock`}</span></button></li>)}
        {!results.length && <li className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">Sin resultados.</li>}
      </ul>}

      <section aria-label="Lista" className="pdh-panel grid gap-3 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl">{lines.length ? `${lines.length} ${lines.length === 1 ? "producto" : "productos"} · ${units} ${units === 1 ? "unidad" : "unidades"}` : "Lista vacía"}</h2>
          {lines.length > 0 && <button type="button" disabled={pending} onClick={() => { change(() => []); router.refresh(); }} className="text-sm font-semibold text-muted-foreground hover:text-foreground">Vaciar</button>}
        </div>
        {lines.length ? <ul className="grid gap-2">
          {lines.map(({ key, item, quantity }) => {
            const before = physical(item), after = kind === "entrada" ? (before ?? 0) + quantity : quantity;
            return <li key={key} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
              <span className="min-w-0 flex-1 basis-56"><b className="block break-words text-sm">{item.name}</b>
                <span className="text-xs text-muted-foreground">{item.detail}{item.reserved ? ` · incluye ${item.reserved} reservado web` : ""}</span></span>
              <span className="text-sm tabular-nums"><span className="text-muted-foreground">{before ?? "Sin cargar"} →</span> <b>{after}</b></span>
              <span className="inline-flex items-center gap-1" role="group" aria-label={`Cantidad de ${item.name}`}>
                <button type="button" disabled={pending} aria-label="Quitar uno" onClick={() => setQuantity(key, quantity - 1)} className="grid size-10 place-items-center rounded-md border border-input hover:bg-secondary"><Minus className="size-4" /></button>
                <input aria-label="Cantidad" disabled={pending} inputMode="numeric" value={quantity} onFocus={event => event.target.select()}
                  onChange={event => setQuantity(key, Number(event.target.value.replace(/\D/g, "")) || 0)}
                  onKeyDown={event => { if (event.key === "Enter") search.current?.focus(); }}
                  className={`h-10 w-20 rounded-md border bg-background text-center tabular-nums ${kind === "entrada" && quantity === 0 ? "border-red-400" : "border-input"}`} />
                <button type="button" disabled={pending} aria-label="Agregar uno" onClick={() => setQuantity(key, quantity + 1)} className="grid size-10 place-items-center rounded-md border border-input hover:bg-secondary"><Plus className="size-4" /></button>
                <button type="button" disabled={pending} aria-label={`Quitar ${item.name}`} onClick={() => change(current => current.filter(line => line.key !== key))} className="grid size-10 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><Trash2 className="size-4" /></button>
              </span>
            </li>;
          })}
        </ul> : <p className="text-sm text-muted-foreground">Cada escaneo suma una unidad. También puedes escribir la cantidad.</p>}
        <label className="grid gap-1 text-sm font-semibold">Nota (opcional)<input value={note} maxLength={300} onChange={event => { setNote(event.target.value); setEntryId(null); }} placeholder={kind === "entrada" ? "Proveedor o N° de factura" : "Ej.: conteo de juegos de mesa"} className={input} /></label>
        <button type="button" disabled={!lines.length || hasZero || pending} onClick={submit} className="pdh-button-primary h-14 text-lg disabled:opacity-50">
          {pending && <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" />}
          {pending ? "Guardando…" : hasZero ? "Hay un producto con cantidad 0" : kind === "entrada" ? "Sumar al stock" : "Guardar conteo"}
        </button>
      </section>
    </div>
  );
}
