import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { catalogCacheTag, productCacheTag, publicCacheKey, publicCacheTags } from "@/lib/data/public-cache";
import { queryDatabase } from "@/lib/db/server";
import { recentBatch, RECENT_SINCE, catalogForProduct, toShelfItem, type ShowcaseProduct, type ShowcaseRow, type ShelfItem } from "@/lib/store-showcase";
import type { CardFilters } from "@/lib/pokemon-singles";
import { productCatalogs, type AdminBoardGame, type BoardGame, type BoardGameImage, type ProductCatalogKey } from "@/lib/board-games";
import { adminCatalogPageSize } from "@/lib/admin-catalog-filters";
import { adminDb } from "@/lib/db/admin";
import { publicDb } from "@/lib/db/public";

const columns = "id,name,players,duration,recommended_age,description,price_clp,stock,availability,image_url,image_key,gallery_images";

type BoardGameRow = Omit<BoardGame, "images"> & {
  image_url: string | null;
  image_key: string | null;
  gallery_images: BoardGameImage[];
};

function withImages({ image_url, image_key, gallery_images, ...game }: BoardGameRow) {
  const images = image_url ? [{ image_url, image_key }, ...gallery_images] : gallery_images;
  return { ...game, images };
}

function catalogProducts(db: typeof publicDb, catalog: ProductCatalogKey) {
  const { category, gameSystem } = productCatalogs[catalog];
  const products = db.from("pdh_products").eq("category", category);
  return gameSystem ? products.eq("game_system", gameSystem) : products;
}

export function adminCatalogProducts(catalog: ProductCatalogKey) {
  return catalogProducts(adminDb, catalog);
}

async function readRecentProductIds(): Promise<string[]> {
  const { rows } = await queryDatabase("public",
    "SELECT id, created_at FROM public.pdh_products WHERE status = 'published' AND created_at >= $1::timestamptz ORDER BY created_at DESC LIMIT 500",
    [RECENT_SINCE]);
  return [...recentBatch(rows.map(row => ({ id: String(row.id), created_at: new Date(row.created_at as string | Date).toISOString() })))];
}

const cachedRecent = unstable_cache(readRecentProductIds, publicCacheKey("recent-products"), { tags: [publicCacheTags.recentProducts], revalidate: 300 });

/** IDs of the latest published upload batch, shared across requests and catalogs. */
export const getRecentProductIds = cache(async (): Promise<Set<string>> => {
  try {
    return new Set(await cachedRecent());
  } catch {
    return new Set();
  }
});

const cachedCatalog = (catalog: ProductCatalogKey) => unstable_cache(async () => {
  const { category, gameSystem } = productCatalogs[catalog];
  const { rows } = await queryDatabase("public", `SELECT id, name, price_clp, stock, availability,
    COALESCE(NULLIF(image_url, ''), gallery_images->0->>'image_url') AS image_url
    FROM public.pdh_products WHERE status='published' AND category=$1
      AND ($2::text IS NULL OR game_system=$2) ORDER BY sort_order, name, id`, [category, gameSystem]);
  return rows.map(row => {
    const { image_url, ...game } = row as unknown as Omit<ShowcaseProduct, "images" | "recent"> & { image_url: string | null };
    return { ...game, images: image_url ? [image_url] : [] };
  });
}, publicCacheKey(`catalog-products-${catalog}`), { tags: [publicCacheTags.products, catalogCacheTag(catalog)], revalidate: 300 })();

export const getBoardGames = cache(async (catalog: ProductCatalogKey) => {
  try {
    const [games, recent] = await Promise.all([cachedCatalog(catalog), getRecentProductIds()]);
    return { games: games.map(game => ({ ...game, recent: recent.has(game.id) })), error: false };
  } catch {
    return { games: [], error: true };
  }
});

export async function getAdminBoardGames(catalog: ProductCatalogKey, query: string, requestedPage: number) {
  const { category, gameSystem } = productCatalogs[catalog];
  type Row = Pick<AdminBoardGame, "id" | "name" | "availability" | "stock" | "reserved_stock" | "published">;
  try {
    const { rows: [result] } = await queryDatabase("admin", `
      WITH matches AS (
        SELECT id, name, availability, stock, reserved_stock, status = 'published' AS published
        FROM public.pdh_products
        WHERE category = $1 AND ($2::text IS NULL OR game_system = $2)
          AND ($3::text = '' OR strpos(lower(name), lower($3::text)) > 0)
      ), totals AS (
        SELECT count(*)::int AS total FROM matches
      ), pages AS (
        SELECT total, LEAST($4::int, GREATEST(1, CEIL(total::numeric / $5::int)::int)) AS page FROM totals
      )
      SELECT total, page, ARRAY(SELECT to_jsonb(m) FROM matches m ORDER BY name, id
        LIMIT $5 OFFSET (pages.page - 1) * $5) AS games FROM pages
    `, [category, gameSystem, query, requestedPage, adminCatalogPageSize]);
    return { games: result.games as Row[], total: Number(result.total), page: Number(result.page), error: false };
  } catch {
    return { games: [] as Row[], total: 0, page: 1, error: true };
  }
}

export async function getAdminBoardGame(catalog: ProductCatalogKey, id: string) {
  const { data, error } = await adminCatalogProducts(catalog).select(`${columns},status,min_stock,quick_sale,reserved_stock,xmin`).eq("id", id).maybeSingle();
  if (!data) return { game: null, error: !!error };

  const { xmin, reserved_stock, status, min_stock, quick_sale, ...row } = data as unknown as BoardGameRow & Pick<AdminBoardGame, "min_stock" | "quick_sale"> & { xmin: string; reserved_stock: number; status: string };
  const game: AdminBoardGame = { ...withImages(row), published: status === "published", min_stock, quick_sale, reserved_stock, version: String(xmin) };
  return { game, error: false };
}

export type PublicProduct = BoardGame & { category: string; game_system: string | null };

export async function searchPublicProducts(words: string[], requestedPage: number, size: number, filters: Pick<CardFilters, "min" | "max" | "onlineOnly" | "sort">) {
  const sort = { name: "name ASC, id ASC", "price-asc": "price_clp ASC NULLS LAST, name ASC, id ASC", "price-desc": "price_clp DESC NULLS LAST, name ASC, id ASC" }[filters.sort];
  try {
    const recent = await getRecentProductIds();
    const { rows: [result] } = await queryDatabase("public", `WITH matches AS (
      SELECT id, name, category, game_system, price_clp, stock, availability,
        COALESCE(NULLIF(image_url, ''), gallery_images->0->>'image_url') AS image_url
      FROM public.pdh_products p WHERE status='published'
        AND (category IN ('board-game','accessory','printer-accessory') OR (category='tcg' AND game_system IN ('magic','pokemon')))
        AND (NOT $5::boolean OR (stock > 0 AND price_clp > 0 AND availability IN ('disponible','agotado')))
        AND ($6::int IS NULL OR price_clp >= $6) AND ($7::int IS NULL OR price_clp <= $7)
        AND NOT EXISTS (SELECT 1 FROM unnest($1::text[]) AS query(word)
          WHERE strpos(lower(regexp_replace(normalize(concat_ws(' ', p.name, CASE
            WHEN category='board-game' THEN 'Juegos de mesa' WHEN game_system='magic' THEN 'Magic: The Gathering'
            WHEN game_system='pokemon' THEN 'Pokémon' WHEN category='accessory' THEN 'Accesorios TCG'
            ELSE 'Accesorios de imprimantes' END), NFD), $2, '', 'g')), word)=0)
      ), pages AS (SELECT count(*)::int AS total, LEAST($4::bigint, GREATEST((count(*)-1)/$3::int+1,1))::int AS page FROM matches)
      SELECT total, page, ARRAY(SELECT to_jsonb(m) FROM matches m ORDER BY ${sort} LIMIT $3 OFFSET (pages.page-1)*$3) AS products FROM pages`,
      [words, "[\u0300-\u036f]", size, requestedPage, filters.onlineOnly, filters.min, filters.max]);
    const items = (result.products as ShowcaseRow[]).flatMap(row => {
      const catalog = catalogForProduct(row.category, row.game_system);
      return catalog ? [toShelfItem(catalog, { ...row, images: row.image_url ? [row.image_url] : [], recent: recent.has(row.id) })] : [];
    });
    return { items, total: Number(result.total), page: Number(result.page), error: false };
  } catch { return { items: [] as ShelfItem[], total: 0, page: 1, error: true }; }
}

/** Reuse the same narrow catalog snapshot; the shelf selects its ten cards. */
export async function getRelatedProducts(catalog: ProductCatalogKey, excludedId: string): Promise<ShowcaseProduct[]> {
  const { games } = await getBoardGames(catalog);
  return games.filter(game => game.id !== excludedId);
}

/** One published product for its public page; null when missing or unpublished. */
const cachedProduct = (id: string) => unstable_cache(async (): Promise<PublicProduct | null> => {
  const { data, error } = await publicDb.from("pdh_products").select(`${columns},category,game_system`)
    .eq("id", id).eq("status", "published").maybeSingle();
  if (error) throw new Error("No se pudo cargar el producto.");
  if (!data) return null;
  const { images, ...product } = withImages(data as unknown as BoardGameRow & { category: string; game_system: string | null });
  return { ...(product as Omit<PublicProduct, "images">), images: images.map(image => image.image_url) };
}, publicCacheKey(`product-${id}`), { tags: [publicCacheTags.products, productCacheTag(id)], revalidate: 300 })();

export async function getPublicProduct(id: string): Promise<PublicProduct | null> {
  const [product, recent] = await Promise.all([cachedProduct(id.toLowerCase()), getRecentProductIds()]);
  return product ? { ...product, recent: recent.has(product.id) } : null;
}
