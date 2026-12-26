"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { isAdminEmailAllowed } from "@/lib/auth/admin-emails";
import { saveSeller, setSellerActive } from "@/lib/data/sellers";

const page = "/admin/vendedores";

export async function saveSellerAction(form: FormData) {
  const admin = await requireAdmin();
  const parsed = z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().toLowerCase().pipe(z.email().max(150)),
  }).safeParse({ name: form.get("name"), email: form.get("email") });
  if (!parsed.success) redirect(`${page}?estado=invalido`);
  if (isAdminEmailAllowed(parsed.data.email, process.env.PDH_ADMIN_EMAILS)) redirect(`${page}?estado=es-admin`);
  let state = "guardado";
  try { await saveSeller(parsed.data.email, parsed.data.name, admin.id); } catch { state = "error"; }
  revalidatePath(page);
  redirect(`${page}?estado=${state}`);
}

export async function toggleSellerAction(form: FormData) {
  await requireAdmin();
  const parsed = z.object({ id: z.string().uuid(), active: z.enum(["true", "false"]) }).safeParse({ id: form.get("id"), active: form.get("active") });
  if (!parsed.success) redirect(`${page}?estado=invalido`);
  let state = parsed.data.active === "true" ? "activado" : "desactivado";
  try { await setSellerActive(parsed.data.id, parsed.data.active === "true"); } catch { state = "error"; }
  revalidatePath(page);
  redirect(`${page}?estado=${state}`);
}
