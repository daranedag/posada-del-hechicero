"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { getPosUser } from "@/lib/auth/pos";
import { auth } from "@/lib/auth/server";
import { createPosSale, PosError } from "@/lib/data/pos";
import { publicCacheTags } from "@/lib/data/public-cache";
import { posSaleSchema, type PosSaleResult } from "@/lib/pos";

/** Única acción con datos que tiene un vendedor: registrar una venta, sin descuentos. */
export async function sellAction(input: unknown): Promise<PosSaleResult> {
  const user = await getPosUser();
  if (!user) return { ok: false, error: "Tu acceso a la caja terminó. Vuelve a ingresar." };
  const parsed = posSaleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Revisa la venta: hay datos inválidos." };
  if (user.role === "seller" && parsed.data.discount > 0) return { ok: false, error: "Solo un administrador puede hacer descuentos." };
  try {
    const sale = await createPosSale(parsed.data, user);
    revalidatePath("/caja");
    revalidatePath("/admin/caja");
    revalidatePath("/admin/caja/ventas");
    revalidateTag(publicCacheTags.products, { expire: 0 });
    revalidateTag(publicCacheTags.singles, { expire: 0 });
    return { ok: true, ...sale };
  } catch (error) {
    if (error instanceof PosError) return { ok: false, error: error.message, short: error.short };
    console.error("[caja] No se pudo registrar la venta:", error instanceof Error ? error.name : "error");
    return { ok: false, error: "No se pudo confirmar la venta. Revisa en «Ventas de hoy» si quedó registrada antes de repetirla." };
  }
}

export async function posLoginAction() {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl || !process.env.NEON_AUTH_BASE_URL) redirect("/caja/ingresar?error=configuracion");
  const result = await auth.signIn.social({
    provider: "google",
    callbackURL: new URL("/api/auth/caja", appUrl).toString(),
    errorCallbackURL: new URL("/caja/ingresar?error=oauth", appUrl).toString(),
    disableRedirect: true,
  }).catch(() => null);
  if (!result || result.error || !result.data?.url) redirect("/caja/ingresar?error=oauth");
  redirect(result.data.url);
}

export async function posLogoutAction() {
  await auth.signOut();
  redirect("/caja/ingresar");
}
