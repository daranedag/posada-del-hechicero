import type { OpenCash } from "@/lib/cash";
import type { CreditOption } from "@/lib/credit";
import type { PosInventoryDelta, PosSale, PosSaleResult } from "@/lib/pos";

export interface PosTerminalSnapshot {
  inventory: PosInventoryDelta;
  sales: PosSale[];
  credits: CreditOption[];
  cash: OpenCash | null;
}

export interface PosTerminalUpdate {
  inventory: PosInventoryDelta;
  sale?: PosSale;
  /** Includes zero balances so spent credit can disappear from the picker. */
  credits: CreditOption[];
}

export type PosTerminalSaleResult = PosSaleResult & { update?: PosTerminalUpdate };
export type PosTerminalVoidResult = { ok: boolean; error?: string; update?: PosTerminalUpdate };
export type PosTerminalAssignResult = { ok: boolean; message: string; update?: PosTerminalUpdate };

export function mergeTerminalSale(sales: PosSale[], sale: PosSale) {
  return [sale, ...sales.filter(item => item.id !== sale.id)].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 300);
}

export function mergeTerminalCredits(credits: CreditOption[], changes: CreditOption[]) {
  const next = new Map(credits.map(credit => [credit.id, credit]));
  for (const credit of changes) {
    if (credit.balance > 0) next.set(credit.id, credit);
    else next.delete(credit.id);
  }
  return [...next.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
}
