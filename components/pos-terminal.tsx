"use client";

import { Barcode, Check, LoaderCircle, Minus, PackagePlus, Plus, Trash2, TriangleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  barcodePattern, normalizeBarcode, posPaymentMethods, posUnits, reportPaymentMethods, searchPosCatalog,
  type PosCatalogItem, type PosPaymentMethod, type PosSale, type PosSaleResult,
} from "@/lib/pos";

const clp = (n: number) => new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" }).format(n);
const hour = (iso: string) => new Date(iso).toLocaleTimeString("es-CL", { timeZone: "America/Santiago", hour: "2-digit", minute: "2-digit" });

type CartLine =
  | { key: string; type: "product" | "pokemon-single"; id: string; name: string; quantity: number; price: number | null; manualPrice: string; stock: number | null }
  | { key: string; type: "free"; name: string; quantity: number; manualPrice: string };

const linePrice = (line: CartLine) => line.type !== "free" && line.price !== null ? line.price : Number(line.manualPrice || "0");
const input = "h-11 w-full rounded-lg border border-input bg-background px-3 text-base";

type VoidAction = (id: string, reason: string) => Promise<{ ok: boolean; error?: string }>;
/** Los vendedores solo reciben "sell": sin anular, sin asignar códigos y sin descuentos. El servidor lo exige también. */
export interface PosActions {
  sell: (input: unknown) => Promise<PosSaleResult>;
  void?: VoidAction;
  assign?: (productId: string, barcode: string) => Promise<{ ok: boolean; message: string }>;
}

export function PosTerminal({ catalog, todaySales, actions }: { catalog: PosCatalogItem[]; todaySales: PosSale[]; actions: PosActions }) {
  const isAdmin = !!actions.void;
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [payment, setPayment] = useState<PosPaymentMethod>("efectivo");
  const [receipt, setReceipt] = useState("");
  const [discount, setDiscount] = useState("");
  const [note, setNote] = useState("");
  const [cash, setCash] = useState("");
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [short, setShort] = useState<string[] | null>(null);
  const [unknownCode, setUnknownCode] = useState<string | null>(null);
  const [assignQuery, setAssignQuery] = useState("");
  const [free, setFree] = useState<{ name: string; price: string; quantity: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const search = useRef<HTMLInputElement>(null);

  const results = useMemo(() => searchPosCatalog(catalog, query), [catalog, query]);
  const assignResults = useMemo(() => searchPosCatalog(catalog.filter(item => item.type === "product"), assignQuery, 8), [catalog, assignQuery]);
  // Precio y stock siempre vienen del catálogo más reciente (se recarga después de cada venta).
  const index = useMemo(() => new Map(catalog.map(item => [`${item.type}:${item.id}`, item])), [catalog]);
  const lines: CartLine[] = cart.map(line => {
    const item = line.type === "free" ? undefined : index.get(line.key);
    return item && line.type !== "free" ? { ...line, name: item.name, price: item.price, stock: item.stock } : line;
  });
  const subtotal = lines.reduce((sum, line) => sum + linePrice(line) * line.quantity, 0);
  const discountValue = Math.min(Math.max(0, Math.round(Number(discount || "0"))), subtotal);
  const total = subtotal - discountValue;
  const missingPrice = lines.some(line => (line.type === "free" || line.price === null) && !/^\d{1,8}$/.test(line.manualPrice));
  const change = payment === "efectivo" && Number(cash) > 0 ? Number(cash) - total : null;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "F2") { event.preventDefault(); search.current?.focus(); }
      if (event.key === "F9") { event.preventDefault(); document.getElementById("pos-charge")?.click(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function add(item: PosCatalogItem) {
    setCart(lines => {
      const key = `${item.type}:${item.id}`;
      const existing = lines.find(line => line.key === key);
      if (existing) return lines.map(line => line.key === key ? { ...line, quantity: Math.min(line.quantity + 1, 999) } : line);
      return [...lines, { key, type: item.type, id: item.id, name: item.name, quantity: 1, price: item.price, manualPrice: "", stock: item.stock }];
    });
    setQuery(""); setUnknownCode(null); setShort(null); setMessage(null);
    search.current?.focus();
  }

  function onSearchEnter() {
    const code = normalizeBarcode(query);
    if (!code) return;
    const exact = catalog.filter(item => item.barcode?.toLowerCase() === code.toLowerCase());
    if (exact.length === 1) return add(exact[0]);
    if (exact.length > 1) return; // el listado muestra los que comparten código
    if (results.length === 1) return add(results[0]);
    if (!results.length && barcodePattern.test(code) && /\d{6,}/.test(code)) {
      setQuery("");
      if (actions.assign) { setUnknownCode(code); setAssignQuery(""); }
      else setMessage({ tone: "error", text: `El código ${code} no está registrado. Busca el producto por su nombre y avísale al administrador.` });
    }
  }

  function setQuantity(key: string, quantity: number) {
    setCart(lines => quantity < 1 ? lines.filter(line => line.key !== key)
      : lines.map(line => line.key === key ? { ...line, quantity: Math.min(Math.floor(quantity), 999) } : line));
    setShort(null);
  }

  function clear() {
    setCart([]); setReceipt(""); setDiscount(""); setNote(""); setCash(""); setShort(null);
    search.current?.focus();
  }

  function charge(allowShort = false) {
    if (!cart.length || missingPrice || pending) return;
    setMessage(null);
    startTransition(async () => {
      const result = await actions.sell({
        lines: lines.map(line => line.type === "free"
          ? { type: "free", name: line.name, quantity: line.quantity, unitPrice: Number(line.manualPrice) }
          : { type: line.type, id: line.id, quantity: line.quantity, ...(line.price === null ? { unitPrice: Number(line.manualPrice) } : {}) }),
        payment, receipt, discount: discountValue, note, allowShort,
      });
      if (!result.ok) {
        if (result.short?.length) setShort(result.short);
        else setMessage({ tone: "error", text: result.error });
        return;
      }
      setMessage({ tone: "ok", text: `Venta N° ${result.number} registrada por ${clp(result.total)}.${result.short.length ? ` Stock de ${result.short.join(", ")} quedó en 0: revísalo.` : ""}` });
      clear();
      router.refresh();
    });
  }

  function assign(item: PosCatalogItem) {
    const { assign: assignBarcode } = actions;
    if (!unknownCode || !assignBarcode) return;
    const code = unknownCode;
    startTransition(async () => {
      const result = await assignBarcode(item.id, code);
      setMessage({ tone: result.ok ? "ok" : "error", text: result.message });
      if (result.ok) { add({ ...item, barcode: code }); router.refresh(); }
    });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(380px,1fr)] xl:items-start">
      <div className="grid gap-4">
        <div className="relative">
          <Barcode aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-6 -translate-y-1/2 text-link" />
          <input ref={search} autoFocus value={query} onChange={event => { setQuery(event.target.value); setUnknownCode(null); }}
            onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); onSearchEnter(); } }}
            aria-label="Escanea un código de barras o busca por nombre" placeholder="Escanea o escribe el nombre… (F2)"
            className="h-16 w-full rounded-xl border-2 border-primary bg-card pl-14 pr-4 text-xl shadow-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40" />
        </div>

        {message && <p role="status" className={`flex items-start gap-2 rounded-lg border p-3 text-sm font-semibold ${message.tone === "ok" ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" : "border-red-300 bg-red-50 text-red-950 dark:border-red-900 dark:bg-red-950/40 dark:text-red-100"}`}>
          {message.tone === "ok" ? <Check className="mt-0.5 size-4 shrink-0" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0" />}{message.text}</p>}

        {unknownCode && <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm"><b>El código {unknownCode} no está registrado.</b> Busca el producto para asignárselo; la próxima vez se reconocerá al escanear.</p>
            <button type="button" aria-label="Cerrar" onClick={() => setUnknownCode(null)} className="grid size-9 shrink-0 place-items-center rounded-md hover:bg-amber-100 dark:hover:bg-amber-900/40"><X className="size-4" /></button>
          </div>
          <input value={assignQuery} onChange={event => setAssignQuery(event.target.value)} autoFocus placeholder="Nombre del producto…" aria-label="Buscar producto para asignar el código" className={`${input} mt-3`} />
          <ul className="mt-2 grid gap-1">
            {assignResults.map(item => <li key={item.id}><button type="button" disabled={pending} onClick={() => assign(item)}
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-amber-200 bg-background px-3 py-2 text-left text-sm text-foreground hover:border-primary dark:border-amber-900">
              <span className="min-w-0"><b className="block truncate">{item.name}</b><span className="text-xs text-muted-foreground">{item.barcode ? `Código actual: ${item.barcode}` : "Sin código"}</span></span>
              <span className="shrink-0 font-semibold">Asignar</span></button></li>)}
          </ul>
        </div>}

        {query.trim() && <ul className="grid gap-2" aria-label="Resultados">
          {results.length ? results.map(item => {
            const out = item.stock !== null && item.stock <= 0;
            return <li key={`${item.type}:${item.id}`}><button type="button" onClick={() => add(item)}
              className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-card p-3 text-left hover:border-primary focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
              <span className="min-w-0">
                <b className="block break-words">{item.name}</b>
                <span className="text-xs text-muted-foreground">{item.detail}{item.barcode ? ` · ${item.barcode}` : ""}{item.published ? "" : " · no publicado en la web"}</span>
              </span>
              <span className="grid justify-items-end gap-1">
                <b className="tabular-nums">{item.price === null ? "Sin precio" : clp(item.price)}</b>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${item.stock === null ? "bg-secondary text-muted-foreground" : out ? "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200" : "bg-secondary text-foreground"}`}>
                  {item.stock === null ? "Stock sin cargar" : `${item.stock} en stock`}{item.reserved ? ` · ${item.reserved} reservado web` : ""}</span>
              </span>
            </button></li>;
          }) : <li className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            Sin resultados. Si es un producto que no está en la web (bebidas, snacks…), agrégalo como ítem libre.</li>}
        </ul>}

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setFree(free ? null : { name: "", price: "", quantity: "1" })} className="pdh-button-secondary h-10 px-4"><PackagePlus className="size-4" /> Ítem libre</button>
        </div>
        {free && <form className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_90px_auto] sm:items-end"
          onSubmit={event => {
            event.preventDefault();
            if (!free.name.trim() || !/^\d{1,8}$/.test(free.price)) return;
            setCart(lines => [...lines, { key: `free:${Date.now()}`, type: "free", name: free.name.trim().slice(0, 160), quantity: Math.max(1, Math.min(999, Number(free.quantity) || 1)), manualPrice: free.price }]);
            setFree(null); search.current?.focus();
          }}>
          <label className="grid gap-1 text-sm font-semibold">Producto<input required value={free.name} maxLength={160} onChange={e => setFree({ ...free, name: e.target.value })} className={input} placeholder="Ej.: Bebida 350 ml" /></label>
          <label className="grid gap-1 text-sm font-semibold">Precio<input required inputMode="numeric" value={free.price} onChange={e => setFree({ ...free, price: e.target.value.replace(/\D/g, "") })} className={input} /></label>
          <label className="grid gap-1 text-sm font-semibold">Cantidad<input inputMode="numeric" value={free.quantity} onChange={e => setFree({ ...free, quantity: e.target.value.replace(/\D/g, "") })} className={input} /></label>
          <button className="pdh-button-primary h-11 px-4">Agregar</button>
        </form>}

        <TodaySales title={isAdmin ? "Ventas de hoy" : "Mis ventas de hoy"} sales={todaySales} voidAction={actions.void} onChanged={() => router.refresh()} />
      </div>

      <section aria-label="Venta en curso" className="pdh-panel grid gap-4 p-5 xl:sticky xl:top-6">
        <div className="flex items-center justify-between"><h2 className="text-2xl">Venta en curso</h2>
          {cart.length > 0 && <button type="button" onClick={clear} className="text-sm font-semibold text-muted-foreground hover:text-foreground">Vaciar</button>}</div>
        {lines.length ? <ul className="grid gap-2">
          {lines.map(line => {
            const needsPrice = line.type === "free" || line.price === null;
            const over = line.type !== "free" && line.stock !== null && line.quantity > line.stock;
            return <li key={line.key} className={`grid gap-2 rounded-lg border p-3 ${over ? "border-amber-400" : "border-border"}`}>
              <div className="flex items-start justify-between gap-3">
                <b className="min-w-0 break-words text-sm">{line.name}{line.type === "free" && <span className="ml-1 font-normal text-muted-foreground">(ítem libre)</span>}</b>
                <b className="shrink-0 tabular-nums">{clp(linePrice(line) * line.quantity)}</b>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1" role="group" aria-label={`Cantidad de ${line.name}`}>
                  <button type="button" aria-label="Quitar uno" onClick={() => setQuantity(line.key, line.quantity - 1)} className="grid size-9 place-items-center rounded-md border border-input hover:bg-secondary"><Minus className="size-4" /></button>
                  <input aria-label="Cantidad" inputMode="numeric" value={line.quantity} onChange={e => setQuantity(line.key, Number(e.target.value.replace(/\D/g, "")) || 0)} className="h-9 w-14 rounded-md border border-input bg-background text-center tabular-nums" />
                  <button type="button" aria-label="Agregar uno" onClick={() => setQuantity(line.key, line.quantity + 1)} className="grid size-9 place-items-center rounded-md border border-input hover:bg-secondary"><Plus className="size-4" /></button>
                </div>
                {needsPrice ? <label className="flex items-center gap-2 text-xs font-semibold">Precio c/u
                  <input inputMode="numeric" value={line.manualPrice} placeholder="$" onChange={e => setCart(lines => lines.map(l => l.key === line.key ? { ...l, manualPrice: e.target.value.replace(/\D/g, "").slice(0, 8) } : l))}
                    className={`h-9 w-24 rounded-md border bg-background px-2 text-right tabular-nums ${/^\d{1,8}$/.test(line.manualPrice) ? "border-input" : "border-red-400"}`} /></label>
                  : <span className="text-xs text-muted-foreground">{clp(linePrice(line))} c/u</span>}
                <button type="button" aria-label={`Quitar ${line.name}`} onClick={() => setQuantity(line.key, 0)} className="grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"><Trash2 className="size-4" /></button>
              </div>
              {over && <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">El stock registrado es {line.stock}.</p>}
            </li>;
          })}
        </ul> : <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Escanea un producto para empezar.</p>}

        <div className="grid gap-1 border-t border-border pt-3 text-sm">
          <p className="flex justify-between"><span>Subtotal ({posUnits(lines)} u.)</span><span className="tabular-nums">{clp(subtotal)}</span></p>
          {isAdmin && <label className="flex items-center justify-between gap-3">Descuento
            <input inputMode="numeric" value={discount} placeholder="0" onChange={e => setDiscount(e.target.value.replace(/\D/g, "").slice(0, 8))} className="h-9 w-28 rounded-md border border-input bg-background px-2 text-right tabular-nums" /></label>}
          <p className="mt-2 flex items-baseline justify-between"><span className="text-base font-semibold">Total</span><span className="text-4xl font-bold tabular-nums">{clp(total)}</span></p>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Medio de pago</legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-3">
            {(Object.keys(posPaymentMethods) as PosPaymentMethod[]).map(method => (
              <label key={method} className={`cursor-pointer rounded-lg border px-2 py-2.5 text-center text-sm font-semibold ${payment === method ? "border-primary bg-primary text-primary-foreground" : "border-input hover:bg-secondary"}`}>
                <input type="radio" name="pos-payment" value={method} checked={payment === method} onChange={() => setPayment(method)} className="sr-only" />{posPaymentMethods[method]}
              </label>))}
          </div>
        </fieldset>
        {payment === "efectivo" && <label className="flex items-center justify-between gap-3 text-sm">Paga con
          <span className="flex items-center gap-3">
            <input inputMode="numeric" value={cash} placeholder="$" onChange={e => setCash(e.target.value.replace(/\D/g, "").slice(0, 8))} className="h-9 w-28 rounded-md border border-input bg-background px-2 text-right tabular-nums" />
            {change !== null && <b className={`tabular-nums ${change < 0 ? "text-destructive" : ""}`}>{change < 0 ? `Faltan ${clp(-change)}` : `Vuelto ${clp(change)}`}</b>}
          </span></label>}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold">N° de boleta<input value={receipt} maxLength={40} onChange={e => setReceipt(e.target.value)} className={input} /></label>
          <label className="grid gap-1 text-sm font-semibold">Nota <span className="sr-only">(opcional)</span><input value={note} maxLength={300} onChange={e => setNote(e.target.value)} className={input} placeholder="Opcional" /></label>
        </div>

        {short && <div role="alert" className="grid gap-3 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
          <p><b>El stock registrado no alcanza</b> para: {short.join(", ")}. Si el producto está físicamente aquí, el stock de la web estaba desactualizado.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => charge(true)} className="pdh-button-primary h-10 px-4">Vender igual (deja ese stock en 0)</button>
            <button type="button" onClick={() => setShort(null)} className="pdh-button-secondary h-10 px-4">Revisar la venta</button>
          </div>
        </div>}

        <button id="pos-charge" type="button" disabled={!cart.length || missingPrice || pending || total < 0} onClick={() => charge(false)}
          className="pdh-button-primary h-14 text-lg disabled:opacity-50">
          {pending ? <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" /> : null}
          {pending ? "Registrando…" : missingPrice ? "Falta el precio de una línea" : `Cobrar ${clp(total)} (F9)`}
        </button>
        <p className="text-xs leading-5 text-muted-foreground">La venta descuenta el stock de la web al instante. La boleta se emite aparte; anotar su número aquí es opcional.</p>
      </section>
    </div>
  );
}

function TodaySales({ title, sales, voidAction, onChanged }: { title: string; sales: PosSale[]; voidAction?: VoidAction; onChanged: () => void }) {
  const valid = sales.filter(sale => sale.status === "completed");
  return (
    <section className="pdh-panel p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl">{title}</h2>
        <p className="text-sm text-muted-foreground">{valid.length} {valid.length === 1 ? "venta" : "ventas"} · <b className="text-foreground">{clp(valid.reduce((s, sale) => s + sale.total_clp, 0))}</b></p>
      </div>
      <ul className="mt-3 grid gap-2">
        {sales.length ? sales.map(sale => <li key={sale.id} className={`rounded-lg border border-border p-3 text-sm ${sale.status === "voided" ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <span className="min-w-0"><b>N° {sale.number}</b> · {hour(sale.created_at)} · {reportPaymentMethods[sale.payment_method]}{sale.receipt_number ? ` · Boleta ${sale.receipt_number}` : ""}{sale.seller_name ? ` · ${sale.seller_name}` : ""}</span>
            <b className={`tabular-nums ${sale.status === "voided" ? "line-through" : ""}`}>{clp(sale.total_clp)}</b>
          </div>
          <p className="mt-1 text-muted-foreground">{sale.items.map(item => `${item.quantity}× ${item.name}`).join(" · ")}</p>
          <PosVoidSale sale={sale} voidAction={voidAction} onChanged={onChanged} />
        </li>) : <li className="text-sm text-muted-foreground">Todavía no hay ventas hoy.</li>}
      </ul>
    </section>
  );
}

/** Anular una venta: pide motivo y repone el stock que se descontó. */
export function PosVoidSale({ sale, voidAction, onChanged }: { sale: PosSale; voidAction?: VoidAction; onChanged?: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (sale.status === "voided") return <p className="mt-1 text-xs font-semibold text-destructive">Anulada: {sale.void_reason}</p>;
  if (!voidAction) return null;
  if (!open) return <button type="button" onClick={() => { setOpen(true); setReason(""); setError(null); }} className="mt-2 text-xs font-semibold text-destructive hover:underline">Anular venta</button>;
  return <form className="mt-2 grid gap-1" onSubmit={event => {
    event.preventDefault();
    startTransition(async () => {
      const result = await voidAction(sale.id, reason);
      if (!result.ok) { setError(result.error ?? "No se pudo anular."); return; }
      setOpen(false);
      if (onChanged) onChanged(); else router.refresh();
    });
  }}>
    <div className="flex flex-wrap gap-2">
      <input autoFocus required minLength={3} maxLength={300} value={reason} onChange={e => setReason(e.target.value)} placeholder="Motivo de la anulación" aria-label="Motivo de la anulación" className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2" />
      <button disabled={pending} className="h-9 rounded-md bg-destructive px-3 text-sm font-semibold text-white disabled:opacity-60">Anular y reponer stock</button>
      <button type="button" onClick={() => setOpen(false)} className="h-9 rounded-md px-3 text-sm font-semibold hover:bg-secondary">Cancelar</button>
    </div>
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
  </form>;
}
