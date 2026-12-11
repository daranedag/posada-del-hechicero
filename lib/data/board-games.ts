import "server-only";
import { cache } from "react";
import { queryDatabase } from "@/lib/db/server";
import { recentBatch, RECENT_SINCE } from "@/lib/store-showcase";
import { productCatalogs, type AdminBoardGame, type BoardGame, type BoardGameImage, type ProductCatalogKey } from "@/lib/board-games";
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

/** IDs of the latest published upload batch, shared by every catalog in one request. */
export const getRecentProductIds = cache(async (): Promise<Set<string>> => {
  try {
    const { rows } = await queryDatabase("public",
      "SELECT id, created_at FROM public.pdh_products WHERE status = 'published' AND created_at >= $1::timestamptz ORDER BY created_at DESC LIMIT 500",
      [RECENT_SINCE]);
    return recentBatch(rows.map(row => ({ id: String(row.id), created_at: new Date(row.created_at as string | Date).toISOString() })));
  } catch {
    return new Set();
  }
});

export async function getBoardGames(catalog: ProductCatalogKey) {
  const { data, error } = await catalogProducts(publicDb, catalog).select(columns)
    .eq("status", "published")
    .order("sort_order").order("name").order("id");
  const recent = await getRecentProductIds();
  const games = ((data ?? []) as unknown as BoardGameRow[]).map(row => {
    const { images, ...game } = withImages(row);
    return { ...game, images: images.map(image => image.image_url), recent: recent.has(game.id) };
  });
  return { games, error: !!error };
}

export async function getAdminBoardGames(catalog: ProductCatalogKey) {
  const { data, error } = await adminCatalogProducts(catalog).select("id,name,availability,stock,reserved_stock").order("name").order("id");
  return { games: (data ?? []) as Pick<AdminBoardGame, "id" | "name" | "availability" | "stock" | "reserved_stock">[], error: !!error };
}

export async function getAdminBoardGame(catalog: ProductCatalogKey, id: string) {
  const { data, error } = await adminCatalogProducts(catalog).select(`${columns},reserved_stock,xmin`).eq("id", id).maybeSingle();
  if (!data) return { game: null, error: !!error };

  const { xmin, reserved_stock, ...row } = data as unknown as BoardGameRow & { xmin: string; reserved_stock: number };
  const game: AdminBoardGame = { ...withImages(row), reserved_stock, version: String(xmin) };
  return { game, error: false };
}

export type PublicProduct = BoardGame & { category: string; game_system: string | null };

/** One published product for its public page; null when missing or unpublished. */
export async function getPublicProduct(id: string): Promise<PublicProduct | null> {
  const { data, error } = await publicDb.from("pdh_products").select(`${columns},category,game_system`)
    .eq("id", id).eq("status", "published").maybeSingle();
  if (error) throw new Error("No se pudo cargar el producto.");
  if (!data) return null;
  const { images, ...product } = withImages(data as unknown as BoardGameRow & { category: string; game_system: string | null });
  const recent = await getRecentProductIds();
  return { ...(product as Omit<PublicProduct, "images">), images: images.map(image => image.image_url), recent: recent.has(product.id) };
}
