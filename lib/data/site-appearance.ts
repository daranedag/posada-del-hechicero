import "server-only";
import { brand } from "@/lib/brand";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { publicDb } from "@/lib/db/public";
import { publicCacheKey, publicCacheTags, publicContentTtl } from "@/lib/data/public-cache";
import {
  isSiteTemplate,
  normalizeHeroMode,
  normalizeSectionOrder,
  SITE_TEMPLATE_IDS,
  templateOrderKey,
  type TemplateOrders,
} from "@/lib/site-appearance";

export const ACTIVE_TEMPLATE_KEY = "home_template";
export const HERO_MODE_KEY = "home_hero_mode";
export const FOOTER_DESCRIPTION_KEY = "footer_description";
export const FOOTER_DESCRIPTION_MAX_LENGTH = 300;

const DEFAULT_FOOTER_DESCRIPTION = brand.description;

function resolveSiteAppearance(rows: { key: unknown; value_text: unknown }[], unavailable: boolean) {
  const settings = new Map(rows.map(row => [row.key, row.value_text]));
  const active = settings.get(ACTIVE_TEMPLATE_KEY);
  const footerDescription = settings.get(FOOTER_DESCRIPTION_KEY);
  const activeTemplate = isSiteTemplate(active) ? active : "classic";
  const orders = Object.fromEntries(SITE_TEMPLATE_IDS.map((template) => [
    template, normalizeSectionOrder(template, settings.get(templateOrderKey(template))),
  ])) as TemplateOrders;

  return {
    activeTemplate,
    footerDescription: typeof footerDescription === "string" ? footerDescription : DEFAULT_FOOTER_DESCRIPTION,
    heroMode: normalizeHeroMode(settings.get(HERO_MODE_KEY)),
    orders,
    unavailable,
  };
}

export async function readSiteAppearance() {
  const { data, error } = await publicDb.from("pdh_site_settings")
    .select("key,value_text")
    .in("key", [ACTIVE_TEMPLATE_KEY, HERO_MODE_KEY, FOOTER_DESCRIPTION_KEY, ...SITE_TEMPLATE_IDS.map(templateOrderKey)]);
  if (error) console.error("No se pudo cargar el diseño del sitio", error.code);
  return resolveSiteAppearance((data ?? []) as { key: unknown; value_text: unknown }[], !!error);
}

const cachedSiteAppearance = unstable_cache(async () => {
  const appearance = await readSiteAppearance();
  if (appearance.unavailable) throw new Error("Diseño del sitio no disponible.");
  return appearance;
}, publicCacheKey("appearance-v2"), { tags: [publicCacheTags.appearance], revalidate: publicContentTtl.appearance });

export const getSiteAppearance = cache(async () => {
  try { return await cachedSiteAppearance(); }
  catch { return resolveSiteAppearance([], true); }
});
