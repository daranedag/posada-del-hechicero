"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { setMinStock } from "@/lib/data/pos";
import { setProductCost } from "@/lib/data/product-costs";
import { maxCost } from "@/lib/margin";
import { maxMinStock } from "@/lib/stock-view";

export async function saveMinStockAction(id: unknown, value: unknown): Promise<{ ok: boolean }> {
  await requireAdmin();
  const parsed = z.object({ id: z.string().uuid(), value: z.number().int().min(0).max(maxMinStock).nullable() }).safeParse({ id, value });
  if (!parsed.success) return { ok: false };
  try {
    const saved = await setMinStock(parsed.data.id, parsed.data.value);
    if (saved) revalidatePath("/admin/stock");
    return { ok: saved };
  } catch { return { ok: false }; }
}

export async function saveCostAction(id: unknown, value: unknown): Promise<{ ok: boolean }> {
  await requireAdmin();
  const parsed = z.object({ id: z.string().uuid(), value: z.number().int().min(0).max(maxCost).nullable() }).safeParse({ id, value });
  if (!parsed.success) return { ok: false };
  try {
    const saved = await setProductCost(parsed.data.id, parsed.data.value);
    if (saved) for (const path of ["/admin/stock", "/admin/caja/ventas"]) revalidatePath(path);
    return { ok: saved };
  } catch { return { ok: false }; }
}
