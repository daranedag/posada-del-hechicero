import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verifica la firma `x-signature` de una notificación de Mercado Pago.
 * Manifiesto: `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` (omitiendo las partes ausentes),
 * firmado con HMAC-SHA256 y la clave secreta de webhooks de la aplicación.
 */
export function verifyMercadoPagoSignature({ signature, requestId, dataId, secret }: {
  signature: string | null;
  requestId: string | null;
  dataId: string | null;
  secret: string;
}) {
  if (!signature || !secret) return false;
  const parts = Object.fromEntries(signature.split(",").map(part => {
    const [key, ...rest] = part.trim().split("=");
    return [key, rest.join("=")];
  }));
  const ts = parts.ts, v1 = parts.v1;
  if (!ts || !v1 || !/^\d+$/.test(ts) || !/^[0-9a-f]{64}$/i.test(v1)) return false;
  // No se limita la antigüedad: Mercado Pago reintenta con la firma original, y repetir una
  // notificación no tiene efecto porque el estado se lee siempre desde la API y se aplica una sola vez.
  const id = dataId && /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  let manifest = "";
  if (id) manifest += `id:${id};`;
  if (requestId) manifest += `request-id:${requestId};`;
  manifest += `ts:${ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest();
  const given = Buffer.from(v1, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
