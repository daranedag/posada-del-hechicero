import "server-only";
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

export async function getBoardGames(catalog: ProductCatalogKey) {
  const { data, error } = await catalogProducts(publicDb, catalog).select(columns)
    .eq("status", "published")
    .order("sort_order").order("name").order("id");
  const games = ((data ?? []) as unknown as BoardGameRow[]).map(row => {
    const { images, ...game } = withImages(row);
    return { ...game, images: images.map(image => image.image_url) };
  });
  return { games, error: !!error };
}

export async function getAdminBoardGames(catalog: ProductCatalogKey) {
  const { data, error } = await adminCatalogProducts(catalog).select("id,name,availability,stock").order("name").order("id");
  return { games: (data ?? []) as Pick<BoardGame, "id" | "name" | "availability" | "stock">[], error: !!error };
}

export async function getAdminBoardGame(catalog: ProductCatalogKey, id: string) {
  const { data, error } = await adminCatalogProducts(catalog).select(`${columns},xmin`).eq("id", id).maybeSingle();
  if (!data) return { game: null, error: !!error };

  const { xmin, ...row } = data as unknown as BoardGameRow & { xmin: string };
  const game: AdminBoardGame = { ...withImages(row), version: String(xmin) };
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
  return { ...(product as Omit<PublicProduct, "images">), images: images.map(image => image.image_url) };
}
