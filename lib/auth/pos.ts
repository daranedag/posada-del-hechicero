import "server-only";
import { redirect } from "next/navigation";
import { getAdminUser } from "@/lib/auth/admin";
import { getCustomerIdentity } from "@/lib/auth/customer";
import { findActiveSeller } from "@/lib/data/sellers";

export interface PosUser { id: string; name: string; role: "admin" | "seller" }

/** Quién puede vender en /caja: un administrador o un vendedor activo. Se consulta en cada petición,
 *  así que desactivar a un vendedor le corta el acceso de inmediato aunque su sesión siga abierta. */
export async function getPosUser(): Promise<PosUser | null> {
  const admin = await getAdminUser();
  if (admin) return { id: admin.id, name: String(admin.admin.display_name ?? admin.profile.name).slice(0, 120), role: "admin" };
  const identity = await getCustomerIdentity();
  if (!identity) return null;
  const seller = await findActiveSeller(identity.email);
  return seller ? { id: identity.id, name: seller.name, role: "seller" } : null;
}

export async function requirePosUser() {
  const user = await getPosUser();
  if (!user) redirect("/caja/ingresar");
  return user;
}
