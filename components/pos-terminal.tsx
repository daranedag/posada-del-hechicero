"use client";

import { Barcode, Check, LoaderCircle, Minus, PackagePlus, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { CreditPicker } from "@/components/credit-picker";
import { ProductThumb } from "@/components/product-thumb";
import { PrintVoucherButton, VoucherPrompt } from "@/components/voucher-print";
import { NamePriceForm, UnknownCode } from "@/components/unknown-code";
import type { LookupBarcode } from "@/lib/barcode-reference";
import {
  barcodePattern, mergePosInventory, normalizeBarcode, posCatalogVersions, posPaymentMethods, posUnits, salePaymentLabel, salePayments, searchPosCatalog, undoMinutes,
  type PosCatalogItem, type PosPaymentMethod, type PosSale,
} from "@/lib/pos";
import { mergeTerminalCredits, mergeTerminalSale, type PosTerminalSnapshot, type PosTerminalUpdate, type PosTerminalSaleResult, type PosTerminalVoidResult, type PosTerminalAssignResult } from "@/lib/pos-terminal";

const clp = (n: number) => new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" }).format(n);
const hour = (iso: string) => new Date(iso).toLocaleTimeString("es-CL", { timeZone: "America/Santiago", hour: "2-digit", minute: "2-digit" });

type CartLine =
  | { key: string; type: "product" | "pokemon-single"; id: string; name: string; quantity: number; price: number | null; manualPrice: string; stock: number | null; reserved: number }
  | { key: string; type: "free"; name: string; quantity: number; manualPrice: string };

const linePrice = (line: CartLine) => line.type !== "free" && line.price !== null ? line.price : Number(line.manualPrice || "0");
const input = "h-11 w-full rounded-lg border border-input bg-background px-3 text-base";

type VoidAction = (id: string, reason: string) => Promise<{ ok: boolean; error?: string }>;
class SessionExpired extends Error {}
async function terminalRequest<T>(endpoint: string, payload: unknown): Promise<T> {
  const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), cache: "no-store" });
  if (response.status === 401 || response.redirected) throw new SessionExpired("Tu acceso a la caja terminó.");
  return response.json() as Promise<T>;
}

export function PosTerminal({ snapshot, mode, lookup }: { snapshot: PosTerminalSnapshot; mode: "admin" | "seller"; lookup: LookupBarcode }) {
  const isAdmin = mode === "admin";
  const endpoint = isAdmin ? "/admin/caja/operaciones" : "/caja/operaciones";
  const router = useRouter();
  const [catalog, setCatalog] = useState(snapshot.inventory.items);
  const [todaySales, setTodaySales] = useState(snapshot.sales);
  const [credits, setCredits] = useState(snapshot.credits);
  const [initialSnapshot, setInitialSnapshot] = useState(snapshot);
  const [syncError, setSyncError] = useState(false);
  const catalogRef = useRef(catalog);
  const revision = useRef(0);
  const activeSync = useRef<number | null>(null);
  const mutating = useRef(false);
  const cashNumber = snapshot.cash?.number ?? null;
  // A genuine page refresh (e.g. another cashier closed the shift) supplies a
  // new initial snapshot. Preserve the cart, but replace these live sections.
  if (initialSnapshot !== snapshot) {
    setInitialSnapshot(snapshot);
    setCatalog(snapshot.inventory.items);
    setTodaySales(snapshot.sales);
    setCredits(snapshot.credits);
  }
  useEffect(() => { catalogRef.current = catalog; }, [catalog]);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [payment, setPayment] = useState<PosPaymentMethod | null>(null);
  // Pago dividido: null = un solo medio.
  const [split, setSplit] = useState<{ payment: PosPaymentMethod | null; amount: string } | null>(null);
  const [creditId, setCreditId] = useState<string | null>(null);
  const [receipt, setReceipt] = useState("");
  const [discount, setDiscount] = useState("");
  const [note, setNote] = useState("");
  const [cash, setCash] = useState("");
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [short, setShort] = useState<string[] | null>(null);
  // Se puede seguir escaneando: los códigos nuevos esperan en fila.
  const [codes, setCodes] = useState<string[]>([]);
  const unknownCode = codes[0];
  const [requestId, setRequestId] = useState<string | null>(null);
  const [free, setFree] = useState<{ name: string; price: string; quantity: string } | null>(null);
  const [pending, startTransition] = useTransition();
  // Venta recién cobrada: se ofrece su comprobante cuando llega en la lista de hoy.
  const [voucher, setVoucher] = useState<number | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const cartRef = useRef<HTMLElement>(null);
  const [cartVisible, setCartVisible] = useState(true);

  const quick = useMemo(() => catalog.filter(item => item.quick), [catalog]);
  const withoutStock = isAdmin ? catalog.filter(item => item.stock === null).length : 0;
  const results = useMemo(() => searchPosCatalog(catalog, query), [catalog, query]);
  // Prices and stock come from the latest authoritative per-item server response.
  const index = useMemo(() => new Map(catalog.map(item => [`${item.type}:${item.id}`, item])), [catalog]);
  const lines: CartLine[] = cart.map(line => {
    const item = line.type === "free" ? undefined : index.get(line.key);
    return item && line.type !== "free" ? { ...line, name: item.name, price: item.price, stock: item.stock, reserved: item.reserved } : line;
  });
  const subtotal = lines.reduce((sum, line) => sum + linePrice(line) * line.quantity, 0);
  const units = posUnits(lines);
  const voucherSale = voucher === null ? undefined : todaySales.find(sale => sale.number === voucher && sale.status === "completed");
  const discountValue = Math.min(Math.max(0, Math.round(Number(discount || "0"))), subtotal);
  const total = subtotal - discountValue;
  const missingPrice = lines.some(line => (line.type === "free" || line.price === null) && !/^\d{1,8}$/.test(line.manualPrice));
  const missingItem = lines.some(line => line.type !== "free" && !index.has(line.key));
  const blocked = !lines.length || missingPrice || missingItem || codes.length > 0;
  const held = lines.filter(line => line.type !== "free" && line.reserved > 0 && !!short?.includes(line.name)) as Extract<CartLine, { reserved: number }>[];
  const splitAmount = Number(split?.amount || "0");
  const splitReady = !split || (!!split.payment && split.payment !== payment && splitAmount > 0 && splitAmount < total);
  // El saldo a favor solo se ofrece si algún cliente tiene.
  const methods = (Object.keys(posPaymentMethods) as PosPaymentMethod[]).filter(method => method !== "saldo" || credits.length > 0);
  const usesCredit = payment === "saldo" || split?.payment === "saldo";
  const credit = usesCredit ? credits.find(option => option.id === creditId) ?? null : null;
  const creditDue = payment === "saldo" ? total - (split ? splitAmount : 0) : usesCredit ? splitAmount : 0;
  const creditReady = !usesCredit || (!!credit && creditDue > 0 && creditDue <= credit.balance);
  const cashDue = payment === "efectivo" ? total - (split ? splitAmount : 0) : split?.payment === "efectivo" ? splitAmount : 0;
  const change = cashDue > 0 && Number(cash) > 0 ? Number(cash) - cashDue : null;

  const applyInventory = useCallback((delta: PosTerminalUpdate["inventory"]) => {
    if (!delta.items.length && !delta.removed.length) return;
    catalogRef.current = mergePosInventory(catalogRef.current, delta);
    setCatalog(catalogRef.current);
  }, []);

  const sync = useCallback(async (force = false) => {
    if (mutating.current || (!force && activeSync.current !== null)) return;
    const ticket = ++revision.current;
    activeSync.current = ticket;
    try {
      const result = await terminalRequest<{ ok: boolean; snapshot?: PosTerminalSnapshot }>(endpoint, { op: "sync", versions: posCatalogVersions(catalogRef.current) });
      if (ticket !== revision.current) return;
      if (!result.ok || !result.snapshot) { setSyncError(true); return; }
      const fresh = result.snapshot;
      // Opening/closing the cash session changes the server-rendered controls.
      // Ordinary stock, sales and credit updates never refresh the page.
      if ((fresh.cash?.number ?? null) !== cashNumber) { router.refresh(); return; }
      applyInventory(fresh.inventory);
      setTodaySales(fresh.sales);
      setCredits(fresh.credits);
      setSyncError(false);
    } catch (error) {
      if (ticket !== revision.current) return;
      if (error instanceof SessionExpired) router.refresh(); else setSyncError(true);
    } finally { if (activeSync.current === ticket) activeSync.current = null; }
  }, [applyInventory, cashNumber, endpoint, router]);

  async function mutate<T extends { update?: PosTerminalUpdate }>(payload: unknown): Promise<T> {
    if (mutating.current) throw new Error("Ya hay una operación de caja en curso.");
    mutating.current = true;
    ++revision.current; // Ignore a sync response started before this write.
    let needsSync = false;
    try {
      const result = await terminalRequest<T>(endpoint, payload);
      if (result.update) {
        applyInventory(result.update.inventory);
        const sale = result.update.sale;
        if (sale) setTodaySales(current => mergeTerminalSale(current, sale));
        if (result.update.credits.length) setCredits(current => mergeTerminalCredits(current, result.update!.credits));
      } else needsSync = true;
      return result;
    } catch (error) {
      if (error instanceof SessionExpired) router.refresh(); else needsSync = true;
      throw error;
    } finally {
      mutating.current = false;
      if (needsSync) void sync(true);
    }
  }

  const voidSale: VoidAction = (id, reason) => mutate<PosTerminalVoidResult>({ op: "void", id, reason });

  // The terminal stays open all day. Compare row versions rather than reloading it.
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") void sync(); };
    document.addEventListener("visibilitychange", refresh);
    const timer = window.setInterval(refresh, 5 * 60_000);
    return () => { document.removeEventListener("visibilitychange", refresh); window.clearInterval(timer); };
  }, [sync]);

  useEffect(() => {
    if (!cartRef.current) return;
    const observer = new IntersectionObserver(([entry]) => setCartVisible(entry.isIntersecting), { rootMargin: "0px 0px -40%" });
    observer.observe(cartRef.current);
    return () => observer.disconnect();
  }, []);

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
      return [...lines, { key, type: item.type, id: item.id, name: item.name, quantity: 1, price: item.price, manualPrice: "", stock: item.stock, reserved: item.reserved }];
    });
    setQuery(""); setShort(null); setMessage(null); setVoucher(null);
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
      setCodes(current => current.includes(code) ? current : [...current, code]); setMessage(null);
    }
  }

  function setQuantity(key: string, quantity: number) {
    setCart(lines => quantity < 1 ? lines.filter(line => line.key !== key)
      : lines.map(line => line.key === key ? { ...line, quantity: Math.min(Math.floor(quantity), 999) } : line));
    setShort(null);
  }

  function clear() {
    setCart([]); setReceipt(""); setDiscount(""); setNote(""); setCash(""); setShort(null); setPayment(null); setSplit(null); setCreditId(null); setCodes([]);
    search.current?.focus();
  }

  function charge(allowShort = false) {
    if (blocked || pending || !payment || !splitReady || !creditReady) return;
    const id = requestId ?? crypto.randomUUID();
    setRequestId(id); setMessage(null); setShort(null);
    startTransition(async () => {
      let result: PosTerminalSaleResult;
      try {
        result = await mutate<PosTerminalSaleResult>({ op: "sell", input: {
          lines: lines.map(line => line.type === "free"
            ? { type: "free", name: line.name, quantity: line.quantity, unitPrice: Number(line.manualPrice) }
            : { type: line.type, id: line.id, quantity: line.quantity, ...(line.price === null ? { unitPrice: Number(line.manualPrice) } : {}) }),
          payment, ...(split?.payment ? { split: { payment: split.payment, amount: splitAmount } } : {}), ...(credit ? { creditCustomer: credit.id } : {}), receipt, discount: discountValue, note, allowShort, requestId: id, total,
        } });
      } catch {
        result = { ok: false, error: "Se cortó la conexión. La venta sigue aquí: aprieta Cobrar otra vez, no se registrará dos veces." };
      }
      if (!result.ok) {
        if (result.short?.length) setShort(result.short);
        else setMessage({ tone: "error", text: result.error });
        return;
      }
      setRequestId(null); setVoucher(result.number);
      if (result.total !== total) {
        // El primer intento sí llegó y la venta se modificó antes de reintentar.
        setMessage({ tone: "error", text: `La venta ya había quedado registrada antes del corte: N° ${result.number} por ${clp(result.total)}, sin tus últimos cambios. Cobra solo lo que falte.` });
        return;
      }
      setMessage({ tone: "ok", text: `Venta N° ${result.number} lista: ${clp(result.total)}${change !== null && change > 0 ? ` · Vuelto ${clp(change)}` : ""}${credit && result.creditLeft !== undefined ? ` · A ${credit.name} le quedan ${clp(result.creditLeft)} a favor` : ""}` });
      clear();
    });
  }

  function resolveCode() { setCodes(current => current.slice(1)); search.current?.focus(); }

  /** Vende el producto elegido y guarda su código. El vendedor solo puede si el producto no tiene uno. */
  function pickForCode(item: PosCatalogItem) {
    const code = unknownCode;
    if (item.type !== "product" || (!isAdmin && item.barcode)) { add(item); resolveCode(); return; }
    startTransition(async () => {
      const result = await mutate<PosTerminalAssignResult>({ op: "assign", id: item.id, barcode: code }).catch(() => ({ ok: false, message: "No se pudo guardar el código, pero el producto quedó en la venta." }));
      add(item); resolveCode();
      setMessage({ tone: result.ok ? "ok" : "error", text: result.message || "No se pudo guardar el código." });
    });
  }

  function addFree(name: string, price: number, quantity: number) {
    setCart(current => {
      const same = current.find(line => line.type === "free" && line.name === name && line.manualPrice === String(price));
      return same ? current.map(line => line === same ? { ...line, quantity: Math.min(line.quantity + quantity, 999) } : line)
        : [...current, { key: `free:${crypto.randomUUID()}`, type: "free", name, quantity, manualPrice: String(price) }];
    });
    setMessage(null); search.current?.focus();
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(380px,1fr)] xl:grid-rows-[auto_1fr] xl:items-start">
      <div className="grid gap-4">
        {withoutStock > 0 && <p className="text-sm text-muted-foreground">{withoutStock === 1 ? "1 producto todavía no tiene" : `${withoutStock} productos todavía no tienen`} stock cargado. Se pueden vender igual; cárgalo en «Llegadas y conteo».</p>}
        {syncError && <p role="status" className="text-sm text-destructive">No se pudieron sincronizar los últimos cambios. <button type="button" className="underline" onClick={() => void sync(true)}>Reintentar</button></p>}
        {missingItem && <p role="alert" className="text-sm text-destructive">Un producto de la venta ya no está disponible. Quítalo antes de cobrar.</p>}
        <div className="relative">
          <Barcode aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-6 -translate-y-1/2 text-link" />
          <input ref={search} autoFocus value={query} onChange={event => { setQuery(event.target.value); }}
            onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); onSearchEnter(); } }}
            aria-label="Escanea un código de barras o busca por nombre" placeholder="Escanea o escribe el nombre… (F2)"
            className="h-16 w-full rounded-xl border-2 border-primary bg-card pl-14 pr-4 text-xl shadow-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40" />
        </div>

        {message && <p role="status" className={`flex items-start gap-2 rounded-lg border p-3 text-sm font-semibold ${message.tone === "ok" ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" : "border-red-300 bg-red-50 text-red-950 dark:border-red-900 dark:bg-red-950/40 dark:text-red-100"}`}>
          {message.tone === "ok" ? <Check className="mt-0.5 size-4 shrink-0" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0" />}{message.text}</p>}
        {voucherSale && <VoucherPrompt sale={voucherSale} onClose={() => { setVoucher(null); search.current?.focus(); }} />}

        {unknownCode && <UnknownCode key={unknownCode} code={unknownCode} catalog={catalog} lookup={lookup} busy={pending} onPick={pickForCode} onDismiss={resolveCode}>
          {(reference, primary) => <NamePriceForm primary={primary} reference={reference} title="¿No está en la web? Véndelo igual" button="Agregar a la venta" busy={pending}
            onSubmit={(name, price) => { addFree(name, price, 1); resolveCode(); }} />}
        </UnknownCode>}

        {query.trim() && <ul className="grid gap-2" aria-label="Resultados">
          {results.length ? results.map(item => {
            const out = item.stock !== null && item.stock <= 0;
            return <li key={`${item.type}:${item.id}`}><button type="button" onClick={() => add(item)}
              className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-card p-3 text-left hover:border-primary focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
              <ProductThumb src={item.image} />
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
            Sin resultados. Si no está en la web, agrégalo con «Vender otra cosa».</li>}
        </ul>}

        {!query.trim() && quick.length > 0 && <section aria-label="Botones rápidos" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {quick.map(item => <button key={`${item.type}:${item.id}`} type="button" onClick={() => add(item)}
            className="grid min-h-16 content-center gap-0.5 rounded-xl border border-border bg-card px-3 py-2 text-left hover:border-primary focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
            <b className="break-words text-sm">{item.name}</b>
            <span className="text-xs tabular-nums text-muted-foreground">{item.price === null ? "Sin precio" : clp(item.price)}{item.stock !== null && item.stock <= 0 ? " · agotado" : ""}</span>
          </button>)}
        </section>}

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setFree(free ? null : { name: "", price: "", quantity: "1" })} className="pdh-button-secondary h-10 px-4"><PackagePlus className="size-4" /> Vender otra cosa</button>
        </div>
        {free && <form className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_90px_auto] sm:items-end"
          onSubmit={event => {
            event.preventDefault();
            if (!free.name.trim() || !/^\d{1,8}$/.test(free.price)) return;
            addFree(free.name.trim().slice(0, 160), Number(free.price), Math.max(1, Math.min(999, Number(free.quantity) || 1)));
            setFree(null);
          }}>
          <label className="grid gap-1 text-sm font-semibold">Producto<input required value={free.name} maxLength={160} onChange={e => setFree({ ...free, name: e.target.value })} className={input} placeholder="Ej.: Bebida 350 ml" /></label>
          <label className="grid gap-1 text-sm font-semibold">Precio<input required inputMode="numeric" value={free.price} onChange={e => setFree({ ...free, price: e.target.value.replace(/\D/g, "") })} className={input} /></label>
          <label className="grid gap-1 text-sm font-semibold">Cantidad<input inputMode="numeric" value={free.quantity} onChange={e => setFree({ ...free, quantity: e.target.value.replace(/\D/g, "") })} className={input} /></label>
          <button className="pdh-button-primary h-11 px-4">Agregar</button>
        </form>}
      </div>

      <section ref={cartRef} aria-label="Venta en curso" className="pdh-panel grid scroll-mt-4 gap-4 p-5 xl:sticky xl:top-6 xl:col-start-2 xl:row-span-2 xl:row-start-1">
        <div className="flex items-center justify-between"><h2 className="text-2xl">Venta en curso</h2>
          {cart.length > 0 && <button type="button" onClick={() => { clear(); setRequestId(null); }} className="text-sm font-semibold text-muted-foreground hover:text-foreground">Vaciar</button>}</div>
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
          {discountValue > 0 && <p className="flex justify-between"><span>Descuento</span><span className="tabular-nums">−{clp(discountValue)}</span></p>}
          <p className="mt-2 flex items-baseline justify-between"><span className="text-base font-semibold">Total</span><span className="text-4xl font-bold tabular-nums">{clp(total)}</span></p>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">¿Cómo paga?</legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-3">
            {methods.map(method => (
              <label key={method} className={`cursor-pointer rounded-lg border px-2 py-2.5 text-center text-sm font-semibold ${payment === method ? "border-primary bg-primary text-primary-foreground" : "border-input hover:bg-secondary"}`}>
                <input type="radio" name="pos-payment" value={method} checked={payment === method} onChange={() => setPayment(method)} className="sr-only" />{posPaymentMethods[method]}
              </label>))}
          </div>
        </fieldset>
        {payment && total > 1 && (split ? <div className="grid gap-2 rounded-lg border border-border p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Segundo medio de pago" value={split.payment ?? ""} onChange={e => setSplit({ ...split, payment: (e.target.value || null) as PosPaymentMethod | null })} className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-2">
              <option value="">¿Con qué más paga?</option>
              {methods.filter(method => method !== payment).map(method => <option key={method} value={method}>{posPaymentMethods[method]}</option>)}
            </select>
            <input inputMode="numeric" aria-label="Monto con el segundo medio" value={split.amount} placeholder="$" onChange={e => setSplit({ ...split, amount: e.target.value.replace(/\D/g, "").slice(0, 8) })} className="h-10 w-28 rounded-md border border-input bg-background px-2 text-right tabular-nums" />
          </div>
          <div className="flex items-center justify-between gap-3"><span>{posPaymentMethods[payment]}: <b className="tabular-nums">{clp(Math.max(0, total - splitAmount))}</b></span>
            <button type="button" onClick={() => setSplit(null)} className="font-semibold text-muted-foreground hover:text-foreground">Quitar</button></div>
        </div> : <button type="button" onClick={() => setSplit({ payment: null, amount: "" })} className="justify-self-start text-sm font-semibold text-link hover:underline">Pagar con dos medios</button>)}
        {usesCredit && <CreditPicker credits={credits} selected={credit} onSelect={setCreditId} />}
        {credit && creditDue > credit.balance && <div className="grid gap-2 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
          <p>El saldo no alcanza: faltan <b>{clp(creditDue - credit.balance)}</b>.</p>
          {payment === "saldo" && !split && <button type="button" onClick={() => setSplit({ payment: null, amount: String(total - credit.balance) })} className="pdh-button-secondary h-10 justify-self-start px-4">Usar los {clp(credit.balance)} y pagar el resto con otro medio</button>}
        </div>}
        {(payment === "efectivo" || split?.payment === "efectivo") && <label className="flex items-center justify-between gap-3 text-sm">Efectivo recibido
          <span className="flex items-center gap-3">
            <input inputMode="numeric" value={cash} placeholder="$" onChange={e => setCash(e.target.value.replace(/\D/g, "").slice(0, 8))} className="h-9 w-28 rounded-md border border-input bg-background px-2 text-right tabular-nums" />
            {change !== null && <b className={`tabular-nums ${change < 0 ? "text-destructive" : ""}`}>{change < 0 ? `Faltan ${clp(-change)}` : `Vuelto ${clp(change)}`}</b>}
          </span></label>}
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold text-muted-foreground hover:text-foreground">Más opciones</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            {isAdmin && <label className="grid gap-1 font-semibold">Descuento en pesos<input inputMode="numeric" value={discount} placeholder="0" onChange={e => setDiscount(e.target.value.replace(/\D/g, "").slice(0, 8))} className={input} /></label>}
            <label className="grid gap-1 font-semibold">N° de boleta<input value={receipt} maxLength={40} onChange={e => setReceipt(e.target.value)} className={input} /></label>
            <label className="grid gap-1 font-semibold">Nota<input value={note} maxLength={300} onChange={e => setNote(e.target.value)} className={input} /></label>
          </div>
        </details>

        {short && <div role="alert" className="grid gap-3 rounded-lg border-2 border-amber-400 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
          <p>Según el sistema no queda suficiente de <b>{short.join(", ")}</b>. ¿Lo tienes en la mano?</p>
          {held.length > 0 && <p className="font-semibold">Ojo: {held.map(line => `hay ${line.reserved} de «${line.name}»`).join(" y ")} con pedido online. Si es esa unidad, no la vendas.</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => charge(true)} className="pdh-button-primary h-11 px-4">Sí, vender</button>
            <button type="button" onClick={() => setShort(null)} className="pdh-button-secondary h-11 px-4">No, revisar</button>
          </div>
        </div>}

        {!short && <button id="pos-charge" type="button" disabled={blocked || !payment || !splitReady || !creditReady || pending} onClick={() => charge(false)}
          className="pdh-button-primary h-14 text-lg disabled:opacity-50">
          {pending ? <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" /> : null}
          {pending ? "Registrando…" : codes.length ? "Falta resolver un código nuevo" : missingPrice ? "Falta escribir un precio" : lines.length && !payment ? "Elige cómo paga" : usesCredit && !credit ? "Elige el cliente" : !splitReady ? "Completa el pago dividido" : !creditReady ? "El saldo no alcanza" : `Cobrar ${clp(total)}`}
        </button>}
      </section>

      <div className="xl:col-start-1 xl:row-start-2">
        <TodaySales title={isAdmin ? "Ventas de hoy" : "Mis ventas de hoy"} sales={todaySales} voidAction={isAdmin ? voidSale : undefined} undoAction={isAdmin ? undefined : voidSale} onChanged={() => { setMessage({ tone: "ok", text: "Venta anulada. El stock volvió." }); }} />
      </div>

      {/* En pantallas chicas la venta queda más abajo: esta barra muestra que el producto sí se agregó. */}
      {lines.length > 0 && !cartVisible && <button type="button" onClick={() => cartRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
        className="pdh-button-primary fixed inset-x-4 bottom-4 z-40 h-14 justify-between px-5 text-base shadow-lg xl:hidden">
        <span>Ver venta · {units} {units === 1 ? "producto" : "productos"}</span><b className="tabular-nums">{clp(total)}</b></button>}
    </div>
  );
}

/** Hora del navegador, actualizada cada 10 segundos. null hasta que la página carga. */
function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0), timer = window.setInterval(tick, 10_000);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, []);
  return now;
}

function TodaySales({ title, sales, voidAction, undoAction, onChanged }: { title: string; sales: PosSale[]; voidAction?: VoidAction; undoAction?: VoidAction; onChanged: () => void }) {
  const now = useNow();
  const valid = sales.filter(sale => sale.status === "completed");
  // Vienen de la más nueva a la más antigua: solo la primera se puede deshacer.
  const canUndo = (sale: PosSale) => sale === sales[0] && now !== null && now - Date.parse(sale.created_at) < undoMinutes * 60_000;
  return (
    <section className="pdh-panel p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl">{title}</h2>
        <p className="text-sm text-muted-foreground">{valid.length} {valid.length === 1 ? "venta" : "ventas"} · <b className="text-foreground">{clp(valid.reduce((s, sale) => s + sale.total_clp, 0))}</b></p>
      </div>
      <ul className="mt-3 grid gap-2">
        {sales.length ? sales.map(sale => <li key={sale.id} className={`rounded-lg border border-border p-3 text-sm ${sale.status === "voided" ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <span className="min-w-0"><b>N° {sale.number}</b> · {hour(sale.created_at)} · {salePaymentLabel(sale)}{sale.receipt_number ? ` · Boleta ${sale.receipt_number}` : ""}{sale.seller_name ? ` · ${sale.seller_name}` : ""}</span>
            <b className={`tabular-nums ${sale.status === "voided" ? "line-through" : ""}`}>{clp(sale.total_clp)}</b>
          </div>
          <p className="mt-1 text-muted-foreground">{sale.items.map(item => `${item.quantity}× ${item.name}`).join(" · ")}</p>
          {sale.status === "completed" && <PrintVoucherButton sale={sale} />}
          <PosVoidSale sale={sale} voidAction={voidAction ?? (canUndo(sale) ? undoAction : undefined)} undo={!voidAction} onChanged={onChanged} />
        </li>) : <li className="text-sm text-muted-foreground">Todavía no hay ventas hoy.</li>}
      </ul>
    </section>
  );
}

/** Anular una venta: pide motivo y repone el stock que se descontó. */
export function PosVoidSale({ sale, voidAction, undo = false, onChanged }: { sale: PosSale; voidAction?: VoidAction; undo?: boolean; onChanged?: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (sale.status === "voided") return <p className="mt-1 text-xs font-semibold text-destructive">Anulada: {sale.void_reason}</p>;
  if (!voidAction) return null;
  if (!open) return <button type="button" onClick={() => { setOpen(true); setReason(""); setError(null); }} className="mt-2 text-xs font-semibold text-destructive hover:underline">{undo ? "Deshacer venta" : "Anular venta"}</button>;
  const paid = salePayments(sale), cash = paid.find(part => part.method === "efectivo")?.amount ?? 0;
  return <form className="mt-2 grid gap-1" onSubmit={event => {
    event.preventDefault();
    startTransition(async () => {
      const result = await voidAction(sale.id, reason).catch(() => ({ ok: false, error: "Se cortó la conexión. Inténtalo otra vez." }));
      if (!result.ok) { setError(result.error ?? "No se pudo anular."); return; }
      setOpen(false);
      if (onChanged) onChanged(); else router.refresh();
    });
  }}>
    {cash > 0 && <p className="font-semibold">Devuelve {clp(cash)} en efectivo al cliente.</p>}
    {paid.some(part => part.method === "debito" || part.method === "credito") && <p className="font-semibold">Anula también el pago en la máquina de tarjetas: desde aquí no se devuelve.</p>}
    {paid.some(part => part.method === "transferencia") && <p className="font-semibold">La transferencia se devuelve aparte: desde aquí no se devuelve.</p>}
    <div className="flex flex-wrap gap-2">
      <input autoFocus required minLength={3} maxLength={300} value={reason} onChange={e => setReason(e.target.value)} placeholder="Motivo" aria-label="Motivo de la anulación" className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2" />
      <button disabled={pending} className="h-9 rounded-md bg-destructive px-3 text-sm font-semibold text-white disabled:opacity-60">{undo ? "Deshacer" : "Anular"} y reponer stock</button>
      <button type="button" onClick={() => setOpen(false)} className="h-9 rounded-md px-3 text-sm font-semibold hover:bg-secondary">Cancelar</button>
    </div>
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
  </form>;
}
