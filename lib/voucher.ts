import { brand } from "@/lib/brand";
import { formatChileDate } from "@/lib/dates";
import { posLineTotal, posPaymentMethods, salePayments, type PosPaymentMethod, type PosSale } from "@/lib/pos";

export const voucherPapers = {
  "80": { label: "Rollo de 80 mm", width: 80 },
  "58": { label: "Rollo de 58 mm", width: 58 },
  carta: { label: "Hoja carta", width: null },
} as const;
export type VoucherPaper = keyof typeof voucherPapers;

export const ivaRate = 19;
/** Los precios incluyen IVA: se separa del total, y neto + IVA siempre suma lo cobrado. */
export function splitIva(total: number) {
  const net = Math.round(total / (1 + ivaRate / 100));
  return { net, iva: total - net };
}

const escape = (value: string) => value.replace(/[&<>"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]!);
const clp = (n: number) => new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" }).format(n);
const row = (label: string, value: string, className = "") => `<p class="r ${className}"><span>${escape(label)}</span><span>${escape(value)}</span></p>`;

/** Comprobante interno de una venta de la caja. No es un documento tributario. */
export function voucherHtml(sale: PosSale, paper: VoucherPaper) {
  const { net, iva } = splitIva(sale.total_clp), { width } = voucherPapers[paper];
  const payments = salePayments(sale);
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Comprobante ${sale.number}</title><style>
${width ? "" : "@page{size:letter;margin:15mm}"}*{box-sizing:border-box;margin:0;padding:0}
body{width:${width ?? 90}mm;padding:${width ? "3mm 4mm" : "0"};font:${width === 58 ? 8.5 : 10}pt/1.35 Arial,Helvetica,sans-serif;color:#000;background:#fff}
header,footer{text-align:center}h1{font-size:1.35em}h2{font-size:1.1em}hr{border:0;border-top:1px dashed #000;margin:2mm 0}
.r{display:flex;justify-content:space-between;gap:3mm}.r span:last-child{white-space:nowrap}.i{margin-bottom:1mm;break-inside:avoid}.i b{display:block;overflow-wrap:anywhere}
.t{font-size:1.4em;font-weight:bold}.v{border:2px solid #000;padding:1mm;margin:2mm 0;text-align:center;font-weight:bold}footer{font-size:.9em}footer p+p{margin-top:1mm}</style></head><body>
<header><h1>${escape(brand.name)}</h1><p>${escape(brand.legalName)} · RUT ${escape(brand.rut)}</p><p>${escape(brand.address)}</p><p>${escape(brand.phone)}</p></header><hr>
<h2>Comprobante de venta N° ${sale.number}</h2><p>${escape(formatChileDate(sale.created_at))}</p>${sale.seller_name ? `<p>Atendido por ${escape(sale.seller_name)}</p>` : ""}${sale.receipt_number ? `<p>Boleta N° ${escape(sale.receipt_number)}</p>` : ""}
${sale.status === "voided" ? '<p class="v">VENTA ANULADA</p>' : ""}<hr>
${sale.items.map(item => `<div class="i"><b>${escape(item.name)}</b>${row(`${item.quantity} × ${clp(item.unit_price_clp)}`, clp(posLineTotal(item)))}</div>`).join("")}<hr>
${sale.discount_clp > 0 ? row("Subtotal", clp(sale.subtotal_clp)) + row("Descuento", `−${clp(sale.discount_clp)}`) : ""}${row("Neto", clp(net))}${row(`IVA (${ivaRate} %)`, clp(iva))}${row("Total", clp(sale.total_clp), "t")}<hr>
${payments.map(part => row(`Pago: ${posPaymentMethods[part.method as PosPaymentMethod] ?? "Otro"}`, clp(part.amount))).join("")}<hr>
<footer><p><b>Comprobante interno. No es boleta ni factura.</b></p><p>¡Gracias por tu compra!</p><p>${escape(brand.instagram)}</p><p>${escape(brand.website)}</p></footer></body></html>`;
}
