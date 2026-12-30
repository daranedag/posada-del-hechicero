import "server-only";
import type { PoolClient } from "pg";
import { unstable_cache, revalidateTag } from "next/cache";
import { publicCacheKey } from "@/lib/data/public-cache";
import { queryDatabase } from "@/lib/db/server";

export const isProductionShop = () => process.env.VERCEL_ENV === "production";
export function shopCredentialsReady() {
  return Boolean(process.env.MERCADO_PAGO_ACCESS_TOKEN && process.env.MERCADO_PAGO_WEBHOOK_SECRET
    && process.env.RESEND_API_KEY && process.env.PDH_ORDER_FROM_EMAIL && process.env.CRON_SECRET
    && /^https:\/\//.test(process.env.NEXT_PUBLIC_APP_URL ?? ""));
}

export async function getShopControl() {
  const production = isProductionShop(), credentialsReady = shopCredentialsReady();
  let requestedEnabled = false, available = true, updatedAt: string | null = null;
  if (production) {
    try {
      const { rows } = await queryDatabase("admin", "SELECT enabled, updated_at FROM public.pdh_shop_settings WHERE id=true");
      available = !!rows[0];
      requestedEnabled = rows[0]?.enabled === true;
      updatedAt = typeof rows[0]?.updated_at === "string" ? rows[0].updated_at : null;
    } catch { available = false; }
  } else requestedEnabled = process.env.PDH_SHOP_ENABLED === "true";
  return { production, available, requestedEnabled, credentialsReady, updatedAt,
    enabled: available && requestedEnabled && credentialsReady };
}

export async function shopEnabled() {
  return (await getShopControl()).enabled;
}

const quoteShopTag = "pdh-shop-quote-enabled";
const readQuoteEnabled = unstable_cache(async () => {
  const { rows } = await queryDatabase("admin", "SELECT enabled FROM public.pdh_shop_settings WHERE id=true");
  return rows[0]?.enabled === true;
}, publicCacheKey("shop-quote-enabled"), { tags: [quoteShopTag], revalidate: 15 });

/** Only the UI hint is cached; confirmation and approval always read/lock live settings. */
export async function shopEnabledForQuote() {
  if (!shopCredentialsReady()) return false;
  if (!isProductionShop()) return process.env.PDH_SHOP_ENABLED === "true";
  try { return await readQuoteEnabled(); } catch { return false; }
}

// Serialize new orders/approvals with the administrative pause.
export async function lockProductionShopEnabled(client: PoolClient) {
  if (!isProductionShop()) return true;
  if (!shopCredentialsReady()) return false;
  const { rows } = await client.query("SELECT enabled FROM public.pdh_shop_settings WHERE id=true FOR SHARE");
  return rows[0]?.enabled === true;
}

export async function setProductionShopEnabled(enabled: boolean, expected: boolean, adminId: string) {
  if (!isProductionShop() || (enabled && !shopCredentialsReady())) return false;
  const { rows } = await queryDatabase("admin", `UPDATE public.pdh_shop_settings
    SET enabled=$1, updated_by=$2, updated_at=now() WHERE id=true AND enabled=$3 RETURNING id`, [enabled, adminId, expected]);
  if (rows[0]) { try { revalidateTag(quoteShopTag, { expire: 0 }); } catch { /* The live switch is committed; the UI hint also has a short TTL. */ } }
  return !!rows[0];
}
