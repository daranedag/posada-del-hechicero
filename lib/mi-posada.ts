import { z } from "zod";
import { eventIntentSchema, type EventChoice } from "@/lib/player-portal";

export const interests = {
  "juegos-de-mesa": "Juegos de mesa",
  "magic-competitivo": "Magic competitivo",
  "magic-casual": "Magic casual / Commander",
  pokemon: "Pokémon TCG",
  singles: "Cartas sueltas",
  accesorios: "Accesorios TCG",
  imprimantes: "Imprimantes",
  comunidad: "Eventos y comunidad",
} as const;

export const avatars = {
  initials: "Mis iniciales",
  wizard: "Hechicero",
  dice: "Dado",
  cards: "Cartas",
  flame: "Llama",
  moon: "Luna",
  shield: "Escudo",
  sparkles: "Estrellas",
} as const;

export const consultLimit = 30;
export const favoriteLimit = 200;
export const itemReferenceSchema = z.object({
  type: z.enum(["product", "pokemon-single"]),
  id: z.string().uuid(),
});
export type ItemReference = z.infer<typeof itemReferenceSchema>;

export const profileSchema = z.object({
  displayName: z.string().trim().min(1).max(80),
  nickname: z.string().trim().max(40),
  avatar: z.enum(Object.keys(avatars) as (keyof typeof avatars)[]),
  interests: z.array(z.enum(Object.keys(interests) as (keyof typeof interests)[]))
    .max(Object.keys(interests).length).transform(values => [...new Set(values)]),
});
export type CustomerProfile = z.infer<typeof profileSchema>;
export interface SavedItem extends ItemReference {
  name: string;
  kind: string;
  price: string | null;
  image: string | null;
  href: string | null;
  availability: string;
}
export interface CustomerAccount {
  userId: string;
  email: string;
  profile: CustomerProfile;
  favorites: SavedItem[];
  consult: SavedItem[];
  eventChoices: EventChoice[];
}

const list = z.enum(["favorite", "consult"]);
export const customerMutationSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("profile"), userId: z.string().uuid(), profile: profileSchema }),
  z.object({ action: z.literal("item"), userId: z.string().uuid(), list, item: itemReferenceSchema, saved: z.boolean() }),
  z.object({ action: z.literal("merge-consult"), userId: z.string().uuid(), items: z.array(itemReferenceSchema).max(consultLimit) }),
  z.object({ action: z.literal("clear-consult"), userId: z.string().uuid() }),
  z.object({ action: z.literal("event"), userId: z.string().uuid(), event: eventIntentSchema }),
  z.object({ action: z.literal("logout"), userId: z.string().uuid() }),
]);
export type CustomerMutation = z.input<typeof customerMutationSchema>;
export function itemKey(item: ItemReference) { return `${item.type}:${item.id}`; }
export function uniqueReferences(items: ItemReference[]) {
  return [...new Map(items.map(item => [itemKey(item), item])).values()];
}

// A login return is allowed only on public shopping pages or the account.
// Never accept protocol-relative URLs, backslashes, or privileged routes.
export function safeCustomerReturn(value: unknown): string {
  if (typeof value !== "string" || value.length > 1000 || !value.startsWith("/") || value.startsWith("//") || /[\\\x00-\x1f]/.test(value)) return "/mi-posada";
  try {
    const url = new URL(value, "https://posada.invalid");
    const publicPath = /^(?:\/$|\/(?:mi-posada|buscar|producto|juegos-de-mesa|magic|pokemon|accesorios|singles|preventas|carro|compras)(?:\/|$))/;
    const tournamentPath = /^\/torneos(?:\/[A-Z0-9]{6,12}(?:\/mi-lista)?)?\/?$/i;
    if (url.origin !== "https://posada.invalid" || (!publicPath.test(url.pathname) && !tournamentPath.test(url.pathname)) || url.pathname.startsWith("/mi-posada/")) return "/mi-posada";
    return url.pathname + url.search + url.hash;
  } catch { return "/mi-posada"; }
}
