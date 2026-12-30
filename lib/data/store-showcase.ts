import "server-only";
import { cache } from "react";
import { type ProductCatalogKey } from "@/lib/board-games";
import { getBoardGames } from "@/lib/data/board-games";
import { getPokemonSingles } from "@/lib/data/pokemon-singles";
import { parseCardFilters } from "@/lib/pokemon-singles";
import { chileDate, shiftMonth, type EventOccurrence } from "@/lib/events/calendar";
import { getCalendarMonth } from "@/lib/events/data";
import { categoryTiles, productShelfItems, singleShelfItems, type ShowcaseProduct } from "@/lib/store-showcase";

const showcaseCatalogs = ["juegos-de-mesa", "magic", "pokemon", "accesorios", "imprimantes"] as const satisfies readonly ProductCatalogKey[];

/** Public, read-only snapshot for the storefront blocks of the home page. */
export const getStoreShowcase = cache(async () => {
  const [catalogs, singles] = await Promise.all([
    Promise.all(showcaseCatalogs.map(async catalog => [catalog, (await getBoardGames(catalog)).games] as const))
      .then(entries => Object.fromEntries(entries) as Partial<Record<ProductCatalogKey, ShowcaseProduct[]>>),
    getPokemonSingles(parseCardFilters({ orden: "price-desc", stock: "1" })).then(result => result.cards),
  ]);
  return {
    categories: categoryTiles(catalogs, singles),
    products: productShelfItems({ magic: catalogs.magic, pokemon: catalogs.pokemon, "juegos-de-mesa": catalogs["juegos-de-mesa"] }),
    singles: singleShelfItems(singles),
  };
});

/** Next published, non-cancelled occurrences from this month and the next one. */
export async function getUpcomingEvents(limit = 4): Promise<EventOccurrence[]> {
  const now = Date.now();
  const month = chileDate(now).slice(0, 7);
  const months = await Promise.all([month, shiftMonth(month, 1)].map(value => getCalendarMonth(value)));
  const seen = new Set<string>();
  return months.flat()
    .filter(event => !event.cancelled && event.status === "published" && Date.parse(event.ends_at ?? event.starts_at) > now)
    .filter(event => !seen.has(event.occurrence_id) && seen.add(event.occurrence_id))
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
    .slice(0, limit);
}
