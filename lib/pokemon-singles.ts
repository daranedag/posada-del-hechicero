import { z } from "zod";

export const pokemonSinglesPath = "/singles/pokemon";
export const adminPokemonSinglesPath = "/admin/singles/pokemon";
export const magicSinglesUrl = "https://marketplace.scry.cl/posada-del-hechicero";

export const singlesLinks = [
  { href: magicSinglesUrl, label: "Magic The Gathering", external: true },
  { href: pokemonSinglesPath, label: "Pokémon" },
] as const;

export const cardLanguages = {
  es: "Español", en: "Inglés", ja: "Japonés", ko: "Coreano", pt: "Portugués",
  fr: "Francés", de: "Alemán", it: "Italiano", zh: "Chino", other: "Otro",
} as const;
export const cardConditions = {
  NM: "Near Mint (NM)", LP: "Lightly Played (LP)", MP: "Moderately Played (MP)",
  HP: "Heavily Played (HP)", DMG: "Damaged (DMG)",
} as const;
export const cardStatuses = { draft: "Borrador", published: "Publicado" } as const;
export const cardSorts = { name: "Nombre (A-Z)", "price-asc": "Menor precio", "price-desc": "Mayor precio" } as const;

const languageSchema = z.enum(Object.keys(cardLanguages) as (keyof typeof cardLanguages)[]);
const conditionSchema = z.enum(Object.keys(cardConditions) as (keyof typeof cardConditions)[]);
const statusSchema = z.enum(Object.keys(cardStatuses) as (keyof typeof cardStatuses)[]);
const wholeNumber = z.string().trim().regex(/^\d+$/, "Ingresa un número entero.").transform(Number).pipe(z.number().int().min(0).max(2147483647));
const text = (max: number) => z.string().trim().min(1, "Este campo es obligatorio.").max(max);

export const pokemonCardSchema = z.object({
  id: z.union([z.literal(""), z.string().uuid()]),
  version: z.string().regex(/^\d{0,10}$/),
  name: text(160),
  set_name: text(160),
  collector_number: text(40),
  rarity: z.string().trim().max(80).transform(value => value || null),
  language: languageSchema,
  condition: conditionSchema,
  variant: text(80),
  price_clp: z.union([z.literal("").transform(() => null), wholeNumber]),
  stock: wholeNumber,
  description: z.string().trim().max(600),
  status: statusSchema,
  image: z.string().regex(/^(|existing|imagekit:[a-zA-Z0-9_-]{1,100})$/),
});

export const pokemonCardDeleteSchema = z.object({ id: z.string().uuid(), version: z.string().regex(/^\d{1,10}$/), confirmation: z.literal("delete") });

export interface PokemonSingle {
  id: string;
  name: string;
  set_name: string;
  collector_number: string;
  rarity: string | null;
  language: keyof typeof cardLanguages;
  condition: keyof typeof cardConditions;
  variant: string;
  price_clp: number | null;
  stock: number;
  description: string;
  image_url: string | null;
}

export interface AdminPokemonSingle extends PokemonSingle {
  reserved_stock: number;
  image_key: string | null;
  status: keyof typeof cardStatuses;
  version: string;
}

export type CardSearchParams = Record<string, string | string[] | undefined>;
export function parseCardFilters(params: CardSearchParams) {
  const one = (name: string) => typeof params[name] === "string" ? params[name] : "";
  const language = languageSchema.safeParse(one("idioma"));
  const condition = conditionSchema.safeParse(one("estado"));
  const sort = z.enum(Object.keys(cardSorts) as (keyof typeof cardSorts)[]).safeParse(one("orden"));
  const page = Number(one("pagina"));
  const price = (key: string) => /^\d{1,10}$/.test(one(key)) && Number(one(key)) <= 2147483647 ? Number(one(key)) : null;
  const min = price("min"), max = price("max");
  return {
    query: one("q").trim().slice(0, 160),
    language: language.success ? language.data : "" as const,
    condition: condition.success ? condition.data : "" as const,
    inStock: one("stock") === "1",
    onlineOnly: one("online") === "1",
    min: min !== null && max !== null && min > max ? max : min,
    max: min !== null && max !== null && min > max ? min : max,
    sort: sort.success ? sort.data : "name" as const,
    page: Number.isSafeInteger(page) && page > 0 && page <= 100000 ? page : 1,
  };
}

export type CardFilters = ReturnType<typeof parseCardFilters>;

// Cache common first pages and stock/sort variants, not arbitrary search strings
// or combinations of language and condition that could multiply cache entries.
export function cacheableCardFilters(filters: CardFilters) {
  return !filters.query && !filters.language && !filters.condition && !filters.onlineOnly && filters.min === null && filters.max === null && filters.page <= 5;
}

export function cardCatalogHref(path: string, filters: CardFilters, page = filters.page, id?: string) {
  const params = new URLSearchParams();
  if (filters.query) params.set("q", filters.query);
  if (filters.language) params.set("idioma", filters.language);
  if (filters.condition) params.set("estado", filters.condition);
  if (filters.inStock) params.set("stock", "1");
  if (filters.onlineOnly) params.set("online", "1");
  if (filters.min !== null) params.set("min", String(filters.min));
  if (filters.max !== null) params.set("max", String(filters.max));
  if (filters.sort !== "name") params.set("orden", filters.sort);
  if (page > 1) params.set("pagina", String(page));
  if (id) params.set("editar", id);
  return params.size ? `${path}?${params}` : path;
}
