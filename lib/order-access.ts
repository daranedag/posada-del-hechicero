import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const recoveryDuration = 90 * 24 * 60 * 60;
const uuid = z.string().uuid();
const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(`pdh-order-access:v1:${payload}`).digest("base64url");
export function recoverySecret() { return process.env.PDH_ORDER_RECOVERY_SECRET || process.env.NEON_AUTH_COOKIE_SECRET || ""; }

export function createOrderAccess(id: string, createdAt: string, secret: string) {
  const expiry = Math.floor(Date.parse(createdAt) / 1000) + recoveryDuration;
  if (!uuid.safeParse(id).success || !Number.isSafeInteger(expiry) || secret.length < 32) return null;
  const payload = `${id}.${expiry}`;
  return `${payload}.${sign(payload, secret)}`;
}

export function verifyOrderAccess(token: string, secret: string, now = Math.floor(Date.now() / 1000)) {
  if (secret.length < 32 || token.length > 120) return null;
  const [id, expiry, signature, extra] = token.split(".");
  if (extra !== undefined || !uuid.safeParse(id).success || !/^\d{1,12}$/.test(expiry ?? "") || !/^[A-Za-z0-9_-]{43}$/.test(signature ?? "")) return null;
  const expires = Number(expiry);
  if (expires <= now || expires > now + recoveryDuration) return null;
  const expected = sign(`${id}.${expiry}`, secret);
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  return { id, expires };
}

/** The token lives in the fragment, never in server request URLs or referrers. */
export function orderTrackingUrl(order: { id: string; user_id: string | null; created_at: string }, base: string, secret: string) {
  try {
    const origin = new URL(base);
    if (origin.protocol !== "https:" || origin.username || origin.password) return undefined;
    const url = new URL(`/compras/${order.id}`, origin);
    if (!order.user_id) {
      const token = createOrderAccess(order.id, order.created_at, secret);
      if (token) url.hash = `acceso=${token}`;
    }
    return url.toString();
  } catch { return undefined; }
}
