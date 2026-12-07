import "server-only";
import { cookies } from "next/headers";
import { NEON_AUTH_SESSION_COOKIE_NAME } from "@neon/auth/server";
import { auth } from "./server";
import { queryDatabase } from "@/lib/db/server";

export interface CustomerIdentity { id: string; email: string; name: string }

export async function getCustomerIdentity(): Promise<CustomerIdentity | null> {
  // Signed-out visitors do not need a round trip to Neon Auth or PostgreSQL.
  // A cookie's presence is only a fast negative check, never authentication.
  if (!(await cookies()).has(NEON_AUTH_SESSION_COOKIE_NAME)) return null;
  const { data, error } = await auth.getSession();
  const user = data?.user;
  if (error?.status === 401 || error?.status === 403) return null;
  if (error) throw Object.assign(new Error("No pudimos comprobar tu sesión."), { code: "AUTH_SESSION" });
  if (!user?.emailVerified) return null;
  const email = user.email.trim().toLowerCase();
  const name = (user.name?.trim() || email.split("@")[0] || "Aventurero").slice(0, 80);
  // Prefer the already-linked identity; never reassign a UUID to another Auth account.
  const linked = await queryDatabase("admin", "SELECT id FROM public.pdh_users WHERE neon_auth_user_id=$1", [user.id]);
  if (linked.rows[0]) return { id: String(linked.rows[0].id), email, name };
  const { rows } = await queryDatabase("admin", `
    INSERT INTO public.pdh_users (email,email_verified,profile,neon_auth_user_id)
    VALUES ($1,true,$2::jsonb,$3)
    ON CONFLICT (lower(email)) DO UPDATE SET
      neon_auth_user_id=EXCLUDED.neon_auth_user_id, email_verified=true, updated_at=now()
    WHERE public.pdh_users.neon_auth_user_id IS NULL OR public.pdh_users.neon_auth_user_id=EXCLUDED.neon_auth_user_id
    RETURNING id`, [email, JSON.stringify({ name }), user.id]);
  if (!rows[0]) throw Object.assign(new Error("No pudimos vincular esta cuenta de forma segura."), { code: "IDENTITY_CONFLICT" });
  return { id: String(rows[0].id), email, name };
}
