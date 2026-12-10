import { brand } from "./brand";

/** Google shows about 60 characters of a title and about 160 of a description. */
export const titleLimit = 60;
export const descriptionMin = 110;
export const descriptionLimit = 160;
const suffix = ` | ${brand.name}`;

/**
 * Keeps the store name in product titles only when the whole title still fits. Very long
 * names stay whole: cutting them would give variants (colors, sizes) the same title.
 */
export function productMetaTitle(name: string): string | { absolute: string } {
  return name.length + suffix.length <= titleLimit ? name : { absolute: name };
}

/** Completes short descriptions with where and how to buy, never cutting a word. */
export function productMetaDescription(description: string, name: string, catalogTitle: string) {
  const base = (description || `${name}: ${catalogTitle} en ${brand.name}.`).replace(/\s+/g, " ").trim();
  const text = base.length >= descriptionMin ? base : `${base} Disponible en ${brand.name}, tienda de juegos en Valdivia. Retiro en tienda o envío a todo Chile.`;
  if (text.length <= descriptionLimit) return text;
  const cut = text.slice(0, descriptionLimit - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), descriptionMin)).trimEnd()}…`;
}
