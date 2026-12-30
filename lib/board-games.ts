export const productCatalogs = {
  "juegos-de-mesa": { title: "Juegos de mesa", href: "/juegos-de-mesa", category: "board-game", gameSystem: null, item: "juego", items: "juegos" },
  magic: { title: "Magic: The Gathering", href: "/magic", category: "tcg", gameSystem: "magic", item: "producto", items: "productos" },
  pokemon: { title: "Pokémon", href: "/pokemon", category: "tcg", gameSystem: "pokemon", item: "producto", items: "productos" },
  accesorios: { title: "Accesorios TCG", href: "/accesorios/tcg", category: "accessory", gameSystem: null, item: "accesorio", items: "accesorios" },
  imprimantes: { title: "Accesorios de imprimantes", href: "/accesorios/imprimantes", category: "printer-accessory", gameSystem: null, item: "accesorio", items: "accesorios" },
} as const;

export type ProductCatalogKey = keyof typeof productCatalogs;
export const productCatalogKeys = Object.keys(productCatalogs) as ProductCatalogKey[];
export const accessoryCatalogLinks = [
  { href: productCatalogs.imprimantes.href, label: "Imprimantes" },
  { href: productCatalogs.accesorios.href, label: "TCG" },
] as const;
export const adminCatalogPath = "/admin/juegos-de-mesa";
export const adminCatalogHref = (catalog: ProductCatalogKey) => `${adminCatalogPath}?catalogo=${catalog}`;

export const boardGameAvailability = {
  disponible: "Disponible",
  agotado: "Agotado",
  por_encargo: "Por encargo",
} as const;

export const boardGameAvailabilityLabels = {
  ...boardGameAvailability,
  preventa: "Preventa",
  consultar: "Consultar disponibilidad",
} as const;

export function stockAvailability(availability: keyof typeof boardGameAvailabilityLabels, stock: number | null) {
  // Preorders, special orders and consultation are distinct from on-hand stock.
  if (stock !== null && (availability === "disponible" || availability === "agotado")) {
    return stock === 0 ? "agotado" : "disponible";
  }
  return availability;
}

/** Customer-facing availability: a published item without confirmed stock or price requires consultation. */
export function purchaseAvailability(availability: keyof typeof boardGameAvailabilityLabels, stock: number | null, price: number | null) {
  const state = stockAvailability(availability, stock);
  return state === "disponible" && (!Number.isSafeInteger(stock) || stock! <= 0 || !Number.isSafeInteger(price) || price! <= 0) ? "consultar" : state;
}

export interface BoardGame {
  id: string;
  name: string;
  players: string | null;
  duration: string | null;
  recommended_age: number | null;
  description: string;
  price_clp: number | null;
  stock: number | null;
  availability: keyof typeof boardGameAvailabilityLabels;
  images: string[];
  /** Part of the latest upload batch («Recién agregado»). */
  recent?: boolean;
}

/** The public catalog cards and filters do not need descriptions or full galleries. */
export type CatalogProduct = Pick<BoardGame, "id" | "name" | "price_clp" | "stock" | "availability" | "images" | "recent">;

export interface BoardGameImage {
  image_url: string;
  image_key: string | null;
}

export interface AdminBoardGame extends Omit<BoardGame, "images"> {
  images: BoardGameImage[];
  /** Oculto = solo caja e inventario; la web lee únicamente lo publicado. */
  published: boolean;
  min_stock: number | null;
  quick_sale: boolean;
  reserved_stock: number;
  version: string;
}

export const boardGameSortOptions = {
  recent: "Recién agregados primero",
  name: "Nombre (A–Z)",
  "price-asc": "Precio de menor a mayor",
  "price-desc": "Precio de mayor a menor",
};

export type BoardGameSort = keyof typeof boardGameSortOptions;
const nameOrder = new Intl.Collator("es-CL", { sensitivity: "base", numeric: true });

function normalizeName(name: string) {
  return name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es-CL");
}

const isSoldOut = (game: CatalogProduct) => purchaseAvailability(game.availability, game.stock, game.price_clp) === "agotado";

export function filterBoardGames<T extends CatalogProduct>(games: T[], { name, min, max, sort, availability, recentOnly }: {
  name: string;
  min: number | null;
  max: number | null;
  sort: BoardGameSort;
  availability?: string;
  recentOnly?: boolean;
}) {
  const query = normalizeName(name.trim());
  return games.filter(game => {
    if (query && !normalizeName(game.name).includes(query)) return false;
    if (recentOnly && !game.recent) return false;
    if (availability && purchaseAvailability(game.availability, game.stock, game.price_clp) !== availability) return false;
    if (min === null && max === null) return true;
    return game.price_clp !== null && (min === null || game.price_clp >= min) && (max === null || game.price_clp <= max);
  }).sort((a, b) => {
    // Sold-out items always close the listing, whatever the chosen order.
    const bySoldOut = Number(isSoldOut(a)) - Number(isSoldOut(b));
    if (bySoldOut) return bySoldOut;
    const byName = nameOrder.compare(a.name, b.name);
    // The latest upload leads the default listing.
    if (sort === "recent") return Number(!!b.recent) - Number(!!a.recent) || byName;
    if (sort === "name") return byName;
    if (a.price_clp === b.price_clp) return byName;
    if (a.price_clp === null) return 1;
    if (b.price_clp === null) return -1;
    return sort === "price-asc" ? a.price_clp - b.price_clp : b.price_clp - a.price_clp;
  });
}
