import { barcodePattern, normalizeBarcode, type PosCatalogItem } from "@/lib/pos";

export interface BarcodeReference { name: string; price: number | null }
export interface BarcodeReferenceRow extends BarcodeReference { barcode: string }
export type LookupBarcode = (barcode: string) => Promise<BarcodeReference | null>;
export const maxReferenceRows = 5000;

const fold = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Lee la exportación de Almacenes Digitales: busca la fila de encabezados y toma código, nombre y precio de venta. */
export function parseBarcodeReference(rows: string[][]) {
  const headers = rows.findIndex(row => row.some(cell => fold(cell).includes("codigo de barra")) && row.some(cell => fold(cell).trim() === "nombre"));
  if (headers < 0) throw new Error("No encontramos las columnas «Código de Barra» y «Nombre». Usa el Excel de inventario tal como lo descargas de Almacenes Digitales.");
  const names = rows[headers].map(cell => fold(cell).trim());
  const code = names.findIndex(name => name.includes("codigo de barra")), name = names.indexOf("nombre"), price = names.indexOf("precio de venta");
  const items = new Map<string, BarcodeReferenceRow>();
  let skipped = 0;
  for (const row of rows.slice(headers + 1)) {
    const barcode = normalizeBarcode(row[code] ?? ""), label = (row[name] ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
    if (!label && !barcode) continue;
    if (!label || !barcodePattern.test(barcode)) { skipped += 1; continue; }
    const amount = Math.round(Number(row[price] ?? ""));
    items.set(barcode, { barcode, name: label, price: Number.isSafeInteger(amount) && amount > 0 && amount <= 99_999_999 ? amount : null });
  }
  return { items: [...items.values()], skipped };
}

// Palabras que AD antepone a casi todo o que no distinguen un producto de otro.
const noise = new Set(["jdm", "juego", "juegos", "mesa", "de", "del", "la", "el", "los", "las", "en", "y", "un", "una", "con", "espanol", "ingles", "gg", "the", "of", "and"]);
const words = (value: string) => new Set(fold(value).split(/[^a-z0-9]+/).filter(word => word.length > 1 && !noise.has(word)));

/** Productos de la web que podrían ser el del sistema anterior, los más parecidos primero. */
export function suggestProducts(catalog: PosCatalogItem[], name: string, limit = 4) {
  const wanted = words(name);
  if (!wanted.size) return [];
  return catalog.filter(item => item.type === "product").map(item => {
    const own = words(item.name);
    const shared = [...wanted].filter(word => own.has(word)).length;
    return { item, score: shared / Math.max(1, Math.min(wanted.size, own.size)) + shared / 100 };
  }).filter(({ score }) => score >= 0.5).sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name, "es")).slice(0, limit).map(({ item }) => item);
}
