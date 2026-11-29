"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { boardGameAvailability } from "@/lib/board-games";
import { adminDb } from "@/lib/db/admin";
import { getImageKitAsset } from "@/lib/imagekit";

const digits = z.string().trim().regex(/^\d+$/, "Ingresa un número entero.");
const inputSchema = z.object({
  id: z.union([z.literal(""), z.string().uuid()]),
  name: z.string().trim().min(1, "Ingresa el nombre del juego.").max(160),
  players: z.string().trim().min(1, "Indica cuántas personas pueden jugar.").max(40),
  duration: z.string().trim().min(1, "Indica cuánto dura una partida.").max(40),
  recommended_age: digits.transform(Number).pipe(z.number().int().min(0).max(99)),
  description: z.string().trim().min(1, "Escribe una descripción breve.").max(600),
  price_clp: z.union([z.literal("").transform(() => null), digits.transform(Number).pipe(z.number().int().min(0).max(2147483647))]),
  availability: z.enum(Object.keys(boardGameAvailability) as (keyof typeof boardGameAvailability)[]),
  imagekitFileId: z.string().trim().max(128),
});

export interface BoardGameFormState {
  message: string;
  errors?: Record<string, string[] | undefined>;
}

export async function saveBoardGameAction(_previous: BoardGameFormState, form: FormData): Promise<BoardGameFormState> {
  await requireAdmin();
  const result = inputSchema.safeParse(Object.fromEntries(form));
  if (!result.success) return { message: "Revisa los campos indicados.", errors: result.error.flatten().fieldErrors };
  const { id, imagekitFileId, ...values } = result.data;
  const products = adminDb.from("pdh_products");

  let image: { image_url: string; image_key: string } | undefined;
  if (imagekitFileId) {
    try {
      const asset = await getImageKitAsset(imagekitFileId);
      image = { image_url: asset.url, image_key: `imagekit:${asset.fileId}` };
    } catch (error) {
      return { message: error instanceof Error ? error.message : "No se pudo verificar la foto." };
    }
  } else if (!id) {
    return { message: "Agrega una foto antes de publicar el juego." };
  }

  const saved = await (id
    ? products.update({ ...values, ...image }).eq("id", id).eq("category", "board-game")
    : products.insert([{ ...values, ...image, category: "board-game", status: "published", slug: `juego-${randomUUID()}` }]))
    .select("id").maybeSingle();
  if (saved.error || !saved.data) return { message: "No pudimos guardar el juego. Revisa los datos e inténtalo nuevamente." };

  revalidatePath("/juegos-de-mesa");
  revalidatePath("/admin/juegos-de-mesa");
  redirect(id ? "/admin/juegos-de-mesa?estado=guardado" : `/admin/juegos-de-mesa?estado=guardado&editar=${saved.data.id}`);
}
