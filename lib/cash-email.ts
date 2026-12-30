import type { CashSession } from "@/lib/cash";
import { formatChileDate } from "@/lib/dates";
import { color, escapeHtml, layout } from "@/lib/order-email";
import { posPaymentMethods, type PosPaymentMethod } from "@/lib/pos";
import { clp } from "@/lib/shop";

export interface CashReport {
  session: CashSession;
  /** Lo vendido en el turno, de mayor a menor. */
  products: { name: string; units: number; total: number }[];
  /** Pedidos online pagados ese día: no pasan por el cajón. */
  online: { count: number; total: number };
}

const maxProducts = 10;
export type EmailRow = [label: string, value: string];
export interface EmailSection { title: string; rows: EmailRow[] }
type Row = EmailRow;

/** Tablas de los correos de la caja. `strong`: filas destacadas y su color. */
export const emailTables = (sections: EmailSection[], strong: Record<string, string>) => sections.map(section => `<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:16px;border:1px solid ${color.border};border-radius:10px;background-color:${color.surface};color:${color.text};font-size:14px;">
    <tr><td colspan="2" style="padding:14px 16px 8px;color:${color.lavender};font-weight:bold;">${escapeHtml(section.title)}</td></tr>
    ${section.rows.map(([label, value]) => `<tr><td style="padding:8px 16px;border-top:1px solid ${color.border};line-height:1.5;overflow-wrap:anywhere;${strong[label] ? "font-weight:bold;" : ""}">${escapeHtml(label)}</td><td align="right" style="padding:8px 16px;border-top:1px solid ${color.border};white-space:nowrap;${strong[label] ? `font-weight:bold;color:${strong[label]};` : ""}">${escapeHtml(value)}</td></tr>`).join("")}</table>`).join("");

/** Resumen de un turno. Cerrado: con la diferencia de caja. Abierto: aviso de que nadie la cerró. */
export function cashReportEmail({ session, products, online }: CashReport) {
  const closed = session.closedAt !== null && session.counted !== null;
  const difference = closed ? session.counted! - session.expected : 0;
  const sold = Object.values(session.totals.payments).reduce<number>((sum, value) => sum + (value ?? 0), 0);
  const balance = difference === 0 ? "cuadra" : difference < 0 ? `faltan ${clp(-difference)}` : `sobran ${clp(difference)}`;
  const title = closed ? `Cierre de caja N° ${session.number}` : `La caja N° ${session.number} quedó abierta`;
  const subject = closed ? `${title}: ${clp(sold)} vendidos, ${balance}` : `${title}: ${clp(sold)} vendidos`;

  const sections: EmailSection[] = [
    { title: "Ventas en el local", rows: [["Total vendido", clp(sold)], ["Ventas", String(session.totals.sales)],
      ...(Object.keys(posPaymentMethods) as PosPaymentMethod[]).filter(method => session.totals.payments[method]).map((method): Row => [posPaymentMethods[method], clp(session.totals.payments[method]!)])] },
    { title: "Efectivo", rows: [["Inicial", clp(session.opening)], ["Ventas en efectivo", clp(session.totals.payments.efectivo ?? 0)],
      ...session.movements.map((move): Row => [`${move.kind === "ingreso" ? "Ingreso" : "Retiro"}: ${move.reason} (${move.userName})`, `${move.kind === "ingreso" ? "+" : "−"}${clp(move.amount)}`]),
      ...(session.totals.refunds ? [["Devoluciones de otros turnos", `−${clp(session.totals.refunds)}`] as Row] : []),
      ["Debe haber", clp(session.expected)], ...(closed ? [["Contado", clp(session.counted!)], ["Diferencia", difference === 0 ? "$0" : `${difference < 0 ? "−" : "+"}${clp(Math.abs(difference))}`]] as Row[] : [])] },
    ...(session.voids.length ? [{ title: "Ventas anuladas", rows: session.voids.map((item): Row => [`N° ${item.number} · ${item.bySeller ? "deshecha" : "anulada"} por ${item.name}${item.reason ? `: ${item.reason}` : ""}`, clp(item.total)]) }] : []),
    ...(products.length ? [{ title: "Lo más vendido", rows: [...products.slice(0, maxProducts).map((item): Row => [`${item.units} × ${item.name}`, clp(item.total)]),
      ...(products.length > maxProducts ? [[`Y ${products.length - maxProducts} productos más`, clp(products.slice(maxProducts).reduce((sum, item) => sum + item.total, 0))] as Row] : [])] }] : []),
    ...(online.count ? [{ title: "Pedidos online pagados ese día", rows: [[online.count === 1 ? "1 pedido" : `${online.count} pedidos`, clp(online.total)] as Row] }] : []),
  ];
  const intro = [
    closed ? `Abrió ${session.openedBy} el ${formatChileDate(session.openedAt)} y cerró ${session.closedBy} el ${formatChileDate(session.closedAt!)}.`
      : `La abrió ${session.openedBy} el ${formatChileDate(session.openedAt)} y nadie la ha cerrado. Ciérrala contando el efectivo para que las ventas de hoy no se mezclen.`,
    ...(session.note ? [`Nota del cierre: ${session.note}`] : []),
  ];
  const accent = !closed ? color.yellow : difference === 0 ? color.success : color.alert;
  const status = !closed ? "Sin cerrar" : difference === 0 ? "La caja cuadra" : balance[0].toUpperCase() + balance.slice(1);
  const table = emailTables(sections, { "Total vendido": color.gold, Diferencia: accent });
  const text = [title, status, ...intro, ...sections.map(section => [section.title, ...section.rows.map(([label, value]) => `- ${label}: ${value}`)].join("\n"))].join("\n\n");
  return { subject, html: layout(title, status, accent, intro, table, ""), text };
}
