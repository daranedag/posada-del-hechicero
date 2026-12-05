import { productCatalogs, stockAvailability, type BoardGame, type ProductCatalogKey } from "./board-games";
import { magicSinglesUrl, pokemonSinglesPath, type PokemonSingle } from "./pokemon-singles";

/** Pesos chilenos con punto de miles y sin decimales (manual de marca, p. 5). */
export function formatClp(value: number | null) {
  if (value === null || !Number.isFinite(value)) return null;
  return `$${Math.round(value).toLocaleString("es-CL", { maximumFractionDigits: 0 }).replace(/,/g, ".")}`;
}

export type ShelfBadge = "Preventa" | "Disponible" | "Por encargo" | "Agotado" | "Consultar";

export interface ShelfItem {
  id: string;
  name: string;
  detail: string;
  price: string | null;
  image: string | null;
  href: string;
  badge: ShelfBadge;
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

export function productShelfItems(catalogs: Partial<Record<ProductCatalogKey, BoardGame[]>>, limit = 12): ShelfItem[] {
  const perCatalog = (Object.keys(catalogs) as ProductCatalogKey[]).map(catalog => (catalogs[catalog] ?? [])
    .filter(game => game.images.length > 0)
    .map(game => {
      const badge = badgeByAvailability[stockAvailability(game.availability, game.stock)];
      return {
        id: `${catalog}-${game.id}`,
        name: game.name,
        detail: productCatalogs[catalog].title,
        price: formatClp(game.price_clp),
        image: game.images[0],
        href: productCatalogs[catalog].href,
        badge,
      } satisfies ShelfItem;
    })
    .sort((a, b) => badgeRank[a.badge] - badgeRank[b.badge]));

  // Interleave catalogs so one large catalog does not fill the whole shelf.
  const items: ShelfItem[] = [];
  for (let index = 0; items.length < limit && perCatalog.some(list => index < list.length); index++) {
    for (const list of perCatalog) if (index < list.length && items.length < limit) items.push(list[index]);
  }
  return items.sort((a, b) => badgeRank[a.badge] - badgeRank[b.badge]);
}

export function singleShelfItems(cards: PokemonSingle[], limit = 12): ShelfItem[] {
  return cards.filter(card => card.image_url && card.stock > 0).slice(0, limit).map(card => ({
    id: `pokemon-single-${card.id}`,
    name: card.name,
    detail: [card.set_name, card.collector_number && `#${card.collector_number}`].filter(Boolean).join(" · "),
    price: formatClp(card.price_clp),
    image: card.image_url,
    href: `${pokemonSinglesPath}?q=${encodeURIComponent(card.name)}`,
    badge: "Disponible",
  }));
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

export function categoryTiles(catalogs: Partial<Record<ProductCatalogKey, BoardGame[]>>, singles: PokemonSingle[]): CategoryTile[] {
  const cover = (catalog: ProductCatalogKey) => catalogs[catalog]?.find(game => game.images.length)?.images[0] ?? null;
  const count = (catalog: ProductCatalogKey) => catalogs[catalog]?.length ?? null;
  return [
    { key: "juegos-de-mesa", title: "Juegos de mesa", description: "Para la familia, los amigos y las noches largas.", href: productCatalogs["juegos-de-mesa"].href, image: cover("juegos-de-mesa"), count: count("juegos-de-mesa") },
    { key: "magic", title: "Magic: The Gathering", description: "Sobres, cajas, mazos y preventas.", href: productCatalogs.magic.href, image: cover("magic"), count: count("magic") },
    { key: "pokemon", title: "Pokémon TCG", description: "Sobres, colecciones y productos sellados.", href: productCatalogs.pokemon.href, image: cover("pokemon"), count: count("pokemon") },
    { key: "singles-pokemon", title: "Singles Pokémon", description: "Esa carta que le falta a tu mazo.", href: pokemonSinglesPath, image: singles.find(card => card.image_url)?.image_url ?? null, count: null },
    { key: "singles-magic", title: "Singles Magic", description: "Nuestro inventario de cartas sueltas en Scry.", href: magicSinglesUrl, external: true, image: null, count: null },
    { key: "accesorios", title: "Accesorios", description: "Fundas, carpetas, dados e imprimantes.", href: productCatalogs.accesorios.href, image: cover("accesorios") ?? cover("imprimantes"), count: null },
  ];
}
