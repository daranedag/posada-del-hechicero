import { createHmac } from "node:crypto";
import { isIP } from "node:net";

export const shopLimits = {
  "quote-ip": { limit: 120, seconds: 300 },
  "confirm-ip": { limit: 15, seconds: 900 },
  "confirm-email": { limit: 5, seconds: 3600 },
} as const;
export type ShopLimitScope = keyof typeof shopLimits;

export function shopClientIp(headers: Headers, onVercel: boolean) {
  // Vercel supplies this header. Never trust client-controlled forwarding headers.
  const value = onVercel ? headers.get("x-vercel-forwarded-for")?.trim() ?? "" : "";
  if (isIP(value) === 4) return value;
  if (isIP(value) === 6) {
    try {
      const canonical = new URL(`http://[${value}]/`).hostname.slice(1,-1);
      const [left, right] = canonical.split("::");
      const first = left ? left.split(":") : [];
      const last = right ? right.split(":") : [];
      const groups = right === undefined ? first : [...first, ...Array(8-first.length-last.length).fill("0"), ...last];
      // Treat IPv4-mapped addresses as IPv4 and IPv6 privacy addresses as a /64.
      if (groups.slice(0,5).every(group => group === "0") && groups[5] === "ffff") {
        const a = parseInt(groups[6],16), b = parseInt(groups[7],16);
        return [a >> 8, a & 255, b >> 8, b & 255].join(".");
      }
      return groups.slice(0,4).join(":") + "::/64";
    } catch { return "unknown"; }
  }
  return "unknown";
}

export function shopLimitHash(scope: ShopLimitScope, value: string, secret: string) {
  if (!secret) throw new Error("Missing checkout rate limit secret");
  return createHmac("sha256", secret).update(`shop-rate-v1:${scope}:${value.trim().toLowerCase()}`).digest("hex");
}

export const shopLimitSql = `INSERT INTO public.pdh_shop_rate_limits (scope,key_hash,hits,expires_at)
  VALUES ($1,$2,1,now()+($3::int * interval '1 second'))
  ON CONFLICT (scope,key_hash) DO UPDATE SET
    hits=CASE WHEN pdh_shop_rate_limits.expires_at<=now() THEN 1 ELSE pdh_shop_rate_limits.hits+1 END,
    expires_at=CASE WHEN pdh_shop_rate_limits.expires_at<=now() THEN EXCLUDED.expires_at ELSE pdh_shop_rate_limits.expires_at END
  WHERE pdh_shop_rate_limits.expires_at<=now() OR pdh_shop_rate_limits.hits<$4
  RETURNING hits`;
