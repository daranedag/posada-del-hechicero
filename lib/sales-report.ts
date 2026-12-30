import { brand } from "@/lib/brand";
import { emailTables, type EmailRow, type EmailSection } from "@/lib/cash-email";
import { marginPercent, type MarginSummary } from "@/lib/margin";
import { color, layout } from "@/lib/order-email";
import { addDays, reportChannels, reportPaymentMethods, type PosCatalogItem, type PosSummary, type ReportChannel } from "@/lib/pos";
import { clp } from "@/lib/shop";

export interface ReportPeriod { kind: "semanal" | "mensual"; from: string; to: string }
const maxProducts = 10;

/** Qué resúmenes tocan hoy: el lunes, la semana de lunes a domingo; el día 1, el mes que terminó. */
export function duePeriods(today: string): ReportPeriod[] {
  const yesterday = addDays(today, -1), due: ReportPeriod[] = [];
  if (new Date(`${today}T12:00:00Z`).getUTCDay() === 1) due.push({ kind: "semanal", from: addDays(today, -7), to: yesterday });
  if (today.endsWith("-01")) due.push({ kind: "mensual", from: `${yesterday.slice(0, 7)}-01`, to: yesterday });
  return due;
}

export function previousPeriod({ kind, from }: ReportPeriod) {
  const to = addDays(from, -1);
  return { from: kind === "semanal" ? addDays(from, -7) : `${to.slice(0, 7)}-01`, to };
}

/** Productos con stock y sin ventas en el período, de mayor a menor valor detenido. */
export const unsoldProducts = (catalog: PosCatalogItem[], sold: Map<string, number>) => catalog
  .filter(item => item.type === "product" && (item.stock ?? 0) > 0 && !sold.has(item.id))
  .map(item => ({ name: item.name, units: item.stock!, value: item.stock! * (item.price ?? 0) }))
  .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "es"));

export interface SalesReport {
  period: ReportPeriod;
  summary: PosSummary;
  /** null = sin ventas registradas en el período anterior: no hay con qué comparar. */
  previousTotal: number | null;
  margin: MarginSummary;
  unsold: { name: string; units: number; value: number }[];
  restock: number;
}

const day = (value: string) => `${value.slice(8)}-${value.slice(5, 7)}-${value.slice(0, 4)}`;

export function salesReportEmail({ period, summary, previousTotal, margin, unsold, restock }: SalesReport) {
  const weekly = period.kind === "semanal", percent = marginPercent(margin);
  const month = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${period.from}T12:00:00Z`));
  const title = weekly ? "Resumen de la semana" : `Resumen de ${month}`, range = `${day(period.from)} al ${day(period.to)}`;
  const change = previousTotal ? Math.round((summary.total - previousTotal) / previousTotal * 100) : null, before = weekly ? "la semana anterior" : "el mes anterior";
  const status = change === null ? "Sin comparación" : change === 0 ? `Igual que ${before}` : `${Math.abs(change)} % ${change > 0 ? "más" : "menos"} que ${before}`;
  const sections: EmailSection[] = [
    { title: "Ventas", rows: [["Total vendido", clp(summary.total)], ["Ventas", String(summary.count)], ["Promedio por venta", clp(summary.average)],
      ...(Object.keys(reportChannels) as ReportChannel[]).filter(key => summary.channels[key].count).map((key): EmailRow => [reportChannels[key], clp(summary.channels[key].total)]),
      ...(previousTotal === null ? [] : [[`Total de ${before}`, clp(previousTotal)] as EmailRow]),
      ...(summary.voidedCount ? [["Anuladas o reembolsadas", `${summary.voidedCount} · ${clp(summary.voidedTotal)}`] as EmailRow] : [])] },
    ...(margin.revenue > 0 ? [{ title: "Ganancia bruta (venta menos costo)", rows: [["Ganancia", `${clp(margin.profit)}${percent === null ? "" : ` · ${percent} %`}`], ["Costo de lo vendido", clp(margin.cost)],
      ...(margin.unknown > 0 ? [["Vendido sin costo cargado (no incluido)", clp(margin.unknown)] as EmailRow] : [])] as EmailRow[] }] : []),
    ...(summary.payments.length ? [{ title: "Medios de pago", rows: summary.payments.map((pay): EmailRow => [reportPaymentMethods[pay.method], clp(pay.total)]) }] : []),
    ...(summary.products.length ? [{ title: "Lo más vendido", rows: summary.products.slice(0, maxProducts).map((item): EmailRow => [`${item.units} × ${item.name}`, clp(item.total)]) }] : []),
    ...(unsold.length ? [{ title: "Lo que no se movió", rows: [...unsold.slice(0, maxProducts).map((item): EmailRow => [`${item.units} × ${item.name}`, clp(item.value)]),
      ...(unsold.length > maxProducts ? [[`Y ${unsold.length - maxProducts} productos más`, clp(unsold.slice(maxProducts).reduce((sum, item) => sum + item.value, 0))] as EmailRow] : [])] }] : []),
    ...(restock ? [{ title: "Por reponer", rows: [[`Detalle en ${brand.website}/admin/reposicion`, restock === 1 ? "1 producto" : `${restock} productos`] as EmailRow] }] : []),
  ];
  const intro = [`Del ${range}, local y online.`, ...(margin.revenue > 0 ? ["La ganancia no descuenta comisiones, sueldos ni otros gastos."] : [])];
  const accent = change === null || change === 0 ? color.lavender : change > 0 ? color.success : color.yellow;
  return {
    subject: `${title}: ${clp(summary.total)} vendidos${change === null ? "" : ` (${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change)} %)`}`,
    html: layout(title, status, accent, intro, emailTables(sections, { "Total vendido": color.gold, Ganancia: color.success }), ""),
    text: [title, status, ...intro, ...sections.map(section => [section.title, ...section.rows.map(([label, value]) => `- ${label}: ${value}`)].join("\n"))].join("\n\n"),
  };
}
