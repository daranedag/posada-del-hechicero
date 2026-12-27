"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { publicCacheTags } from "@/lib/data/public-cache";
import { assignBarcode, createPosSale, PosError, voidPosSale } from "@/lib/data/pos";
import type { BarcodeReference } from "@/lib/barcode-reference";
import { lookupBarcodeReference } from "@/lib/data/barcode-reference";
import { barcodePattern, normalizeBarcode, posSaleSchema, type PosSaleResult } from "@/lib/pos";

function refreshStock() {
  revalidatePath("/admin/caja");
  revalidatePath("/admin/caja/ventas");
  // El stock visible en la tienda online cambia con cada venta o anulación.
  revalidateTag(publicCacheTags.products, { expire: 0 });
  revalidateTag(publicCacheTags.singles, { expire: 0 });
}

const sellerName = (admin: Awaited<ReturnType<typeof requireAdmin>>) =>
  String(admin.admin?.display_name ?? admin.profile?.name ?? admin.email ?? "").slice(0, 120);

export async function createSaleAction(input: unknown): Promise<PosSaleResult> {
  const admin = await requireAdmin();
  const parsed = posSaleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Revisa la venta: hay datos inválidos." };
  try {
    const sale = await createPosSale(parsed.data, { id: admin.id, name: sellerName(admin) });
    refreshStock();
    return { ok: true, ...sale };
  } catch (error) {
    if (error instanceof PosError) return { ok: false, error: error.message, short: error.short };
    console.error("[caja] No se pudo registrar la venta:", error instanceof Error ? error.name : "error");
    return { ok: false, error: "No se pudo confirmar la venta. Aprieta Cobrar otra vez: no se registrará dos veces." };
  }
}

export async function voidSaleAction(id: unknown, reason: unknown): Promise<{ ok: boolean; error?: string }> {
  const admin = await requireAdmin();
  const parsed = z.object({ id: z.string().uuid(), reason: z.string().trim().min(3).max(300) }).safeParse({ id, reason });
  if (!parsed.success) return { ok: false, error: "Escribe el motivo de la anulación (mínimo 3 letras)." };
  try {
    await voidPosSale(parsed.data.id, { id: admin.id, name: sellerName(admin) }, parsed.data.reason);
    refreshStock();
    return { ok: true };
  } catch (error) {
    if (error instanceof PosError) return { ok: false, error: error.message };
    return { ok: false, error: "No se pudo anular la venta." };
  }
}

export async function assignBarcodeAction(productId: unknown, barcode: unknown): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  const code = typeof barcode === "string" ? normalizeBarcode(barcode) : "";
  const parsed = z.object({ id: z.string().uuid(), code: z.string().regex(barcodePattern) }).safeParse({ id: productId, code });
  if (!parsed.success) return { ok: false, message: "Código de barras inválido." };
  try {
    const result = await assignBarcode(parsed.data.id, parsed.data.code);
    revalidatePath("/admin/caja");
    return { ok: true, message: result.previous
      ? `Código asignado a «${result.name}». Ojo: «${result.previous}» también tiene este código.`
      : `Código asignado a «${result.name}».` };
  } catch (error) {
    return { ok: false, message: error instanceof PosError ? error.message : "No se pudo guardar el código." };
  }
}

export async function lookupBarcodeAction(barcode: string): Promise<BarcodeReference | null> {
  await requireAdmin();
  const code = typeof barcode === "string" ? normalizeBarcode(barcode) : "";
  return barcodePattern.test(code) ? lookupBarcodeReference(code) : null;
}
