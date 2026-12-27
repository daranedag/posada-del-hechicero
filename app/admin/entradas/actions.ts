"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { publicCacheTags } from "@/lib/data/public-cache";
import { z } from "zod";
import { maxReferenceRows } from "@/lib/barcode-reference";
import { productCatalogKeys } from "@/lib/board-games";
import { countBarcodeReference, saveBarcodeReference } from "@/lib/data/barcode-reference";
import { createDraftProduct } from "@/lib/data/pos";
import { barcodePattern, type PosCatalogItem } from "@/lib/pos";
import { applyStockEntry } from "@/lib/data/stock-entries";
import { stockEntrySchema, type StockEntryResult } from "@/lib/stock-entries";

export async function saveStockEntryAction(input: unknown): Promise<StockEntryResult> {
  const admin = await requireAdmin();
  const parsed = stockEntrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Revisa las cantidades de la lista." };
  try {
    const result = await applyStockEntry(parsed.data, { id: admin.id, name: String(admin.admin?.display_name ?? admin.profile?.name ?? "") });
    if (result.ok) {
      for (const path of ["/admin/entradas", "/admin/caja", "/caja", "/admin/juegos-de-mesa", "/admin/singles"]) revalidatePath(path);
      revalidateTag(publicCacheTags.products, { expire: 0 });
      revalidateTag(publicCacheTags.singles, { expire: 0 });
    }
    return result;
  } catch (error) {
    console.error("[entradas] No se pudo guardar:", error instanceof Error ? error.name : "error");
    // El id de la entrada evita que un reintento la sume dos veces.
    return { ok: false, error: "No se pudo confirmar. La lista sigue aquí: vuelve a guardar sin cambiarla y no se sumará dos veces." };
  }
}

const barcode = z.string().regex(barcodePattern);
const price = z.number().int().min(0).max(99_999_999);

export async function createProductAction(input: unknown): Promise<{ ok: true; item: PosCatalogItem } | { ok: false; message: string }> {
  await requireAdmin();
  const parsed = z.object({ name: z.string().trim().min(1).max(160), price, barcode, catalog: z.enum(productCatalogKeys) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Revisa el nombre y el precio." };
  try {
    const item = await createDraftProduct(parsed.data);
    for (const path of ["/admin/entradas", "/admin/caja", "/caja", "/admin/juegos-de-mesa"]) revalidatePath(path);
    return { ok: true, item };
  } catch { return { ok: false, message: "No se pudo crear el producto. Inténtalo nuevamente." }; }
}

export async function saveReferenceAction(input: unknown): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  const parsed = z.array(z.object({ barcode, name: z.string().trim().min(1).max(160), price: price.nullable() })).min(1).max(maxReferenceRows).safeParse(input);
  if (!parsed.success) return { ok: false, message: "El archivo tiene datos que no pudimos leer." };
  try {
    await saveBarcodeReference(parsed.data);
    revalidatePath("/admin/entradas");
    return { ok: true, message: `Listo: ${(await countBarcodeReference()).toLocaleString("es-CL")} códigos cargados.` };
  } catch { return { ok: false, message: "No se pudo guardar la lista. Inténtalo nuevamente." }; }
}
