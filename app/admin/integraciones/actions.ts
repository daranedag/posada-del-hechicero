"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { replaceInstagramToken, syncInstagram } from "@/lib/data/instagram";

const page = "/admin/integraciones";

export async function refreshInstagramAction() {
  await requireAdmin();
  let status: string;
  try {
    const result = await syncInstagram({ force: true });
    status = result.outcome === "updated" ? "actualizado" : result.outcome === "skipped" ? "busy" : result.error ?? "database";
  } catch { status = "database"; }
  revalidatePath("/");
  revalidatePath(page);
  redirect(`${page}?estado=${status}`);
}

export async function connectInstagramAction(formData: FormData) {
  await requireAdmin();
  const input = formData.get("token");
  // Do not accept URLs or arbitrary headers or echo the submitted token.
  const token = typeof input === "string" ? input.trim() : "";
  if (!token || token.length > 4096 || !/^[A-Za-z0-9._~-]+$/.test(token)) redirect(`${page}?estado=token-invalido`);
  const result = await replaceInstagramToken(token);
  revalidatePath("/");
  revalidatePath(page);
  redirect(`${page}?estado=${result ?? "conectado"}`);
}
