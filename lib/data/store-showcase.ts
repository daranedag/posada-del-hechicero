import "server-only";
import type { BoardGame, ProductCatalogKey } from "@/lib/board-games";
import { getBoardGames } from "@/lib/data/board-games";
import { getPokemonSingles } from "@/lib/data/pokemon-singles";
import { parseCardFilters } from "@/lib/pokemon-singles";
import { categoryTiles, productShelfItems, singleShelfItems } from "@/lib/store-showcase";

const showcaseCatalogs = ["juegos-de-mesa", "magic", "pokemon", "accesorios", "imprimantes"] as const satisfies readonly ProductCatalogKey[];

/** Public, read-only snapshot for the storefront blocks of the home page. */
export async function getStoreShowcase() {
  const [catalogResults, singlesResult] = await Promise.all([
    Promise.all(showcaseCatalogs.map(async catalog => [catalog, (await getBoardGames(catalog)).games] as const)),
    getPokemonSingles(parseCardFilters({ orden: "price-desc", stock: "1" })),
  ]);
  const catalogs: Partial<Record<ProductCatalogKey, BoardGame[]>> = Object.fromEntries(catalogResults);
  const singles = singlesResult.cards;
  return {
    categories: categoryTiles(catalogs, singles),
    products: productShelfItems({ magic: catalogs.magic, pokemon: catalogs.pokemon, "juegos-de-mesa": catalogs["juegos-de-mesa"] }),
    singles: singleShelfItems(singles),
  };
}
