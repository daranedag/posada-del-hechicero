import "server-only";
import type { BoardGame } from "@/lib/board-games";
import { adminDb } from "@/lib/db/admin";
import { publicDb } from "@/lib/db/public";

const columns = "id,name,players,duration,recommended_age,description,price_clp,availability,image_url";

export async function getBoardGames() {
  const { data, error } = await publicDb.from("pdh_products").select(columns)
    .eq("category", "board-game").eq("status", "published")
    .order("sort_order").order("name").order("id");
  return { games: (data ?? []) as unknown as BoardGame[], error: !!error };
}

export async function getAdminBoardGames() {
  const { data, error } = await adminDb.from("pdh_products").select("id,name,availability")
    .eq("category", "board-game").order("name").order("id");
  return { games: (data ?? []) as Pick<BoardGame, "id" | "name" | "availability">[], error: !!error };
}

export async function getAdminBoardGame(id: string) {
  const { data, error } = await adminDb.from("pdh_products").select(columns)
    .eq("category", "board-game").eq("id", id).maybeSingle();
  return { game: data as BoardGame | null, error: !!error };
}
