import "server-only";
import type { BarcodeReference, BarcodeReferenceRow } from "@/lib/barcode-reference";
import { queryDatabase } from "@/lib/db/server";

export async function lookupBarcodeReference(barcode: string): Promise<BarcodeReference | null> {
  const { rows } = await queryDatabase("admin", "SELECT name, price_clp FROM public.pdh_barcode_reference WHERE barcode = $1", [barcode]);
  return rows[0] ? { name: String(rows[0].name), price: rows[0].price_clp === null ? null : Number(rows[0].price_clp) } : null;
}

/** Agrega los códigos nuevos y actualiza nombre y precio de los que ya estaban. */
export async function saveBarcodeReference(items: BarcodeReferenceRow[]) {
  await queryDatabase("admin", `INSERT INTO public.pdh_barcode_reference (barcode, name, price_clp)
    SELECT barcode, name, price FROM jsonb_to_recordset($1::jsonb) AS x(barcode text, name text, price integer)
    ON CONFLICT (barcode) DO UPDATE SET name = EXCLUDED.name, price_clp = EXCLUDED.price_clp, updated_at = now()`, [JSON.stringify(items)]);
}

export async function countBarcodeReference() {
  const { rows } = await queryDatabase("admin", "SELECT count(*)::int AS total FROM public.pdh_barcode_reference");
  return Number(rows[0].total);
}
