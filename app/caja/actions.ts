"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { deviceCookie, deviceMaxAge, getPosDevice, getPosUser, posCookie, sellerCookie } from "@/lib/auth/pos";
import { cashMovementSchema, closeCashSchema, openCashSchema, type CashResult } from "@/lib/cash";
import type { AttendanceKind, AttendanceResult } from "@/lib/attendance";
import { markAttendance } from "@/lib/data/attendance";
import { addCashMovement, closeCash, openCash } from "@/lib/data/cash";
import { assignBarcodeAsSeller, createPosSale, PosError, undoSellerSale } from "@/lib/data/pos";
import { endSellerSession, loginWithPin, redeemDeviceCode } from "@/lib/data/sellers";
import { publicCacheTags } from "@/lib/data/public-cache";
import { lockMinutes, normalizeDeviceCode, pinPattern, sessionHours } from "@/lib/pos-access";
import type { BarcodeReference } from "@/lib/barcode-reference";
import { lookupBarcodeReference } from "@/lib/data/barcode-reference";
import { barcodePattern, normalizeBarcode, posSaleSchema, type PosSaleResult } from "@/lib/pos";

function refreshStock() {
  for (const path of ["/caja", "/admin/caja", "/admin/caja/ventas", "/admin/caja/cierres"]) revalidatePath(path);
  revalidateTag(publicCacheTags.products, { expire: 0 });
  revalidateTag(publicCacheTags.singles, { expire: 0 });
}

/** Un vendedor registra ventas, sin descuentos. */
export async function sellAction(input: unknown): Promise<PosSaleResult> {
  const user = await getPosUser();
  if (!user) return { ok: false, error: "Tu acceso a la caja terminó. Vuelve a ingresar." };
  const parsed = posSaleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Revisa la venta: hay datos inválidos." };
  if (parsed.data.discount > 0) return { ok: false, error: "Solo un administrador puede hacer descuentos." };
  try {
    const sale = await createPosSale(parsed.data, { id: null, sellerId: user.id, name: user.name, requireCash: true });
    refreshStock();
    return { ok: true, ...sale };
  } catch (error) {
    if (error instanceof PosError) return { ok: false, error: error.message, short: error.short };
    console.error("[caja] No se pudo registrar la venta:", error instanceof Error ? error.name : "error");
    return { ok: false, error: "No se pudo confirmar la venta. Aprieta Cobrar otra vez: no se registrará dos veces." };
  }
}

export async function undoSaleAction(id: string, reason: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getPosUser();
  if (!user) return { ok: false, error: "Tu acceso a la caja terminó. Vuelve a ingresar." };
  const parsed = z.object({ id: z.string().uuid(), reason: z.string().trim().min(3).max(300) }).safeParse({ id, reason });
  if (!parsed.success) return { ok: false, error: "Escribe el motivo (mínimo 3 letras)." };
  try {
    await undoSellerSale(parsed.data.id, user, parsed.data.reason);
    refreshStock();
    return { ok: true };
  } catch (error) { return { ok: false, error: error instanceof PosError ? error.message : "No se pudo deshacer la venta. Inténtalo otra vez." }; }
}

export async function sellerAssignBarcodeAction(productId: string, barcode: string): Promise<{ ok: boolean; message: string }> {
  const user = await getPosUser();
  if (!user) return { ok: false, message: "Tu acceso a la caja terminó. Vuelve a ingresar." };
  const parsed = z.object({ id: z.string().uuid(), code: z.string().regex(barcodePattern) }).safeParse({ id: productId, code: typeof barcode === "string" ? normalizeBarcode(barcode) : "" });
  if (!parsed.success) return { ok: false, message: "Código de barras inválido." };
  const name = await assignBarcodeAsSeller(parsed.data.id, parsed.data.code, user);
  if (!name) return { ok: false, message: "El producto quedó en la venta, pero no se guardó el código: ya tiene otro o el código está en uso." };
  revalidatePath("/caja"); revalidatePath("/admin/caja"); revalidatePath("/admin/vendedores");
  return { ok: true, message: `Código guardado en «${name}».` };
}

/** Nombre y precio de un código en la lista del sistema anterior. */
export async function lookupBarcodeAction(barcode: string): Promise<BarcodeReference | null> {
  if (!await getPosUser()) return null;
  const code = typeof barcode === "string" ? normalizeBarcode(barcode) : "";
  return barcodePattern.test(code) ? lookupBarcodeReference(code) : null;
}

async function cash(work: (name: string) => Promise<CashResult>): Promise<CashResult> {
  const user = await getPosUser();
  if (!user) return { ok: false, error: "Tu acceso a la caja terminó. Vuelve a ingresar." };
  try {
    const result = await work(user.name);
    for (const path of ["/caja", "/admin/caja", "/admin/caja/cierres"]) revalidatePath(path);
    return result;
  } catch { return { ok: false, error: "No se pudo guardar. Inténtalo nuevamente." }; }
}
const invalidCash: CashResult = { ok: false, error: "Revisa los datos." };

export async function sellerOpenCashAction(input: unknown): Promise<CashResult> {
  const parsed = openCashSchema.safeParse(input);
  return cash(async name => parsed.success ? openCash(parsed.data.opening, name) : invalidCash);
}
export async function sellerCashMovementAction(input: unknown): Promise<CashResult> {
  const parsed = cashMovementSchema.safeParse(input);
  return cash(async name => parsed.success ? addCashMovement(parsed.data, name) : invalidCash);
}
/** Cierre a ciegas: el vendedor informa lo que contó y nunca recibe cuánto debía haber. */
export async function sellerCloseCashAction(input: unknown): Promise<CashResult> {
  const parsed = closeCashSchema.safeParse(input);
  return cash(async name => parsed.success ? closeCash(parsed.data.counted, parsed.data.note, name) : invalidCash);
}

export async function markAttendanceAction(kind: AttendanceKind): Promise<AttendanceResult> {
  const user = await getPosUser();
  if (!user) return { ok: false, error: "Tu acceso a la caja terminó. Vuelve a ingresar." };
  if (kind !== "llegada" && kind !== "salida") return { ok: false, error: "Marca inválida." };
  try {
    const result = await markAttendance(kind, user);
    revalidatePath("/caja"); revalidatePath("/admin/vendedores/asistencia");
    return result;
  } catch { return { ok: false, error: "No se pudo marcar. Inténtalo otra vez." }; }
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
