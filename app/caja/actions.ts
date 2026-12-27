"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { deviceCookie, deviceMaxAge, getPosDevice, getPosUser, posCookie, sellerCookie } from "@/lib/auth/pos";
import { createPosSale, PosError } from "@/lib/data/pos";
import { endSellerSession, loginWithPin, redeemDeviceCode } from "@/lib/data/sellers";
import { publicCacheTags } from "@/lib/data/public-cache";
import { lockMinutes, normalizeDeviceCode, pinPattern, sessionHours } from "@/lib/pos-access";
import type { BarcodeReference } from "@/lib/barcode-reference";
import { lookupBarcodeReference } from "@/lib/data/barcode-reference";
import { barcodePattern, normalizeBarcode, posSaleSchema, type PosSaleResult } from "@/lib/pos";

/** Un vendedor solo registra ventas, sin descuentos. */
export async function sellAction(input: unknown): Promise<PosSaleResult> {
  const user = await getPosUser();
  if (!user) return { ok: false, error: "Tu acceso a la caja terminó. Vuelve a ingresar." };
  const parsed = posSaleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Revisa la venta: hay datos inválidos." };
  if (parsed.data.discount > 0) return { ok: false, error: "Solo un administrador puede hacer descuentos." };
  try {
    const sale = await createPosSale(parsed.data, { id: null, sellerId: user.id, name: user.name });
    revalidatePath("/caja");
    revalidatePath("/admin/caja");
    revalidatePath("/admin/caja/ventas");
    revalidateTag(publicCacheTags.products, { expire: 0 });
    revalidateTag(publicCacheTags.singles, { expire: 0 });
    return { ok: true, ...sale };
  } catch (error) {
    if (error instanceof PosError) return { ok: false, error: error.message, short: error.short };
    console.error("[caja] No se pudo registrar la venta:", error instanceof Error ? error.name : "error");
    return { ok: false, error: "No se pudo confirmar la venta. Aprieta Cobrar otra vez: no se registrará dos veces." };
  }
}

/** Nombre y precio de un código en la lista del sistema anterior. */
export async function lookupBarcodeAction(barcode: string): Promise<BarcodeReference | null> {
  if (!await getPosUser()) return null;
  const code = typeof barcode === "string" ? normalizeBarcode(barcode) : "";
  return barcodePattern.test(code) ? lookupBarcodeReference(code) : null;
}

export interface PosAccessState { error?: string }

/** Canjea en el computador de la caja el código que creó el administrador. */
export async function authorizeDeviceAction(_: PosAccessState, form: FormData): Promise<PosAccessState> {
  const code = normalizeDeviceCode(String(form.get("code") ?? ""));
  if (code.length !== 8) return { error: "El código tiene 8 letras y números." };
  let token: string | null;
  try { token = await redeemDeviceCode(code); } catch { return { error: "No se pudo comprobar el código. Revisa la conexión." }; }
  if (!token) return { error: "El código no es válido o ya venció. Pide uno nuevo al administrador." };
  (await cookies()).set(deviceCookie, token, { ...posCookie, maxAge: deviceMaxAge });
  redirect("/caja/ingresar");
}

export async function pinLoginAction(_: PosAccessState, form: FormData): Promise<PosAccessState> {
  const parsed = z.object({ seller: z.string().uuid(), pin: z.string().regex(pinPattern) }).safeParse({ seller: form.get("seller"), pin: form.get("pin") });
  if (!parsed.success) return { error: "Elige tu nombre y escribe tu PIN de 4 a 6 números." };
  const locked = { error: `Demasiados intentos. Espera ${lockMinutes} minutos o pide al administrador un PIN nuevo.` };
  const store = await cookies();
  try {
    const device = await getPosDevice();
    if (!device) return { error: "Este computador ya no está autorizado. Recarga la página." };
    const result = await loginWithPin(parsed.data.seller, parsed.data.pin, device.id);
    if (!result.ok) return result.reason === "locked" ? locked
      : { error: `PIN incorrecto.${result.left ? ` ${result.left === 1 ? "Queda 1 intento" : `Quedan ${result.left} intentos`}.` : ""}` };
    store.set(sellerCookie, result.token, { ...posCookie, maxAge: sessionHours * 60 * 60 });
    store.set(deviceCookie, store.get(deviceCookie)!.value, { ...posCookie, maxAge: deviceMaxAge });
  } catch { return { error: "No se pudo ingresar. Revisa la conexión." }; }
  redirect("/caja");
}

export async function posLogoutAction() {
  const store = await cookies();
  const session = store.get(sellerCookie)?.value;
  if (session) await endSellerSession(session).catch(() => undefined);
  store.set(sellerCookie, "", { ...posCookie, maxAge: 0 });
  redirect("/caja/ingresar");
}
