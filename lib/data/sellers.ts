import "server-only";
import { queryDatabase } from "@/lib/db/server";

export interface Seller { id: string; email: string; name: string; active: boolean }

export async function findActiveSeller(email: string) {
  const { rows } = await queryDatabase("admin", "SELECT name FROM public.pdh_sellers WHERE email = lower($1) AND active", [email.trim()]);
  return rows[0] ? { name: String(rows[0].name) } : null;
}

export async function listSellerAccounts(): Promise<Seller[]> {
  const { rows } = await queryDatabase("admin", "SELECT id, email, name, active FROM public.pdh_sellers ORDER BY active DESC, name");
  return rows.map(row => ({ id: String(row.id), email: String(row.email), name: String(row.name), active: !!row.active }));
}

/** Crea la cuenta o, si el correo ya existía, actualiza el nombre y la reactiva. */
export async function saveSeller(email: string, name: string, adminId: string) {
  await queryDatabase("admin", `INSERT INTO public.pdh_sellers (email, name, created_by) VALUES ($1, $2, $3)
    ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, active = true`, [email, name, adminId]);
}

export async function setSellerActive(id: string, active: boolean) {
  await queryDatabase("admin", "UPDATE public.pdh_sellers SET active = $2 WHERE id = $1", [id, active]);
}
