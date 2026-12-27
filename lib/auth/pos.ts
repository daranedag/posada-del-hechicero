import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { findDevice, findSellerSession } from "@/lib/data/sellers";

// Independiente de Neon Auth: un vendedor nunca tiene una sesión que sirva en /admin.
export const deviceCookie = "pdh_caja_equipo";
export const sellerCookie = "pdh_caja_turno";
export const posCookie = { httpOnly: true, secure: true, sameSite: "lax", path: "/caja" } as const;
/** Máximo que aceptan los navegadores; se renueva en cada ingreso. */
export const deviceMaxAge = 400 * 24 * 60 * 60;

export interface PosUser { id: string; name: string }

export async function getPosDevice() {
  const token = (await cookies()).get(deviceCookie)?.value;
  return token ? findDevice(token) : null;
}

/** Se consulta en cada petición: quitar el acceso a un vendedor o a un computador rige de inmediato. */
export async function getPosUser(): Promise<PosUser | null> {
  const store = await cookies();
  const session = store.get(sellerCookie)?.value, device = store.get(deviceCookie)?.value;
  return session && device ? findSellerSession(session, device) : null;
}

export async function requirePosUser() {
  const user = await getPosUser();
  if (!user) redirect("/caja/ingresar");
  return user;
}
