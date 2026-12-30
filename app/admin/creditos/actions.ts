"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { creditMovementSchema, newCustomerSchema } from "@/lib/credit";
import { addCredit, createCreditCustomer } from "@/lib/data/credit";
import { PosError } from "@/lib/pos-error";

export interface CreditState { ok?: string; error?: string }
const userName = (admin: Awaited<ReturnType<typeof requireAdmin>>) => String(admin.admin?.display_name ?? admin.profile?.name ?? admin.email ?? "").slice(0, 120);
const refresh = () => { for (const path of ["/admin/creditos", "/admin/caja", "/caja"]) revalidatePath(path); };
const failure = (error: unknown): CreditState => {
  if (error instanceof PosError) return { error: error.message };
  console.error("[créditos] No se pudo guardar:", error instanceof Error ? error.name : "error");
  return { error: "No se pudo guardar. Inténtalo otra vez: no se cargará dos veces." };
};

export async function createCustomerAction(_: CreditState, form: FormData): Promise<CreditState> {
  const admin = await requireAdmin();
  const parsed = newCustomerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Escribe el nombre (mínimo 2 letras) y un monto mayor a cero." };
  let id: string;
  try { id = await createCreditCustomer(parsed.data, userName(admin)); } catch (error) { return failure(error); }
  refresh();
  redirect(`/admin/creditos?cliente=${id}`);
}

export async function addCreditAction(_: CreditState, form: FormData): Promise<CreditState> {
  const admin = await requireAdmin();
  const parsed = creditMovementSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues.find(issue => issue.code === "custom")?.message ?? "Escribe un monto mayor a cero." };
  try {
    await addCredit(parsed.data, userName(admin));
    refresh();
    return { ok: parsed.data.kind === "carga" ? "Crédito cargado." : "Saldo ajustado." };
  } catch (error) { return failure(error); }
}
