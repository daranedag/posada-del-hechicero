"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { publicCacheTags } from "@/lib/data/public-cache";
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
