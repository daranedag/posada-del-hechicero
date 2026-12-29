import { code128Svg } from "@/lib/code128";

export const maxLabels = 600;
export const labelFormats = {
  "rollo-50x25": { label: "Rollo 50 × 25 mm", width: 50, height: 25, page: "50mm 25mm", columns: 1, rows: 1, margin: "0", gap: "0" },
  "rollo-40x30": { label: "Rollo 40 × 30 mm", width: 40, height: 30, page: "40mm 30mm", columns: 1, rows: 1, margin: "0", gap: "0" },
  "hoja-carta": { label: "Hoja carta, 30 etiquetas de 67 × 25 mm", width: 66.7, height: 25.4, page: "215.9mm 279.4mm", columns: 3, rows: 10, margin: "12.7mm 0 0 4.8mm", gap: "0 3.2mm" },
} as const;
export type LabelFormat = keyof typeof labelFormats;
export interface Label { name: string; code: string; price: number | null; copies: number }

const escape = (value: string) => value.replace(/[&<>"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]!);
const clp = (n: number) => new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" }).format(n);

/** Código interno: 12 dígitos que parten con 20, el rango reservado para uso dentro de la tienda. */
export const internalBarcode = (random: () => number = Math.random) => `20${Array.from({ length: 10 }, () => Math.floor(random() * 10)).join("")}`;

/** Documento completo para imprimir. `skip` deja libres las etiquetas ya usadas de una hoja. */
export function labelsHtml(labels: Label[], format: LabelFormat, { showPrice, skip = 0 }: { showPrice: boolean; skip?: number }) {
  const { width, height, page, columns, rows, margin, gap } = labelFormats[format];
  const perPage = columns * rows;
  const cells = [...Array.from({ length: perPage > 1 ? Math.min(skip, perPage - 1) : 0 }, () => "<div></div>"), ...labels.flatMap(label => {
    const cell = `<div><p class="n">${escape(label.name)}</p>${code128Svg(label.code)}<p class="c"><span>${escape(label.code)}</span>${showPrice && label.price !== null ? `<b>${clp(label.price)}</b>` : ""}</p></div>`;
    return Array.from({ length: label.copies }, () => cell);
  })];
  const pages: string[] = [];
  for (let index = 0; index < cells.length; index += perPage) pages.push(`<section>${cells.slice(index, index + perPage).join("")}</section>`);
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Etiquetas</title><style>
@page{size:${page};margin:0}*{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff}
section{display:grid;grid-template-columns:repeat(${columns},${width}mm);grid-auto-rows:${height}mm;gap:${gap};padding:${margin};break-after:page;overflow:hidden}section:last-child{break-after:auto}
div{display:flex;flex-direction:column;justify-content:center;gap:.8mm;padding:1.5mm 2mm;overflow:hidden}
.n{font-size:7.5pt;line-height:1.15;font-weight:bold;max-height:2.3em;overflow:hidden;text-align:center}svg{width:100%;flex:1 1 0;min-height:7mm;max-height:13mm}
.c{display:flex;justify-content:space-between;align-items:baseline;gap:2mm;font-size:7pt}.c b{font-size:10pt}</style></head><body>${pages.join("")}</body></html>`;
}
