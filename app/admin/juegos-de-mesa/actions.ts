"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { boardGameAvailability, type BoardGameImage } from "@/lib/board-games";
import { getAdminBoardGame } from "@/lib/data/board-games";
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
  version: z.string().regex(/^\d{0,10}$/),
  images: z.array(z.string().regex(/^(existing:\d+|imagekit:[a-zA-Z0-9_-]{1,100})$/))
    .min(1, "Agrega al menos una imagen para el juego."),
});

export interface BoardGameFormState {
  message: string;
  errors?: Record<string, string[] | undefined>;
}

export async function saveBoardGameAction(_previous: BoardGameFormState, form: FormData): Promise<BoardGameFormState> {
  await requireAdmin();
  const result = inputSchema.safeParse({ ...Object.fromEntries(form), images: form.getAll("images") });
  if (!result.success) return { message: "Revisa los campos indicados.", errors: result.error.flatten().fieldErrors };
  const { id, version, images, ...values } = result.data;
  const products = adminDb.from("pdh_products");

  let currentImages: BoardGameImage[] = [];
  const conflict = "El juego cambió mientras lo editabas. Vuelve a abrirlo desde el catálogo del panel e inténtalo nuevamente.";
  if (id) {
    const { game, error } = await getAdminBoardGame(id);
    if (error) return { message: "No pudimos cargar el juego para guardar los cambios." };
    if (!game || game.version !== version) return { message: conflict };
    currentImages = game.images;
  }

  let verifiedImages: BoardGameImage[];
  try {
    verifiedImages = await Promise.all(images.map(async reference => {
      const [source, value] = reference.split(":");
      if (source === "existing") {
        const image = currentImages[Number(value)];
        if (!image) throw new Error("Una de las imágenes guardadas ya no está disponible. Vuelve a abrir el juego.");
        return image;
      }
      const asset = await getImageKitAsset(value);
      return { image_url: asset.url, image_key: `imagekit:${asset.fileId}` };
    }));
    const urls = new Set(verifiedImages.map(({ image_url }) => image_url));
    const keys = verifiedImages.flatMap(({ image_key }) => image_key ? [image_key] : []);
    if (urls.size !== verifiedImages.length || new Set(keys).size !== keys.length) {
      return { message: "Cada imagen debe aparecer una sola vez en la galería." };
    }
  } catch (error) {
    return { message: error instanceof Error ? error.message : "No se pudo verificar una de las imágenes." };
  }

  const [cover, ...gallery] = verifiedImages;
  const fields = { ...values, ...cover, gallery_images: JSON.stringify(gallery) };
  const saved = await (id
    // xmin identifies the row version so another save cannot change the gallery while we verify images.
    ? products.update(fields).eq("id", id).eq("category", "board-game").eq("xmin", version)
    : products.insert([{ ...fields, category: "board-game", status: "published", slug: `juego-${randomUUID()}` }]))
    .select("id").maybeSingle();
  if (saved.error) return { message: "No pudimos guardar el juego. Revisa los datos e inténtalo nuevamente." };
  if (!saved.data) return { message: conflict };

  revalidatePath("/juegos-de-mesa");
  revalidatePath("/admin/juegos-de-mesa");
  redirect(id ? "/admin/juegos-de-mesa?estado=guardado" : `/admin/juegos-de-mesa?estado=guardado&editar=${saved.data.id}`);
}
