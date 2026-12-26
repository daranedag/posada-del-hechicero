import "server-only";
import { queryDatabase, withDatabaseTransaction } from "@/lib/db/server";
import { hashPin, hashToken, lockMinutes, maxPinAttempts, newDeviceCode, newToken, sessionHours, verifyPin } from "@/lib/pos-access";

export interface Seller { id: string; name: string; active: boolean; hasPin: boolean; locked: boolean }
export interface PosDevice { id: string; name: string; pending: boolean; lastUsed: string | null }

const isDuplicate = (error: unknown) => (error as { code?: string } | null)?.code === "23505";

export async function listSellerAccounts(): Promise<Seller[]> {
  const { rows } = await queryDatabase("admin", `SELECT id, name, active, pin_hash IS NOT NULL AS has_pin, COALESCE(locked_until > now(), false) AS locked
    FROM public.pdh_sellers ORDER BY active DESC, name`);
  return rows.map(row => ({ id: String(row.id), name: String(row.name), active: !!row.active, hasPin: !!row.has_pin, locked: !!row.locked }));
}

export async function createSeller(name: string, pin: string, adminId: string): Promise<"ok" | "duplicate"> {
  try {
    await queryDatabase("admin", "INSERT INTO public.pdh_sellers (name, pin_hash, created_by) VALUES ($1, $2, $3)", [name, await hashPin(pin), adminId]);
    return "ok";
  } catch (error) { if (isDuplicate(error)) return "duplicate"; throw error; }
}

/** Cambiar el PIN desbloquea la cuenta y cierra sus sesiones abiertas. */
export async function setSellerPin(id: string, pin: string) {
  const hash = await hashPin(pin);
  await withDatabaseTransaction("admin", async client => {
    await client.query("UPDATE public.pdh_sellers SET pin_hash = $2, failed_attempts = 0, locked_until = NULL WHERE id = $1", [id, hash]);
    await client.query("DELETE FROM public.pdh_pos_sessions WHERE seller_id = $1", [id]);
  });
}

export async function setSellerActive(id: string, active: boolean) {
  await withDatabaseTransaction("admin", async client => {
    await client.query("UPDATE public.pdh_sellers SET active = $2 WHERE id = $1", [id, active]);
    if (!active) await client.query("DELETE FROM public.pdh_pos_sessions WHERE seller_id = $1", [id]);
  });
}

export async function listPosDevices(): Promise<PosDevice[]> {
  const { rows } = await queryDatabase("admin", `SELECT id, name, token_hash IS NULL AS pending, last_used_at FROM public.pdh_pos_devices
    WHERE revoked_at IS NULL AND (token_hash IS NOT NULL OR code_expires_at > now()) ORDER BY created_at`);
  return rows.map(row => ({ id: String(row.id), name: String(row.name), pending: !!row.pending, lastUsed: row.last_used_at ? String(row.last_used_at) : null }));
}

/** Devuelve el código en claro una sola vez, para escribirlo en el computador de la caja. */
export async function createDeviceCode(name: string, adminId: string) {
  const code = newDeviceCode();
  await withDatabaseTransaction("admin", async client => {
    await client.query("DELETE FROM public.pdh_pos_devices WHERE token_hash IS NULL AND code_expires_at <= now()");
    await client.query(`INSERT INTO public.pdh_pos_devices (name, code_hash, code_expires_at, created_by)
      VALUES ($1, $2, now() + interval '10 minutes', $3)`, [name, hashToken(code), adminId]);
  });
  return code;
}

export async function revokeDevice(id: string) {
  await withDatabaseTransaction("admin", async client => {
    await client.query("UPDATE public.pdh_pos_devices SET revoked_at = COALESCE(revoked_at, now()), code_hash = NULL, code_expires_at = NULL WHERE id = $1", [id]);
    await client.query("DELETE FROM public.pdh_pos_sessions WHERE device_id = $1", [id]);
  });
}

/** Canjea el código por el token del computador. El UPDATE es atómico: un código sirve una sola vez. */
export async function redeemDeviceCode(code: string) {
  const token = newToken();
  const { rowCount } = await queryDatabase("admin", `UPDATE public.pdh_pos_devices
    SET token_hash = $2, code_hash = NULL, code_expires_at = NULL, last_used_at = now()
    WHERE code_hash = $1 AND code_expires_at > now() AND revoked_at IS NULL`, [hashToken(code), hashToken(token)]);
  return rowCount === 1 ? token : null;
}

export async function findDevice(token: string) {
  const { rows } = await queryDatabase("admin", "SELECT id, name FROM public.pdh_pos_devices WHERE token_hash = $1 AND revoked_at IS NULL", [hashToken(token)]);
  return rows[0] ? { id: String(rows[0].id), name: String(rows[0].name) } : null;
}

export async function listLoginSellers() {
  const { rows } = await queryDatabase("admin", "SELECT id, name FROM public.pdh_sellers WHERE active AND pin_hash IS NOT NULL ORDER BY name");
  return rows.map(row => ({ id: String(row.id), name: String(row.name) }));
}

export type PinLogin = { ok: true; token: string } | { ok: false; reason: "pin" | "locked"; left?: number };

/** La fila queda bloqueada mientras se comprueba, así que varios intentos a la vez no saltan el límite. */
export async function loginWithPin(sellerId: string, pin: string, deviceId: string): Promise<PinLogin> {
  return withDatabaseTransaction("admin", async client => {
    const { rows } = await client.query(`SELECT pin_hash, failed_attempts, COALESCE(locked_until > now(), false) AS locked
      FROM public.pdh_sellers WHERE id = $1 AND active AND pin_hash IS NOT NULL FOR UPDATE`, [sellerId]);
    const seller = rows[0];
    if (!seller) return { ok: false, reason: "pin" };
    if (seller.locked) return { ok: false, reason: "locked" };
    if (!await verifyPin(pin, seller.pin_hash)) {
      const failed = Number(seller.failed_attempts) + 1, lock = failed >= maxPinAttempts;
      await client.query(`UPDATE public.pdh_sellers SET failed_attempts = $2,
        locked_until = CASE WHEN $3 THEN now() + make_interval(mins => $4) END WHERE id = $1`, [sellerId, lock ? 0 : failed, lock, lockMinutes]);
      return lock ? { ok: false, reason: "locked" } : { ok: false, reason: "pin", left: maxPinAttempts - failed };
    }
    const token = newToken();
    await client.query("UPDATE public.pdh_sellers SET failed_attempts = 0, locked_until = NULL WHERE id = $1", [sellerId]);
    await client.query("DELETE FROM public.pdh_pos_sessions WHERE expires_at <= now()");
    await client.query("INSERT INTO public.pdh_pos_sessions (token_hash, seller_id, device_id, expires_at) VALUES ($1, $2, $3, now() + make_interval(hours => $4))",
      [hashToken(token), sellerId, deviceId, sessionHours]);
    await client.query("UPDATE public.pdh_pos_devices SET last_used_at = now() WHERE id = $1", [deviceId]);
    return { ok: true, token };
  });
}

/** La sesión vale solo junto al computador donde se abrió. */
export async function findSellerSession(session: string, device: string) {
  const { rows } = await queryDatabase("admin", `SELECT s.id, s.name FROM public.pdh_pos_sessions x
    JOIN public.pdh_sellers s ON s.id = x.seller_id AND s.active
    JOIN public.pdh_pos_devices d ON d.id = x.device_id AND d.revoked_at IS NULL AND d.token_hash = $2
    WHERE x.token_hash = $1 AND x.expires_at > now()`, [hashToken(session), hashToken(device)]);
  return rows[0] ? { id: String(rows[0].id), name: String(rows[0].name) } : null;
}

export async function endSellerSession(session: string) {
  await queryDatabase("admin", "DELETE FROM public.pdh_pos_sessions WHERE token_hash = $1", [hashToken(session)]);
}
