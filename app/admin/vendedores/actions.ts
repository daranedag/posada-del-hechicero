"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { removeAssignedBarcode } from "@/lib/data/pos";
import { createDeviceCode, createSeller, revokeDevice, setSellerActive, setSellerPin } from "@/lib/data/sellers";
import { isWeakPin, pinPattern } from "@/lib/pos-access";

const page = "/admin/vendedores";
const pin = z.string().regex(pinPattern).refine(value => !isWeakPin(value));

async function finish(work: () => Promise<string>): Promise<never> {
  let state: string;
  try { state = await work(); } catch { state = "error"; }
  revalidatePath(page);
  redirect(`${page}?estado=${state}`);
}

export async function createSellerAction(form: FormData) {
  const admin = await requireAdmin();
  const name = z.string().trim().min(2).max(80).safeParse(form.get("name")), code = pin.safeParse(form.get("pin"));
  if (!name.success) redirect(`${page}?estado=invalido`);
  if (!code.success) redirect(`${page}?estado=pin-invalido`);
  await finish(async () => await createSeller(name.data, code.data, admin.id) === "ok" ? "creado" : "repetido");
}

export async function changePinAction(form: FormData) {
  await requireAdmin();
  const id = z.string().uuid().safeParse(form.get("id")), code = pin.safeParse(form.get("pin"));
  if (!id.success) redirect(`${page}?estado=invalido`);
  if (!code.success) redirect(`${page}?estado=pin-invalido`);
  await finish(async () => { await setSellerPin(id.data, code.data); return "pin"; });
}

export async function toggleSellerAction(form: FormData) {
  await requireAdmin();
  const parsed = z.object({ id: z.string().uuid(), active: z.enum(["true", "false"]) }).safeParse({ id: form.get("id"), active: form.get("active") });
  if (!parsed.success) redirect(`${page}?estado=invalido`);
  const active = parsed.data.active === "true";
  await finish(async () => { await setSellerActive(parsed.data.id, active); return active ? "activado" : "desactivado"; });
}

export async function revokeDeviceAction(form: FormData) {
  await requireAdmin();
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) redirect(`${page}?estado=invalido`);
  await finish(async () => { await revokeDevice(id.data); return "equipo-quitado"; });
}

export async function removeBarcodeAction(form: FormData) {
  await requireAdmin();
  const id = z.string().regex(/^\d{1,18}$/).safeParse(form.get("id"));
  if (!id.success) redirect(`${page}?estado=invalido`);
  await finish(async () => { await removeAssignedBarcode(id.data); revalidatePath("/caja"); revalidatePath("/admin/caja"); return "codigo-quitado"; });
}

export interface DeviceCodeState { code?: string; url?: string; error?: string }

export async function createDeviceCodeAction(_: DeviceCodeState, form: FormData): Promise<DeviceCodeState> {
  const admin = await requireAdmin();
  const name = z.string().trim().min(2).max(60).safeParse(form.get("name"));
  if (!name.success) return { error: "Escribe un nombre para el computador." };
  try {
    const code = await createDeviceCode(name.data, admin.id);
    revalidatePath(page);
    return { code, url: `${(process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/^https?:\/\/|\/$/g, "")}/caja` };
  } catch { return { error: "No se pudo crear el código. Inténtalo nuevamente." }; }
}
