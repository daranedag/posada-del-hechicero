"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { createInternalBarcodes } from "@/lib/data/pos";

/** Crea códigos solo para los productos que no tienen. Devuelve el código vigente de cada uno. */
export async function createBarcodesAction(ids: unknown): Promise<{ ok: true; codes: Record<string, string> } | { ok: false; message: string }> {
  await requireAdmin();
  const parsed = z.array(z.string().uuid()).min(1).max(200).safeParse(ids);
  if (!parsed.success) return { ok: false, message: "Elige al menos un producto." };
  try {
    const codes = await createInternalBarcodes([...new Set(parsed.data)]);
    for (const path of ["/admin/etiquetas", "/admin/entradas", "/admin/caja", "/caja", "/admin/stock"]) revalidatePath(path);
    return { ok: true, codes };
  } catch { return { ok: false, message: "No se pudieron crear los códigos. Inténtalo nuevamente." }; }
}
