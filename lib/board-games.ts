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

export interface BoardGame {
  id: string;
  name: string;
  players: string | null;
  duration: string | null;
  recommended_age: number | null;
  description: string;
  price_clp: number | null;
  availability: keyof typeof boardGameAvailabilityLabels;
  images: string[];
}

export interface BoardGameImage {
  image_url: string;
  image_key: string | null;
}

export interface AdminBoardGame extends Omit<BoardGame, "images"> {
  images: BoardGameImage[];
  version: string;
}

export const boardGameSortOptions = {
  name: "Nombre (A–Z)",
  "price-asc": "Precio de menor a mayor",
  "price-desc": "Precio de mayor a menor",
};

export type BoardGameSort = keyof typeof boardGameSortOptions;
const nameOrder = new Intl.Collator("es-CL", { sensitivity: "base", numeric: true });

function normalizeName(name: string) {
  return name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es-CL");
}

export function filterBoardGames(games: BoardGame[], { name, min, max, sort }: {
  name: string;
  min: number | null;
  max: number | null;
  sort: BoardGameSort;
}) {
  const query = normalizeName(name.trim());
  return games.filter(game => {
    if (query && !normalizeName(game.name).includes(query)) return false;
    if (min === null && max === null) return true;
    return game.price_clp !== null && (min === null || game.price_clp >= min) && (max === null || game.price_clp <= max);
  }).sort((a, b) => {
    const byName = nameOrder.compare(a.name, b.name);
    if (sort === "name" || a.price_clp === b.price_clp) return byName;
    if (a.price_clp === null) return 1;
    if (b.price_clp === null) return -1;
    return sort === "price-asc" ? a.price_clp - b.price_clp : b.price_clp - a.price_clp;
  });
}

export function boardGamePageNumbers(page: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  if (page <= 3) return [1, 2, 3, 4, null, total];
  if (page >= total - 2) return [1, null, total - 3, total - 2, total - 1, total];
  return [1, page === 4 ? 2 : null, page - 1, page, page + 1, page === total - 3 ? total - 1 : null, total];
}
