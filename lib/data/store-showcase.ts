import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { productCatalogs, type ProductCatalogKey } from "@/lib/board-games";
import { readRecentProductIds } from "@/lib/data/board-games";
import { readPublicPokemonSingles } from "@/lib/data/pokemon-singles";
import { publicCacheKey, publicCacheTags } from "@/lib/data/public-cache";
import { queryDatabase } from "@/lib/db/server";
import { parseCardFilters } from "@/lib/pokemon-singles";
import { chileDate, shiftMonth, type EventOccurrence } from "@/lib/events/calendar";
import { getCalendarMonth } from "@/lib/events/data";
import { categoryTiles, groupShowcaseProducts, productShelfItems, singleShelfItems, type ShowcaseProduct, type ShowcaseRow } from "@/lib/store-showcase";

const showcaseCatalogs = ["juegos-de-mesa", "magic", "pokemon", "accesorios", "imprimantes"] as const satisfies readonly ProductCatalogKey[];

async function readShowcaseProducts() {
  // One narrow read instead of loading five entire catalogs and their galleries/descriptions.
  const [{ rows }, recent] = await Promise.all([
    queryDatabase("public", `SELECT id, name, category, game_system, price_clp, stock, availability,
      COALESCE(image_url, gallery_images->0->>'image_url') AS image_url
      FROM public.pdh_products WHERE status = 'published' AND category = ANY($1::text[])
      ORDER BY sort_order, name, id`, [showcaseCatalogs.map(key => productCatalogs[key].category)]),
    readRecentProductIds(),
  ]);
  return groupShowcaseProducts(rows as unknown as ShowcaseRow[], new Set(recent));
}

const cachedProducts = unstable_cache(readShowcaseProducts, publicCacheKey("showcase-products"), { tags: [publicCacheTags.products], revalidate: 300 });
const cachedSingles = unstable_cache(async () => {
  const result = await readPublicPokemonSingles(parseCardFilters({ orden: "price-desc", stock: "1" }));
  if (result.error) throw new Error("Singles no disponibles.");
  return result.cards;
}, publicCacheKey("showcase-singles"), { tags: [publicCacheTags.singles], revalidate: 300 });

/** Public, read-only snapshot for the storefront blocks of the home page. */
export const getStoreShowcase = cache(async () => {
  const [catalogs, singles] = await Promise.all([
    cachedProducts().catch(() => ({} as Partial<Record<ProductCatalogKey, ShowcaseProduct[]>>)),
    cachedSingles().catch(() => []),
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
