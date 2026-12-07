import "server-only";
import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from "node:crypto";
import { get } from "node:https";
import { normalizeInstagramPosts, type InstagramPost } from "@/lib/instagram-posts";

export const instagramUsername = "posada.delhechicero";
export const instagramSyncInterval = 15 * 60 * 1000;
const day = 24 * 60 * 60 * 1000;
export const instagramRenewalInterval = 30 * day;
const aad = Buffer.from("pdh:instagram:token:v1");

const messages = {
  missing_token: "No hay un token de Instagram configurado.",
  encryption: "Falta la clave de cifrado o no coincide con la credencial guardada.",
  authentication: "Instagram rechazó el token. Puede haber vencido o sido revocado; conecta uno nuevo.",
  permission: "Instagram rechazó los permisos de la aplicación.",
  rate_limit: "Instagram limitó temporalmente las solicitudes.",
  account: "El token o las publicaciones no corresponden a @posada.delhechicero.",
  empty: "Instagram no devolvió publicaciones válidas. Se conservan las últimas guardadas.",
  response: "Instagram devolvió una respuesta inesperada.",
  network: "No se pudo conectar con Instagram.",
  database: "No se pudo consultar o actualizar la integración en Neon.",
  busy: "Hay una sincronización en curso. Inténtalo de nuevo en unos segundos.",
} as const;
export type InstagramErrorCode = keyof typeof messages;
export class InstagramError extends Error {
  constructor(readonly code: InstagramErrorCode) { super(messages[code]); }
}
export function instagramErrorMessage(code: string | null) {
  return code && Object.hasOwn(messages, code) ? messages[code as InstagramErrorCode] : null;
}

export function hasInstagramEncryptionKey(key = process.env.IG_TOKEN_ENCRYPTION_KEY) {
  return typeof key === "string" && /^[0-9a-f]{64}$/i.test(key);
}
function encryptionKey(key: string | undefined) {
  if (!hasInstagramEncryptionKey(key)) throw new InstagramError("encryption");
  return Buffer.from(key!, "hex");
}
export function encryptInstagramToken(token: string, key = process.env.IG_TOKEN_ENCRYPTION_KEY) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(key), iv);
  cipher.setAAD(aad);
  const data = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return ["v1", iv.toString("hex"), cipher.getAuthTag().toString("hex"), data.toString("hex")].join(".");
}
export function decryptInstagramToken(value: string, key = process.env.IG_TOKEN_ENCRYPTION_KEY) {
  try {
    const [version, iv, tag, data, ...rest] = value.split(".");
    if (version !== "v1" || rest.length || !/^[a-f0-9]{24}$/.test(iv) || !/^[a-f0-9]{32}$/.test(tag) || !/^(?:[a-f0-9]{2})+$/.test(data)) throw new Error();
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(key), Buffer.from(iv, "hex"));
    decipher.setAAD(aad);
    decipher.setAuthTag(Buffer.from(tag, "hex"));
    return Buffer.concat([decipher.update(Buffer.from(data, "hex")), decipher.final()]).toString("utf8");
  } catch { throw new InstagramError("encryption"); }
}

export function instagramSyncDue(lastAttempt: string | null, now = Date.now()) {
  return !lastAttempt || now - Date.parse(lastAttempt) >= instagramSyncInterval;
}
export function instagramRenewalDue({ savedAt, renewedAt, attemptedAt, expiresAt }: {
  savedAt: string | null; renewedAt: string | null; attemptedAt: string | null; expiresAt: string | null;
}, now = Date.now()) {
  // Meta rejects refreshes during the first 24 hours, and after expiry.
  if (expiresAt && Date.parse(expiresAt) <= now) return false;
  if (attemptedAt && now - Date.parse(attemptedAt) < day) return false;
  if (savedAt && now - Date.parse(savedAt) < day) return false;
  return !renewedAt || now - Date.parse(renewedAt) >= instagramRenewalInterval ||
    (expiresAt !== null && Date.parse(expiresAt) - now <= 15 * day);
}

export function cronAuthorized(authorization: string | null, secret: string | undefined) {
  if (!secret || !authorization) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(authorization);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

type ApiResult = { status: number; body: unknown };
export type InstagramTransport = (url: URL, token?: string) => Promise<ApiResult>;
// The refresh endpoint requires the token as a query parameter. Native HTTPS
// avoids Next's fetch caching/logging/URL instrumentation; never log the URL,
// response body, exception or credentials. Do not follow redirects.
const request: InstagramTransport = (url, token) => new Promise((resolve, reject) => {
  const req = get(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} }, response => {
    const chunks: Buffer[] = [];
    let size = 0;
    response.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > 1024 * 1024) { req.destroy(); reject(new InstagramError("response")); }
      else chunks.push(chunk);
    });
    response.on("end", () => {
      try { resolve({ status: response.statusCode ?? 0, body: JSON.parse(Buffer.concat(chunks).toString("utf8")) }); }
      catch { reject(new InstagramError("response")); }
    });
    response.on("error", () => reject(new InstagramError("network")));
    response.on("aborted", () => reject(new InstagramError("network")));
  });
  const timeout = setTimeout(() => { req.destroy(); reject(new InstagramError("network")); }, 8000);
  req.on("close", () => clearTimeout(timeout));
  req.on("error", () => reject(new InstagramError("network")));
});

async function api(url: URL, token: string | undefined, transport: InstagramTransport) {
  let result: ApiResult;
  try { result = await transport(url, token); }
  catch (error) { throw error instanceof InstagramError ? error : new InstagramError("network"); }
  const body = result.body && typeof result.body === "object" ? result.body as Record<string, unknown> : {};
  const error = body.error && typeof body.error === "object" ? body.error as Record<string, unknown> : null;
  if (result.status !== 200 || error) {
    const code = error?.code;
    if (result.status === 401 || code === 190 || code === 102) throw new InstagramError("authentication");
    if (result.status === 403 || code === 10 || code === 200) throw new InstagramError("permission");
    if (result.status === 429 || [4, 17, 32, 613].includes(Number(code))) throw new InstagramError("rate_limit");
    throw new InstagramError("response");
  }
  return body;
}

export async function verifyInstagramAccount(token: string, transport = request) {
  const url = new URL("https://graph.instagram.com/v25.0/me");
  url.searchParams.set("fields", "username");
  const body = await api(url, token, transport);
  if (typeof body.username !== "string" || body.username.toLowerCase() !== instagramUsername) throw new InstagramError("account");
}

export async function fetchInstagramPosts(token: string, transport = request): Promise<InstagramPost[]> {
  const url = new URL("https://graph.instagram.com/v25.0/me/media");
  url.searchParams.set("fields", "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,username");
  url.searchParams.set("limit", "3");
  const body = await api(url, token, transport);
  if (!Array.isArray(body.data)) throw new InstagramError("response");
  if (body.data.some(item => item && typeof item.username === "string" && item.username.toLowerCase() !== instagramUsername)) throw new InstagramError("account");
  const posts = normalizeInstagramPosts(body.data, instagramUsername);
  // An empty or partially invalid response must not overwrite a better snapshot.
  if (!posts.length) throw new InstagramError("empty");
  if (posts.length !== body.data.length) throw new InstagramError("response");
  return posts;
}

export async function renewInstagramToken(token: string, transport = request) {
  const url = new URL("https://graph.instagram.com/refresh_access_token");
  url.searchParams.set("grant_type", "ig_refresh_token");
  url.searchParams.set("access_token", token);
  const body = await api(url, undefined, transport);
  if (typeof body.access_token !== "string" || !body.access_token || typeof body.expires_in !== "number" ||
    !Number.isSafeInteger(body.expires_in) || body.expires_in <= 0 || body.expires_in > 365 * 86400) throw new InstagramError("response");
  return { token: body.access_token, expiresIn: body.expires_in };
}
