// Log only known operational codes, never database messages, session data,
// connection strings or arbitrary error payloads.
const knownCodes = new Set([
  "AUTH_SESSION", "IDENTITY_CONFLICT", "ENOTFOUND", "EAI_AGAIN",
  "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT",
]);

export function customerFailureCode(error: unknown): string {
  if (!error || typeof error !== "object") return "UNKNOWN";
  const code = "code" in error ? error.code : undefined;
  if (typeof code === "string" && (/^[0-9A-Z]{5}$/.test(code) || knownCodes.has(code))) return code;
  const cause = "cause" in error ? error.cause : undefined;
  if (cause && typeof cause === "object" && "code" in cause) {
    const nested = cause.code;
    if (typeof nested === "string" && knownCodes.has(nested)) return nested;
  }
  return "UNKNOWN";
}
