import { z } from "zod";

/** Caja de la tienda física: tipos y reglas compartidas por el servidor y la pantalla de venta. */
export const posPaymentMethods = {
  efectivo: "Efectivo",
  debito: "Débito",
  credito: "Crédito",
  transferencia: "Transferencia",
  saldo: "Saldo a favor",
  otro: "Otro",
} as const;
export type PosPaymentMethod = keyof typeof posPaymentMethods;
/** Los reportes suman además los pedidos pagados en la tienda online. */
export const reportPaymentMethods = { ...posPaymentMethods, mercadopago: "Mercado Pago (online)" } as const;
export type ReportPaymentMethod = keyof typeof reportPaymentMethods;
export const reportChannels = { tienda: "Local", online: "Online" } as const;
export type ReportChannel = keyof typeof reportChannels;
/** Plazo del vendedor para deshacer su última venta. */
export const undoMinutes = 5;
export const posMaxLines = 60;
export const posMaxQuantity = 999;
export const barcodePattern = /^[0-9A-Za-z._-]{1,64}$/;

/** Producto vendible en caja. `stock` null = stock sin cargar: se vende sin descontar. */
export interface PosCatalogItem {
  type: "product" | "pokemon-single";
  id: string;
  name: string;
  detail: string;
  barcode: string | null;
  price: number | null;
  stock: number | null;
  reserved: number;
  published: boolean;
  image?: string | null;
  /** Avisar cuando queden estas unidades o menos; null = solo al agotarse. */
  minStock?: number | null;
  /** Botón directo en la caja. */
  quick?: boolean;
  /** PostgreSQL row version used only for incremental terminal synchronization. */
  version?: string;
}

export type PosItemRef = Pick<PosCatalogItem, "type" | "id">;
export type PosItemVersion = PosItemRef & { version: string };
export interface PosInventoryDelta { items: PosCatalogItem[]; removed: PosItemRef[] }
export const posCatalogKey = (item: PosItemRef) => `${item.type}:${item.id}`;
export const posVersionSchema = z.array(z.object({ type: z.enum(["product", "pokemon-single"]), id: z.string().uuid(), version: z.string().regex(/^\d{1,10}$/) })).max(10_000);

/** Absolute server values make sale retries and concurrent updates idempotent. */
export function mergePosInventory(catalog: PosCatalogItem[], delta: PosInventoryDelta) {
  const next = new Map(catalog.map(item => [posCatalogKey(item), item]));
  for (const item of delta.removed) next.delete(posCatalogKey(item));
  for (const item of delta.items) next.set(posCatalogKey(item), item);
  return [...next.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
}

export function posCatalogVersions(catalog: PosCatalogItem[]): PosItemVersion[] {
  return catalog.flatMap(({ type, id, version }) => version ? [{ type, id, version }] : []);
}

export interface PosLine {
  type: "product" | "pokemon-single" | "free";
  id: string | null;
  name: string;
  quantity: number;
  unit_price_clp: number;
  stock_taken: number;
}

export interface PosSale {
  id: string;
  number: number;
  created_at: string;
  seller_name: string;
  items: PosLine[];
  subtotal_clp: number;
  discount_clp: number;
  total_clp: number;
  payment_method: ReportPaymentMethod;
  /** Solo en pagos divididos. */
  payments?: { method: PosPaymentMethod; amount: number }[] | null;
  /** Pedido online: number es 0 y order_id identifica el pedido. */
  channel: ReportChannel;
  order_id?: string;
  receipt_number: string;
  note: string;
  status: "completed" | "voided";
  voided_at: string | null;
  void_reason: string;
}

const uuid = z.string().uuid();
const price = z.number().int().min(0).max(99_999_999);
const paymentMethod = z.enum(["efectivo", "debito", "credito", "transferencia", "saldo", "otro"]);
export const posSaleSchema = z.object({
  lines: z.array(z.discriminatedUnion("type", [
    z.object({ type: z.enum(["product", "pokemon-single"]), id: uuid, quantity: z.number().int().min(1).max(posMaxQuantity), unitPrice: price.optional() }),
    z.object({ type: z.literal("free"), name: z.string().trim().min(1).max(160), quantity: z.number().int().min(1).max(posMaxQuantity), unitPrice: price }),
  ])).min(1).max(posMaxLines),
  payment: paymentMethod,
  /** Pago dividido: cuánto se paga con un segundo medio; el resto va con `payment`. */
  split: z.object({ payment: paymentMethod, amount: price.min(1) }).optional(),
  /** Cliente que paga con su saldo a favor. */
  creditCustomer: uuid.optional(),
  receipt: z.string().trim().max(40),
  discount: price,
  note: z.string().trim().max(300),
  allowShort: z.boolean(),
  /** Identifica el intento de cobro: repetirlo tras un corte no registra otra venta. */
  requestId: uuid,
  /** Total que vio quien cobra. Si la web tiene otro precio, la venta no se registra. */
  total: price,
});
export type PosSaleInput = z.infer<typeof posSaleSchema>;

export type PosSaleResult =
  | { ok: true; number: number; total: number; short: string[]; creditLeft?: number }
  | { ok: false; error: string; short?: string[] };

export const posLineTotal = (line: { quantity: number; unit_price_clp: number }) => line.quantity * line.unit_price_clp;
export const posUnits = (items: { quantity: number }[]) => items.reduce((sum, line) => sum + line.quantity, 0);

/** Normaliza lo que manda un lector de códigos (algunos agregan espacios o saltos). */
export const normalizeBarcode = (value: string) => value.trim().replace(/\s+/g, "");

/** Busca primero por código exacto y luego por todas las palabras del nombre o detalle. */
export function searchPosCatalog(items: PosCatalogItem[], query: string, limit = 12) {
  const code = normalizeBarcode(query);
  if (!code) return [];
  const exact = items.filter(item => item.barcode && item.barcode.toLowerCase() === code.toLowerCase());
  if (exact.length) return exact;
  const fold = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const words = fold(query).split(/\s+/).filter(Boolean);
  return items
    .filter(item => { const haystack = fold(`${item.name} ${item.detail} ${item.barcode ?? ""}`); return words.every(word => haystack.includes(word)); })
    .sort((a, b) => Number((b.stock ?? 1) > 0) - Number((a.stock ?? 1) > 0) || a.name.localeCompare(b.name, "es"))
    .slice(0, limit);
}

/** Fecha YYYY-MM-DD en Chile. */
export function chileDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function addDays(day: string, amount: number) {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + amount));
  return date.toISOString().slice(0, 10);
}

/** Tramos rápidos del historial, calculados en hora de Chile. */
export function posRangePreset(preset: string, today = chileDay()): { from: string; to: string } | null {
  const [y, m] = today.split("-").map(Number);
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  switch (preset) {
    case "hoy": return { from: today, to: today };
    case "ayer": { const d = addDays(today, -1); return { from: d, to: d }; }
    case "semana": return { from: addDays(today, -((weekday + 6) % 7)), to: today };
    case "mes": return { from: `${today.slice(0, 7)}-01`, to: today };
    case "mes-anterior": {
      const first = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
      return { from: first, to: addDays(`${today.slice(0, 7)}-01`, -1) };
    }
    case "30-dias": return { from: addDays(today, -29), to: today };
    case "anio": return { from: `${y}-01-01`, to: today };
    default: return null;
  }
}

export const posRangePresets = [
  ["hoy", "Hoy"], ["ayer", "Ayer"], ["semana", "Esta semana"], ["mes", "Este mes"],
  ["mes-anterior", "Mes anterior"], ["30-dias", "Últimos 30 días"], ["anio", "Este año"],
] as const;

/** CSV con separador punto y coma, que Excel en español abre en columnas. */
export function toCsv(rows: (string | number)[][]) {
  const cell = (value: string | number) => {
    const text = String(value);
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /[;"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "\uFEFF" + rows.map(row => row.map(cell).join(";")).join("\r\n");
}

export interface PosFilter {
  preset: string;
  from: string;
  to: string;
  hourFrom: string;
  hourTo: string;
  channel: ReportChannel | "";
  payment: string;
  seller: string;
  query: string;
  voided: boolean;
}

const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const hourPattern = /^([01]\d|2[0-3]):[0-5]\d$/;
type Params = Record<string, string | string[] | undefined>;
const first = (params: Params, key: string) => { const value = params[key]; return (Array.isArray(value) ? value[0] : value ?? "").trim(); };

/** Lee los filtros del historial desde la URL. Sin fechas válidas usa "hoy"; tramos de más de 400 días se recortan. */
export function parsePosFilter(params: Params, today = chileDay()): PosFilter {
  let preset = first(params, "tramo");
  let from = first(params, "desde"), to = first(params, "hasta");
  const range = posRangePreset(preset, today);
  if (range) ({ from, to } = range);
  else if (dayPattern.test(from) && dayPattern.test(to) && !Number.isNaN(Date.parse(from)) && !Number.isNaN(Date.parse(to))) preset = "personalizado";
  else { preset = "hoy"; from = today; to = today; }
  if (from > to) [from, to] = [to, from];
  if (from < addDays(to, -400)) from = addDays(to, -400);
  const hourFrom = first(params, "hora-desde"), hourTo = first(params, "hora-hasta");
  const payment = first(params, "pago"), channel = first(params, "canal");
  return {
    preset, from, to,
    hourFrom: hourPattern.test(hourFrom) ? hourFrom : "",
    hourTo: hourPattern.test(hourTo) ? hourTo : "",
    channel: channel in reportChannels ? channel as ReportChannel : "",
    payment: payment in reportPaymentMethods ? payment : "",
    seller: first(params, "vendedor").slice(0, 120),
    query: first(params, "buscar").slice(0, 80),
    voided: first(params, "anuladas") === "1",
  };
}

export function posFilterQuery(filter: PosFilter, extra: Record<string, string> = {}) {
  const query = new URLSearchParams();
  if (filter.preset !== "personalizado") query.set("tramo", filter.preset);
  else { query.set("desde", filter.from); query.set("hasta", filter.to); }
  if (filter.hourFrom) query.set("hora-desde", filter.hourFrom);
  if (filter.hourTo) query.set("hora-hasta", filter.hourTo);
  if (filter.channel) query.set("canal", filter.channel);
  if (filter.payment) query.set("pago", filter.payment);
  if (filter.seller) query.set("vendedor", filter.seller);
  if (filter.query) query.set("buscar", filter.query);
  if (filter.voided) query.set("anuladas", "1");
  for (const [key, value] of Object.entries(extra)) query.set(key, value);
  return query.toString();
}

const chileParts = (iso: string) => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? "";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, hour: get("hour") };
};

export const salePayments = (sale: PosSale): { method: ReportPaymentMethod; amount: number }[] => sale.payments ?? [{ method: sale.payment_method, amount: sale.total_clp }];
export const salePaymentLabel = (sale: PosSale) => salePayments(sale).map(part => reportPaymentMethods[part.method]).join(" + ");

export interface PosSummary {
  total: number;
  count: number;
  average: number;
  units: number;
  discounts: number;
  voidedCount: number;
  voidedTotal: number;
  bucket: "hora" | "dia" | "mes";
  series: { key: string; label: string; total: number; count: number }[];
  channels: Record<ReportChannel, { total: number; count: number }>;
  payments: { method: ReportPaymentMethod; total: number; count: number }[];
  products: { key: string; name: string; type: PosLine["type"]; units: number; total: number }[];
}

/** Resume ventas de un tramo: totales, serie por hora/día/mes, medios de pago y productos. Las anuladas no suman. */
export function summarizePosSales(sales: PosSale[], from: string, to: string): PosSummary {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  const bucket: PosSummary["bucket"] = days <= 1 ? "hora" : days <= 62 ? "dia" : "mes";
  const valid = sales.filter(sale => sale.status === "completed");
  const series = new Map<string, { key: string; label: string; total: number; count: number }>();
  if (bucket === "dia") for (let day = from; day <= to; day = addDays(day, 1)) series.set(day, { key: day, label: day.slice(8) + "/" + day.slice(5, 7), total: 0, count: 0 });
  if (bucket === "mes") for (let day = `${from.slice(0, 7)}-01`; day <= to; day = addDays(`${day.slice(0, 7)}-28`, 4).slice(0, 7) + "-01") series.set(day.slice(0, 7), { key: day.slice(0, 7), label: day.slice(5, 7) + "/" + day.slice(2, 4), total: 0, count: 0 });
  const payments = new Map<ReportPaymentMethod, { method: ReportPaymentMethod; total: number; count: number }>();
  const products = new Map<string, PosSummary["products"][number]>();
  const channels = { tienda: { total: 0, count: 0 }, online: { total: 0, count: 0 } };
  let units = 0, discounts = 0;
  for (const sale of valid) {
    const { day, hour } = chileParts(sale.created_at);
    const key = bucket === "hora" ? hour : bucket === "dia" ? day : day.slice(0, 7);
    const point = series.get(key) ?? { key, label: bucket === "hora" ? `${hour}:00` : key, total: 0, count: 0 };
    point.total += sale.total_clp; point.count += 1; series.set(key, point);
    for (const part of salePayments(sale)) {
      const pay = payments.get(part.method) ?? { method: part.method, total: 0, count: 0 };
      pay.total += part.amount; pay.count += 1; payments.set(part.method, pay);
    }
    discounts += sale.discount_clp;
    channels[sale.channel].total += sale.total_clp; channels[sale.channel].count += 1;
    for (const item of sale.items) {
      units += item.quantity;
      const productKey = item.id ? `${item.type}:${item.id}` : `free:${item.name.toLowerCase()}`;
      const product = products.get(productKey) ?? { key: productKey, name: item.name, type: item.type, units: 0, total: 0 };
      product.units += item.quantity; product.total += posLineTotal(item); products.set(productKey, product);
    }
  }
  const total = valid.reduce((sum, sale) => sum + sale.total_clp, 0);
  const voided = sales.filter(sale => sale.status === "voided");
  return {
    total, count: valid.length, average: valid.length ? Math.round(total / valid.length) : 0, units, discounts,
    voidedCount: voided.length, voidedTotal: voided.reduce((sum, sale) => sum + sale.total_clp, 0), bucket, channels,
    series: [...series.values()].sort((a, b) => a.key.localeCompare(b.key)),
    payments: [...payments.values()].sort((a, b) => b.total - a.total),
    products: [...products.values()].sort((a, b) => b.total - a.total || b.units - a.units),
  };
}
