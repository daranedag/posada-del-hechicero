import "server-only";
import { cache } from "react";
import { publicDb } from "@/lib/db/public";
import {
  isSiteTemplate,
  moxfieldLinks,
  normalizeHeroMode,
  normalizeSectionOrder,
  SITE_TEMPLATE_IDS,
  templateOrderKey,
  type TemplateOrders,
} from "@/lib/site-appearance";

export const ACTIVE_TEMPLATE_KEY = "home_template";
export const SINGLES_MOXFIELD_KEY = "singles_moxfield";
export const HERO_MODE_KEY = "home_hero_mode";
export const FOOTER_DESCRIPTION_KEY = "footer_description";
export const FOOTER_DESCRIPTION_MAX_LENGTH = 300;

const DEFAULT_FOOTER_DESCRIPTION = "Juegos de mesa, TCG y juego organizado en el corazón de Valdivia.";

export async function readSiteAppearance() {
  const { data, error } = await publicDb.from("pdh_site_settings")
    .select("key,value_text")
    .in("key", [ACTIVE_TEMPLATE_KEY, SINGLES_MOXFIELD_KEY, HERO_MODE_KEY, FOOTER_DESCRIPTION_KEY, ...SITE_TEMPLATE_IDS.map(templateOrderKey)]);
  if (error) console.error("No se pudo cargar el diseño del sitio", error.code);

  const settings = new Map(data?.map((row) => [row.key, row.value_text]));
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
    singles: moxfieldLinks(settings.get(SINGLES_MOXFIELD_KEY)),
    unavailable: !!error,
  };
}

export const getSiteAppearance = cache(readSiteAppearance);
