"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { cashMovementSchema, closeCashSchema, openCashSchema, type CashResult } from "@/lib/cash";
import { addCashMovement, closeCash, openCash } from "@/lib/data/cash";
import { sendLastCloseReport } from "@/lib/data/cash-report";

const invalid: CashResult = { ok: false, error: "Revisa los datos." };

async function run(work: (name: string) => Promise<CashResult>): Promise<CashResult> {
  const admin = await requireAdmin();
  try {
    const result = await work(String(admin.admin?.display_name ?? admin.profile?.name ?? "Administrador").slice(0, 120));
    for (const path of ["/caja", "/admin/caja", "/admin/caja/cierres"]) revalidatePath(path);
    return result;
  } catch { return { ok: false, error: "No se pudo guardar. Inténtalo nuevamente." }; }
}

export async function openCashAction(input: unknown): Promise<CashResult> {
  const parsed = openCashSchema.safeParse(input);
  return run(async name => parsed.success ? openCash(parsed.data.opening, name) : invalid);
}
export async function cashMovementAction(input: unknown): Promise<CashResult> {
  const parsed = cashMovementSchema.safeParse(input);
  return run(async name => parsed.success ? addCashMovement(parsed.data, name, true) : invalid);
}
export async function closeCashAction(input: unknown): Promise<CashResult> {
  const parsed = closeCashSchema.safeParse(input);
  const result = await run(async name => parsed.success ? closeCash(parsed.data.counted, parsed.data.note, name) : invalid);
  if (result.ok) after(sendLastCloseReport);
  return result;
}
