import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

/** Sin 0/O, 1/I/L: el código se lee en una pantalla y se escribe en otra. */
const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const pinPattern = /^\d{4,6}$/;
export const maxPinAttempts = 5;
export const lockMinutes = 15;
export const sessionHours = 14;

export const hashToken = (value: string) => createHash("sha256").update(value).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");
export const newDeviceCode = () => Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join("");
export const normalizeDeviceCode = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** 1111, 1234 o 4321 son los primeros que alguien probaría. */
export function isWeakPin(pin: string) {
  const steps = new Set([...pin].slice(1).map((digit, i) => Number(digit) - Number(pin[i])));
  return steps.size === 1 && [0, 1, -1].includes([...steps][0]);
}

const derive = (pin: string, salt: Buffer) => new Promise<Buffer>((resolve, reject) =>
  scrypt(pin, salt, 32, (error, key) => error ? reject(error) : resolve(key)));

export async function hashPin(pin: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}:${(await derive(pin, salt)).toString("base64")}`;
}

export async function verifyPin(pin: string, stored: string) {
  const [salt, key] = stored.split(":").map(part => Buffer.from(part, "base64"));
  return !!key && key.length === 32 && timingSafeEqual(await derive(pin, salt), key);
}
