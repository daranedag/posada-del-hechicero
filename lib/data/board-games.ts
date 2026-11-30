import "server-only";
import type { AdminBoardGame, BoardGame, BoardGameImage } from "@/lib/board-games";
import { adminDb } from "@/lib/db/admin";
import { publicDb } from "@/lib/db/public";

const columns = "id,name,players,duration,recommended_age,description,price_clp,availability,image_url,image_key,gallery_images";

type BoardGameRow = Omit<BoardGame, "images"> & {
  image_url: string | null;
  image_key: string | null;
  gallery_images: BoardGameImage[];
};

function withImages({ image_url, image_key, gallery_images, ...game }: BoardGameRow) {
  const images = image_url ? [{ image_url, image_key }, ...gallery_images] : gallery_images;
  return { ...game, images };
}

export async function getBoardGames() {
  const { data, error } = await publicDb.from("pdh_products").select(columns)
    .eq("category", "board-game").eq("status", "published")
    .order("sort_order").order("name").order("id");
  const games = ((data ?? []) as unknown as BoardGameRow[]).map(row => {
    const { images, ...game } = withImages(row);
    return { ...game, images: images.map(image => image.image_url) };
  });
  return { games, error: !!error };
}

export async function getAdminBoardGames() {
  const { data, error } = await adminDb.from("pdh_products").select("id,name,availability")
    .eq("category", "board-game").order("name").order("id");
  return { games: (data ?? []) as Pick<BoardGame, "id" | "name" | "availability">[], error: !!error };
}

export async function getAdminBoardGame(id: string) {
  const { data, error } = await adminDb.from("pdh_products").select(`${columns},xmin`)
    .eq("category", "board-game").eq("id", id).maybeSingle();
  if (!data) return { game: null, error: !!error };

  const { xmin, ...row } = data as unknown as BoardGameRow & { xmin: string };
  const game: AdminBoardGame = { ...withImages(row), version: String(xmin) };
  return { game, error: false };
}
