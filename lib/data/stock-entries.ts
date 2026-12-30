import "server-only";
import { queryDatabase } from "@/lib/db/server";
import type { StockEntry, StockEntryInput, StockEntryResult } from "@/lib/stock-entries";
import { recordStockChange } from "@/lib/data/stock-cache";

export async function applyStockEntry(input: StockEntryInput, user: { id: string; name: string }): Promise<StockEntryResult> {
  try {
    const { rows } = await queryDatabase("admin", "SELECT public.pdh_apply_stock_entry($1, $2, $3::jsonb, $4, $5, $6) AS number",
      [input.id, input.kind, JSON.stringify(input.items), input.note, user.id, user.name]);
    recordStockChange(input.items);
    return { ok: true, number: Number(rows[0].number) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const names = String((error as { detail?: unknown } | null)?.detail ?? "").split(" | ").filter(Boolean);
    if (message === "PDH_ENTRY_CHANGED") return { ok: false, changed: names,
      error: `El stock cambió mientras contabas (por ejemplo, por una venta): ${names.join(", ")}. No se guardó nada. Vuelve a contar esos productos.` };
    if (message === "PDH_ENTRY_RESERVED") return { ok: false,
      error: `Hay unidades reservadas por pedidos online y contaste menos que eso: ${names.join(", ")}. No se guardó nada. Cuenta también lo que está apartado para esos pedidos.` };
    if (message === "PDH_ENTRY_PRODUCT") return { ok: false, error: `${names[0] ? `«${names[0]}»` : "Un producto"} ya no está disponible (fue archivado o eliminado). Quítalo de la lista.` };
    if (message === "PDH_ENTRY_INVALID") return { ok: false, error: "Revisa las cantidades de la lista." };
    throw error;
  }
}

export async function listStockEntries(limit = 30): Promise<StockEntry[]> {
  const { rows } = await queryDatabase("admin", `SELECT id, number, created_at, user_name, kind, note, items
    FROM public.pdh_stock_entries ORDER BY created_at DESC LIMIT $1`, [limit]);
  return rows.map(row => ({ ...row, number: Number(row.number) })) as unknown as StockEntry[];
}
