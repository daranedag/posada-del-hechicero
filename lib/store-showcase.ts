import { productCatalogs, stockAvailability, purchaseAvailability, type BoardGame, type ProductCatalogKey } from "./board-games";
import { cardLanguages, magicSinglesUrl, pokemonSinglesPath, type PokemonSingle } from "./pokemon-singles";
import type { ItemReference } from "./mi-posada";

const uuidPattern = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** Only products created from this moment on can be labelled «Recién agregado». */
export const RECENT_SINCE = "2026-12-05T14:20:00Z";
/** Products created this close to the newest one count as the same upload. */
export const RECENT_BATCH_HOURS = 12;

/**
 * «Recién agregado» works by replacement: only the latest upload batch keeps the label.
 * When a newer product arrives, everything older than the batch window loses it.
 */
export function recentBatch(rows: { id: string; created_at: string }[], since = RECENT_SINCE, windowHours = RECENT_BATCH_HOURS) {
  const floor = Date.parse(since);
  const eligible = rows.filter(row => Date.parse(row.created_at) >= floor);
  if (eligible.length === 0) return new Set<string>();
  const newest = Math.max(...eligible.map(row => Date.parse(row.created_at)));
  const start = newest - windowHours * 3600000;
  return new Set(eligible.filter(row => Date.parse(row.created_at) >= start).map(row => row.id));
}

/** Lowercase, accent-free text used for slugs and for search. */
export function normalizeText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function searchWords(query: string) {
  return normalizeText(query).split(/\s+/).filter(Boolean);
}

export function slugify(value: string) {
  return normalizeText(value).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
}

/** Readable product URL that still resolves by the stable product UUID. */
export function productHref(product: { id: string; name: string }) {
  const slug = slugify(product.name);
  return `/producto/${slug ? `${slug}-` : ""}${product.id}`;
}

export function productIdFromParam(param: string) {
  return uuidPattern.exec(param)?.[1]?.toLowerCase() ?? null;
}

export function catalogForProduct(category: string, gameSystem: string | null): ProductCatalogKey | null {
  const match = (Object.keys(productCatalogs) as ProductCatalogKey[]).find(key =>
    productCatalogs[key].category === category && (productCatalogs[key].gameSystem ?? null) === (gameSystem ?? null));
  return match ?? null;
}

/** Every word of the query must appear in the text, ignoring case and accents. */
export function matchesQuery(text: string, words: string[]) {
  const haystack = normalizeText(text);
  return words.length > 0 && words.every(word => haystack.includes(word));
}

/** Pesos chilenos con punto de miles y sin decimales (manual de marca, p. 5). */
export function formatClp(value: number | null) {
  if (value === null || !Number.isFinite(value)) return null;
  return `$${Math.round(value).toLocaleString("es-CL", { maximumFractionDigits: 0 }).replace(/,/g, ".")}`;
}

export type ShelfBadge = "Preventa" | "Disponible" | "Por encargo" | "Agotado" | "Consultar";

export interface ShelfItem {
  id: string;
  reference: ItemReference;
  name: string;
  detail: string;
  variantDetail?: string;
  price: string | null;
  image: string | null;
  href: string;
  badge: ShelfBadge;
  recent: boolean;
  stock: number | null;
  purchasable: boolean;
}

const badgeByAvailability = {
  preventa: "Preventa",
  disponible: "Disponible",
  por_encargo: "Por encargo",
  agotado: "Agotado",
  consultar: "Consultar",
} as const satisfies Record<BoardGame["availability"], ShelfBadge>;

// Preorders lead because they are time-sensitive; sold-out items go last.
const badgeRank: Record<ShelfBadge, number> = { Preventa: 0, Disponible: 1, "Por encargo": 2, Consultar: 3, Agotado: 4 };

export type ShowcaseProduct = Pick<BoardGame, "id" | "name" | "price_clp" | "stock" | "availability" | "images" | "recent">;
export type ShowcaseRow = Omit<ShowcaseProduct, "images" | "recent"> & { category: string; game_system: string | null; image_url: string | null };

/** Keep the catalog ordering and the first available image from the narrow storefront query. */
export function groupShowcaseProducts(rows: ShowcaseRow[], recent: ReadonlySet<string>) {
  const keys = Object.keys(productCatalogs) as ProductCatalogKey[];
  const catalogs: Record<ProductCatalogKey, ShowcaseProduct[]> = { "juegos-de-mesa": [], magic: [], pokemon: [], accesorios: [], imprimantes: [] };
  for (const row of rows) {
    const key = keys.find(catalog => productCatalogs[catalog].category === row.category && (!productCatalogs[catalog].gameSystem || productCatalogs[catalog].gameSystem === row.game_system));
    if (!key) continue;
    const { id, name, price_clp, stock, availability, image_url } = row;
    catalogs[key].push({ id, name, price_clp, stock, availability, images: image_url ? [image_url] : [], recent: recent.has(id) });
  }
  return catalogs;
}

export function toShelfItem(catalog: ProductCatalogKey, game: ShowcaseProduct): ShelfItem {
  const availability = purchaseAvailability(game.availability, game.stock, game.price_clp);
  return {
    id: `${catalog}-${game.id}`,
    reference: { type: "product", id: game.id },
    name: game.name,
    detail: productCatalogs[catalog].title,
    price: game.price_clp && game.price_clp > 0 ? formatClp(game.price_clp) : null,
    image: game.images[0] ?? null,
    href: productHref(game),
    badge: badgeByAvailability[availability],
    recent: !!game.recent,
    stock: game.stock,
    purchasable: availability === "disponible",
  };
}

// Newly added first, then by availability.
const byBadge = (a: ShelfItem, b: ShelfItem) => Number(b.recent) - Number(a.recent) || badgeRank[a.badge] - badgeRank[b.badge];

export function productShelfItems(catalogs: Partial<Record<ProductCatalogKey, ShowcaseProduct[]>>, limit = 12): ShelfItem[] {
  const perCatalog = (Object.keys(catalogs) as ProductCatalogKey[]).map(catalog => (catalogs[catalog] ?? [])
    .filter(game => game.images.length > 0)
    .map(game => toShelfItem(catalog, game))
    .sort(byBadge));

  // Interleave catalogs so one large catalog does not fill the whole shelf.
  const items: ShelfItem[] = [];
  for (let index = 0; items.length < limit && perCatalog.some(list => index < list.length); index++) {
    for (const list of perCatalog) if (index < list.length && items.length < limit) items.push(list[index]);
  }
  return items.sort(byBadge);
}

/** Every product currently in preorder, grouped by catalog in the catalog order. */
export function preorderGroups(catalogs: Partial<Record<ProductCatalogKey, BoardGame[]>>) {
  return (Object.keys(productCatalogs) as ProductCatalogKey[])
    .map(catalog => ({
      catalog,
      title: productCatalogs[catalog].title,
      items: (catalogs[catalog] ?? [])
        .filter(game => stockAvailability(game.availability, game.stock) === "preventa")
        .map(game => toShelfItem(catalog, game)),
    }))
    .filter(group => group.items.length > 0);
}

/** Products whose name or catalog matches every word of the query; sold-out items last. */
export function productSearchItems(catalogs: Partial<Record<ProductCatalogKey, BoardGame[]>>, words: string[]): ShelfItem[] {
  return (Object.keys(catalogs) as ProductCatalogKey[])
    .flatMap(catalog => (catalogs[catalog] ?? [])
      .filter(game => matchesQuery(`${game.name} ${productCatalogs[catalog].title}`, words))
      .map(game => toShelfItem(catalog, game)))
    .sort(byBadge);
}

export function singleShelfItem(card: PokemonSingle): ShelfItem {
  const availability = purchaseAvailability("disponible", card.stock, card.price_clp);
  return {
    id: `pokemon-single-${card.id}`,
    reference: { type: "pokemon-single", id: card.id },
    name: card.name,
    detail: [card.set_name, card.collector_number && `#${card.collector_number}`].filter(Boolean).join(" · "),
    variantDetail: [card.variant, cardLanguages[card.language], card.condition].filter(Boolean).join(" · "),
    price: card.price_clp && card.price_clp > 0 ? formatClp(card.price_clp) : null,
    image: card.image_url,
    href: `${pokemonSinglesPath}/${card.id}`,
    badge: badgeByAvailability[availability],
    recent: false,
    stock: card.stock,
    purchasable: availability === "disponible",
  };
}

export function singleShelfItems(cards: PokemonSingle[], limit = 12): ShelfItem[] {
  return cards.filter(card => card.image_url && card.stock > 0).slice(0, limit).map(singleShelfItem);
}

export interface CategoryTile {
  key: string;
  title: string;
  description: string;
  href: string;
  external?: boolean;
  image: string | null;
  count: number | null;
}

export function categoryTiles(catalogs: Partial<Record<ProductCatalogKey, ShowcaseProduct[]>>, singles: PokemonSingle[]): CategoryTile[] {
  const cover = (catalog: ProductCatalogKey) => catalogs[catalog]?.find(game => game.images.length)?.images[0] ?? null;
  const count = (catalog: ProductCatalogKey) => catalogs[catalog]?.length ?? null;
  return [
    { key: "juegos-de-mesa", title: "Juegos de mesa", description: "Para la familia, los amigos y las noches largas.", href: productCatalogs["juegos-de-mesa"].href, image: cover("juegos-de-mesa"), count: count("juegos-de-mesa") },
    { key: "magic", title: "Magic: The Gathering", description: "Sobres, cajas, mazos y preventas.", href: productCatalogs.magic.href, image: cover("magic"), count: count("magic") },
    { key: "pokemon", title: "Pokémon TCG", description: "Sobres, colecciones y productos sellados.", href: productCatalogs.pokemon.href, image: cover("pokemon"), count: count("pokemon") },
    { key: "singles-pokemon", title: "Singles Pokémon", description: "Esa carta que le falta a tu mazo.", href: pokemonSinglesPath, image: singles.find(card => card.image_url)?.image_url ?? null, count: null },
    { key: "singles-magic", title: "Singles Magic", description: "Nuestro inventario de cartas sueltas en Scry.", href: magicSinglesUrl, external: true, image: "/images/singles/force-of-negation.webp", count: null },
    { key: "accesorios", title: "Accesorios", description: "Fundas, carpetas, dados e imprimantes.", href: productCatalogs.accesorios.href, image: cover("accesorios") ?? cover("imprimantes"), count: null },
  ];
}
