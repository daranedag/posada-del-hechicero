export const SITE_TEMPLATES = {
  classic: { name: "Original", description: "La portada actual de la Posada." },
  gazette: { name: "Gaceta", description: "Portada editorial con fotografía amplia y titulares de marca." },
  table: { name: "Mesa de juego", description: "Fotografía enmarcada y fichas de información." },
  river: { name: "Bitácora", description: "Bloque morado, fotografía panorámica y una franja para orientarse." },
  showcase: { name: "Vitrina", description: "Fotografía vertical, composición diagonal y detalles dorados." },
} as const;

export type SiteTemplate = keyof typeof SITE_TEMPLATES;
export const SITE_TEMPLATE_IDS = Object.keys(SITE_TEMPLATES) as SiteTemplate[];
export const templateOrderKey = (template: SiteTemplate) => `home_order_${template}`;

export const HERO_MODES = { static: "Foto fija", carousel: "Carrusel" } as const;
export type HeroMode = keyof typeof HERO_MODES;

export function isHeroMode(value: unknown): value is HeroMode {
  return typeof value === "string" && Object.hasOwn(HERO_MODES, value);
}

export function normalizeHeroMode(value: unknown): HeroMode {
  return isHeroMode(value) ? value : "static";
}

export const HOME_SECTIONS = {
  hero: "Portada",
  calendar: "Calendario",
  social: "Redes sociales",
  address: "Dirección",
  hours: "Horarios",
  contact: "Contacto",
} as const;

export type HomeSection = keyof typeof HOME_SECTIONS;
export type TemplateOrders = Record<SiteTemplate, HomeSection[]>;

export const DEFAULT_SECTION_ORDERS = {
  classic: ["hero", "calendar", "social", "address", "hours", "contact"],
  gazette: ["hero", "calendar", "social", "address", "hours", "contact"],
  table: ["hero", "calendar", "social", "hours", "address", "contact"],
  river: ["hero", "address", "hours", "calendar", "social", "contact"],
  showcase: ["hero", "calendar", "social", "hours", "address", "contact"],
} satisfies TemplateOrders;

export function isSiteTemplate(value: unknown): value is SiteTemplate {
  return typeof value === "string" && Object.hasOwn(SITE_TEMPLATES, value);
}

function isHomeSection(value: string): value is HomeSection {
  return Object.hasOwn(HOME_SECTIONS, value);
}

export function isCompleteSectionOrder(value: HomeSection[]) {
  return value.length === Object.keys(HOME_SECTIONS).length
    && new Set(value).size === value.length
    && value.every(isHomeSection);
}

export function readSectionOrder(value: unknown): HomeSection[] {
  return typeof value === "string" ? value.split(",").filter(isHomeSection) : [];
}

export function normalizeSectionOrder(template: SiteTemplate, value: unknown): HomeSection[] {
  return [...new Set([...readSectionOrder(value), ...DEFAULT_SECTION_ORDERS[template]])];
}
