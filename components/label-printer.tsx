"use client";

import { LoaderCircle, Printer, Search, Trash2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { ProductThumb } from "@/components/product-thumb";
import { labelFormats, labelsHtml, maxLabels, type LabelFormat } from "@/lib/labels";
import { searchPosCatalog, type PosCatalogItem } from "@/lib/pos";

interface Line { item: PosCatalogItem; copies: number }
type CreateCodes = (ids: string[]) => Promise<{ ok: true; codes: Record<string, string> } | { ok: false; message: string }>;

/** Imprime el documento en un marco aparte: el menú y los colores del panel no llegan a la etiqueta. */
function printHtml(html: string) {
  const frame = document.createElement("iframe");
  frame.title = "Etiquetas";
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  frame.onload = () => {
    const view = frame.contentWindow;
    if (!view) return;
    view.onafterprint = () => setTimeout(() => frame.remove(), 500);
    view.focus(); view.print();
  };
  frame.srcdoc = html;
  document.body.append(frame);
}

export function LabelPrinter({ catalog, createCodes }: { catalog: PosCatalogItem[]; createCodes: CreateCodes }) {
  const [query, setQuery] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [format, setFormat] = useState<LabelFormat>("rollo-50x25");
  const [showPrice, setShowPrice] = useState(true);
  const [skip, setSkip] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const results = useMemo(() => searchPosCatalog(catalog, query, 8), [catalog, query]);
  const total = lines.reduce((sum, line) => sum + line.copies, 0);
  const missing = lines.filter(line => !line.item.barcode).length;
  const sheet = labelFormats[format].columns > 1;
  const options = { showPrice, skip: Number(skip) || 0 };
  const first = lines[0];

  function add(item: PosCatalogItem) {
    setLines(current => current.some(line => line.item.id === item.id) ? current
      : [...current, { item, copies: Math.min(Math.max(item.stock ?? 1, 1), 30) }]);
    setQuery(""); setError("");
  }
  function print() {
    setError("");
    startTransition(async () => {
      let ready = lines;
      if (missing) {
        const result = await createCodes(lines.filter(line => !line.item.barcode).map(line => line.item.id)).catch(() => ({ ok: false as const, message: "No se pudo confirmar. Revisa la conexión." }));
        if (!result.ok) { setError(result.message); return; }
        ready = lines.map(line => ({ ...line, item: { ...line.item, barcode: line.item.barcode ?? result.codes[line.item.id] ?? null } }));
        setLines(ready);
        if (ready.some(line => !line.item.barcode)) { setError("Un producto ya no existe. Quítalo de la lista."); return; }
      }
      printHtml(labelsHtml(ready.map(({ item, copies }) => ({ name: item.name, code: item.barcode!, price: item.price, copies })), format, options));
    });
  }

  return <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(320px,1fr)] xl:items-start">
    <div className="grid gap-4">
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-link" />
        <input autoFocus value={query} onChange={event => setQuery(event.target.value)} aria-label="Buscar producto" placeholder="Busca el producto por nombre…"
          onKeyDown={event => { if (event.key === "Enter" && results.length === 1) add(results[0]); }}
          className="h-14 w-full rounded-xl border-2 border-primary bg-card pl-12 pr-4 text-lg" />
      </div>
      {query.trim() && <ul className="grid gap-2" aria-label="Resultados">
        {results.map(item => <li key={item.id}><button type="button" onClick={() => add(item)} className="flex w-full items-center gap-3 rounded-xl border border-border bg-card p-3 text-left hover:border-primary">
          <ProductThumb src={item.image} />
          <span className="min-w-0 flex-1"><b className="block break-words">{item.name}</b><span className="text-xs text-muted-foreground">{item.detail}</span></span>
          <span className="shrink-0 text-xs text-muted-foreground">{item.barcode ?? "Sin código"}</span></button></li>)}
        {!results.length && <li className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">Sin resultados.</li>}
      </ul>}
      <section aria-label="Etiquetas por imprimir" className="pdh-panel grid gap-3 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3"><h2 className="text-xl">{lines.length ? `${total} ${total === 1 ? "etiqueta" : "etiquetas"}` : "Lista vacía"}</h2>
          {lines.length > 0 && <button type="button" disabled={pending} onClick={() => setLines([])} className="text-sm font-semibold text-muted-foreground hover:text-foreground">Vaciar</button>}</div>
        {lines.length ? <ul className="grid gap-2">{lines.map(({ item, copies }) => <li key={item.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
          <span className="min-w-0 flex-1 basis-48"><b className="block break-words text-sm">{item.name}</b><span className="text-xs text-muted-foreground">{item.barcode ?? "Se creará un código al imprimir"}</span></span>
          <label className="flex items-center gap-2 text-xs font-semibold">Cantidad<input inputMode="numeric" disabled={pending} value={copies || ""} onChange={event => {
            const value = Math.min(Number(event.target.value.replace(/\D/g, "")), maxLabels);
            setLines(current => current.map(line => line.item.id === item.id ? { ...line, copies: value } : line));
          }} className="h-10 w-20 rounded-md border border-input bg-background text-center tabular-nums" /></label>
          <button type="button" disabled={pending} aria-label={`Quitar ${item.name}`} onClick={() => setLines(current => current.filter(line => line.item.id !== item.id))} className="grid size-10 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><Trash2 className="size-4" /></button>
        </li>)}</ul> : <p className="text-sm text-muted-foreground">Busca un producto y tócalo para agregarlo. La cantidad parte con su stock, hasta 30.</p>}
      </section>
    </div>
    <section aria-label="Impresión" className="pdh-panel grid gap-4 p-5">
      <label className="grid gap-2"><span className="pdh-label">Tamaño</span>
        <select value={format} onChange={event => setFormat(event.target.value as LabelFormat)} className="pdh-input">
          {(Object.keys(labelFormats) as LabelFormat[]).map(key => <option key={key} value={key}>{labelFormats[key].label}</option>)}</select></label>
      {sheet && <label className="grid gap-2"><span className="pdh-label">Etiquetas ya usadas de la primera hoja</span>
        <input inputMode="numeric" value={skip} placeholder="0" onChange={event => setSkip(event.target.value.replace(/\D/g, "").slice(0, 2))} className="pdh-input" /></label>}
      <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={showPrice} onChange={event => setShowPrice(event.target.checked)} className="size-5 accent-primary" /> Mostrar el precio</label>
      {first && <div><p className="pdh-label mb-2">Vista previa</p>
        <iframe title="Vista previa de la etiqueta" sandbox="" scrolling="no" className="box-content max-w-full rounded-md border border-border bg-white" style={{ width: `${labelFormats[format].width}mm`, height: `${labelFormats[format].height}mm` }}
          srcDoc={labelsHtml([{ name: first.item.name, code: first.item.barcode ?? "200000000000", price: first.item.price, copies: 1 }], format, { showPrice }).replace(/padding:12\.7mm 0 0 4\.8mm/, "padding:0")} /></div>}
      {missing > 0 && <p className="text-sm text-muted-foreground">{missing === 1 ? "1 producto no tiene código: se creará uno" : `${missing} productos no tienen código: se crearán`} al imprimir y la caja lo reconocerá.</p>}
      {total > maxLabels && <p role="alert" className="text-sm text-destructive">Imprime hasta {maxLabels} etiquetas por vez.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <button type="button" onClick={print} disabled={pending || !total || total > maxLabels} className="pdh-button-primary h-12 disabled:opacity-50">
        {pending ? <LoaderCircle className="size-5 animate-spin" /> : <Printer className="size-5" />} Imprimir</button>
      <p className="text-xs text-muted-foreground">En la ventana de impresión elige «Sin márgenes» y escala 100 %. Prueba una etiqueta con el lector antes de imprimir muchas.</p>
    </section>
  </div>;
}
