"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { adminCatalogHref, adminCatalogPath, boardGameAvailabilityLabels, productCatalogKeys, productCatalogs, type BoardGameImage } from "@/lib/board-games";
import { adminCatalogProducts, getAdminBoardGame } from "@/lib/data/board-games";
import { adminDb } from "@/lib/db/admin";
import { getImageKitAsset } from "@/lib/imagekit";

const digits = z.string().trim().regex(/^\d+$/, "Ingresa un número entero.");
const catalogSchema = z.enum(productCatalogKeys);
const deleteSchema = z.object({
  catalog: catalogSchema,
  id: z.string().uuid(),
  version: z.string().regex(/^\d{1,10}$/),
  confirmation: z.literal("delete"),
});
const inputSchema = z.object({
  id: z.union([z.literal(""), z.string().uuid()]),
  name: z.string().trim().min(1, "Ingresa el nombre.").max(160),
  description: z.string().trim().min(1, "Escribe una descripción breve.").max(600),
  price_clp: z.union([z.literal("").transform(() => null), digits.transform(Number).pipe(z.number().int().min(0).max(2147483647))]),
  availability: z.enum(Object.keys(boardGameAvailabilityLabels) as (keyof typeof boardGameAvailabilityLabels)[]),
  version: z.string().regex(/^\d{0,10}$/),
  images: z.array(z.string().regex(/^(existing:\d+|imagekit:[a-zA-Z0-9_-]{1,100})$/))
    .min(1, "Agrega al menos una imagen."),
});
const boardGameInputSchema = inputSchema.extend({
  players: z.string().trim().min(1, "Indica cuántas personas pueden jugar.").max(40),
  duration: z.string().trim().min(1, "Indica cuánto dura una partida.").max(40),
  recommended_age: digits.transform(Number).pipe(z.number().int().min(0).max(99)),
});

export interface BoardGameFormState {
  message: string;
  errors?: Record<string, string[] | undefined>;
}

export async function saveBoardGameAction(_previous: BoardGameFormState, form: FormData): Promise<BoardGameFormState> {
  await requireAdmin();
  const catalog = catalogSchema.safeParse(form.get("catalog"));
  if (!catalog.success) return { message: "Abre un catálogo válido desde el panel e inténtalo nuevamente." };
  const key = catalog.data;
  const { category, gameSystem, item } = productCatalogs[key];
  const schema = category === "board-game" ? boardGameInputSchema : inputSchema;
  const result = schema.safeParse({ ...Object.fromEntries(form), images: form.getAll("images") });
  if (!result.success) return { message: "Revisa los campos indicados.", errors: result.error.flatten().fieldErrors };
  const { id, version, images, ...values } = result.data;
  let currentImages: BoardGameImage[] = [];
  const conflict = `El ${item} cambió mientras lo editabas. Vuelve a abrirlo desde el catálogo del panel e inténtalo nuevamente.`;
  if (id) {
    const { game, error } = await getAdminBoardGame(key, id);
    if (error) return { message: `No pudimos cargar el ${item} para guardar los cambios.` };
    if (!game || game.version !== version) return { message: conflict };
    currentImages = game.images;
  }

  let verifiedImages: BoardGameImage[];
  try {
    verifiedImages = await Promise.all(images.map(async reference => {
      const [source, value] = reference.split(":");
      if (source === "existing") {
        const image = currentImages[Number(value)];
        if (!image) throw new Error(`Una de las imágenes guardadas ya no está disponible. Vuelve a abrir el ${item}.`);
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
    ? adminCatalogProducts(key).update(fields).eq("id", id).eq("xmin", version)
    : adminDb.from("pdh_products").insert([{
      ...fields, category, game_system: gameSystem, status: "published", slug: `${item}-${randomUUID()}`,
    }]))
    .select("id").maybeSingle();
  if (saved.error) return { message: `No pudimos guardar el ${item}. Revisa los datos e inténtalo nuevamente.` };
  if (!saved.data) return { message: conflict };

  revalidatePath(productCatalogs[key].href);
  revalidatePath(adminCatalogPath);
  const savedCatalog = `${adminCatalogHref(key)}&estado=guardado`;
  redirect(id ? savedCatalog : `${savedCatalog}&editar=${saved.data.id}`);
}

export async function deleteBoardGameAction(_previous: BoardGameFormState, form: FormData): Promise<BoardGameFormState> {
  await requireAdmin();
  const result = deleteSchema.safeParse(Object.fromEntries(form));
  if (!result.success) return { message: "Vuelve a abrir el producto desde el catálogo y confirma la eliminación." };

  const { catalog, id, version } = result.data;
  const { item } = productCatalogs[catalog];
  const { data, error } = await adminCatalogProducts(catalog).delete()
    .eq("id", id).eq("xmin", version).select("id").maybeSingle();
  if (error) return { message: `No pudimos eliminar el ${item}. Inténtalo nuevamente.` };
  if (!data) return { message: `El ${item} cambió o ya fue eliminado. Actualiza la página para ver el catálogo.` };

  revalidatePath(productCatalogs[catalog].href);
  revalidatePath(adminCatalogPath);
  redirect(`${adminCatalogHref(catalog)}&estado=eliminado`);
}
