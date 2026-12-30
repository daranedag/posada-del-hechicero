import "server-only";
import { unstable_cache } from "next/cache";
import { queryDatabase } from "@/lib/db/server";
import { productCatalogKeys, productCatalogs } from "@/lib/board-games";
import { publicCacheKey, publicCacheTags, publicContentTtl } from "@/lib/data/public-cache";

export const getSitemapProducts = unstable_cache(async () => {
  const catalogs = productCatalogKeys.map(key => productCatalogs[key]);
  const categories = catalogs.filter(catalog => !catalog.gameSystem).map(catalog => catalog.category);
  const systems = catalogs.flatMap(catalog => catalog.gameSystem ? [catalog.gameSystem] : []);
  const { rows } = await queryDatabase("public", `SELECT id, name FROM public.pdh_products
    WHERE status = 'published' AND (category = ANY($1::text[]) OR (category = 'tcg' AND game_system = ANY($2::text[])))
    ORDER BY category, game_system, sort_order, name, id`, [categories, systems]);
  return rows.map(row => ({ id: String(row.id), name: String(row.name) }));
}, publicCacheKey("sitemap-products-v2"), { tags: [publicCacheTags.sitemapProducts], revalidate: publicContentTtl.sitemap });
