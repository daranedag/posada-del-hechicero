"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { adminCatalogHref, adminCatalogPath, boardGameAvailabilityLabels, productCatalogKeys, productCatalogs, stockAvailability, type BoardGameImage, type ProductCatalogKey } from "@/lib/board-games";
import { adminCatalogProducts, getAdminBoardGame } from "@/lib/data/board-games";
import { adminDb } from "@/lib/db/admin";
import { catalogCacheTag, productCacheTag, publicCacheTags } from "@/lib/data/public-cache";
import { getImageKitAsset } from "@/lib/imagekit";
import { validateCatalogImport } from "@/lib/catalog-import";
import { availableFromPhysical } from "@/lib/inventory";
import { submitToIndexNow } from "@/lib/indexnow";
import { maxMinStock } from "@/lib/stock-view";
import { setProductCost } from "@/lib/data/product-costs";
import { maxCost } from "@/lib/margin";
import { productHref } from "@/lib/store-showcase";

const digits = z.string().trim().regex(/^\d+$/, "Ingresa un número entero.");
const catalogSchema = z.enum(productCatalogKeys);

function invalidatePublicProducts(catalogs: ProductCatalogKey[], ids: string[], changes: { recent: boolean; sitemap: boolean }) {
  // These tags expire every dependent public route (home, catalog, preorders,
  // details) without invalidating unrelated data read by those routes.
  for (const key of new Set(catalogs)) updateTag(catalogCacheTag(key));
  for (const id of ids) updateTag(productCacheTag(id));
  if (changes.recent) updateTag(publicCacheTags.recentProducts);
  if (changes.sitemap) updateTag(publicCacheTags.sitemapProducts);
}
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
  stock: z.union([z.literal("").transform(() => null), digits.transform(Number).pipe(z.number().int().min(0).max(2147483647))]),
  cost_clp: z.union([z.literal("").transform(() => null), digits.transform(Number).pipe(z.number().int().min(0).max(maxCost))]),
  min_stock: z.union([z.literal("").transform(() => null), digits.transform(Number).pipe(z.number().int().min(0).max(maxMinStock))]),
  availability: z.enum(Object.keys(boardGameAvailabilityLabels) as (keyof typeof boardGameAvailabilityLabels)[]),
  version: z.string().regex(/^\d{0,10}$/),
  images: z.array(z.string().regex(/^(existing:\d+|imagekit:[a-zA-Z0-9_-]{1,100})$/)).max(50),
});
const boardGameInputSchema = inputSchema.extend({
  players: z.string().trim().min(1, "Indica cuántas personas pueden jugar.").max(40),
  duration: z.string().trim().min(1, "Indica cuánto dura una partida.").max(40),
  recommended_age: digits.transform(Number).pipe(z.number().int().min(0).max(99)),
});

// Un producto oculto solo se usa en caja e inventario: basta con su nombre.
const optionalText = (max: number) => z.string().trim().max(max).transform(value => value || null);
const hiddenInputSchema = inputSchema.extend({ description: z.string().trim().max(600) });
const hiddenBoardGameInputSchema = hiddenInputSchema.extend({
  players: optionalText(40),
  duration: optionalText(40),
  recommended_age: z.union([z.literal("").transform(() => null), digits.transform(Number).pipe(z.number().int().min(0).max(99))]),
});

export interface BoardGameFormState {
  message: string;
  errors?: Record<string, string[] | undefined>;
}

export async function saveBoardGameAction(_previous: BoardGameFormState, form: FormData): Promise<BoardGameFormState> {
  await requireAdmin();
  const catalog = catalogSchema.safeParse(form.get("catalog"));
  const destination = catalogSchema.safeParse(form.get("destination_catalog"));
  if (!catalog.success || !destination.success) return { message: "Selecciona un catálogo válido." };
  const source = catalog.data;
  const key = destination.data;
  const { category, gameSystem, item } = productCatalogs[key];
  const published = form.get("published") === "on";
  const schema = category === "board-game"
    ? (published ? boardGameInputSchema : hiddenBoardGameInputSchema)
    : (published ? inputSchema : hiddenInputSchema);
  const result = schema.safeParse({ ...Object.fromEntries(form), images: form.getAll("images") });
  if (!result.success) return { message: "Revisa los campos indicados.", errors: result.error.flatten().fieldErrors };
  const { id, version, images, cost_clp, ...values } = result.data;
  let currentImages: BoardGameImage[] = [];
  let reserved = 0;
  let wasPublished = false;
  let originalName = "";
  const conflict = `El ${item} cambió mientras lo editabas. Vuelve a abrirlo desde el catálogo del panel e inténtalo nuevamente.`;
  if (id) {
    const { game, error } = await getAdminBoardGame(source, id);
    if (error) return { message: `No pudimos cargar el ${item} para guardar los cambios.` };
    if (!game || game.version !== version) return { message: conflict };
    currentImages = game.images;
    reserved = game.reserved_stock;
    wasPublished = game.published;
    originalName = game.name;
    if (reserved > 0 && (game.name !== values.name || source !== key)) return { message: "No puedes cambiar el nombre ni mover un producto con unidades reservadas. Resuelve sus pedidos primero." };
  }
  let available: number | null;
  try { available = availableFromPhysical(values.stock ?? (values.availability === "agotado" && reserved === 0 ? 0 : null), reserved); }
  catch (error) { return { message: "Revisa el stock físico.", errors: { stock: [error instanceof Error ? error.message : "Stock inválido."] } }; }
  // Imported products may be completed later. Preserve the previous photo
  // requirement for whatever becomes public and products that already have photos.
  if (published && !images.length && (!wasPublished || currentImages.length)) {
    return { message: "Revisa los campos indicados.", errors: { images: ["Agrega al menos una imagen."] } };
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
  const fields = { ...values, description: values.description || values.name, status: published ? "published" : "draft", quick_sale: form.get("quick_sale") === "on", stock: available, availability: stockAvailability(values.availability, available),
    ...(cover ?? { image_url: null, image_key: null }), gallery_images: JSON.stringify(gallery), category, game_system: gameSystem };
  const saved = await (id
    // xmin identifies the row version so another save cannot change the gallery while we verify images.
    ? adminCatalogProducts(source).update(fields).eq("id", id).eq("xmin", version)
    : adminDb.from("pdh_products").insert([{ ...fields, slug: `${item}-${randomUUID()}` }]))
    .select("id").maybeSingle();
  if (saved.error) return { message: saved.error.code === "55000" ? "El producto tiene reservas activas. Actualiza el inventario y revisa sus pedidos." : `No pudimos guardar el ${item}. Revisa los datos e inténtalo nuevamente.` };
  if (!saved.data) return { message: conflict };
  if (published || wasPublished) invalidatePublicProducts([...(wasPublished ? [source] : []), ...(published ? [key] : [])], [String(saved.data.id)], {
    recent: published !== wasPublished,
    sitemap: published !== wasPublished || source !== key || originalName !== values.name,
  });
  await setProductCost(String(saved.data.id), cost_clp);
  for (const path of [adminCatalogPath, "/admin/caja", "/caja", "/admin/stock"]) revalidatePath(path);
  const changed = [productHref({ id: String(saved.data.id), name: values.name }), productCatalogs[key].href, productCatalogs[source].href];
  if (published || wasPublished) after(() => submitToIndexNow(changed));
  const savedCatalog = `${adminCatalogHref(key)}&estado=${source !== key && id ? "trasladado" : published ? "guardado" : "oculto"}`;
  redirect(id ? savedCatalog : `${savedCatalog}&editar=${saved.data.id}`);
}

export async function deleteBoardGameAction(_previous: BoardGameFormState, form: FormData): Promise<BoardGameFormState> {
  await requireAdmin();
  const result = deleteSchema.safeParse(Object.fromEntries(form));
  if (!result.success) return { message: "Vuelve a abrir el producto desde el catálogo y confirma la eliminación." };

  const { catalog, id, version } = result.data;
  const { item } = productCatalogs[catalog];
  const { data, error } = await adminCatalogProducts(catalog).delete()
    .eq("id", id).eq("xmin", version).select("id,status").maybeSingle();
  if (error) return { message: error.code === "55000" ? "No puedes eliminar un producto con unidades reservadas. Resuelve sus pedidos primero." : `No pudimos eliminar el ${item}. Inténtalo nuevamente.` };
  if (!data) return { message: `El ${item} cambió o ya fue eliminado. Actualiza la página para ver el catálogo.` };

  if (data.status === "published") invalidatePublicProducts([catalog], [id], { recent: true, sitemap: true });
  revalidatePath(adminCatalogPath);
  after(() => submitToIndexNow([productCatalogs[catalog].href]));
  redirect(`${adminCatalogHref(catalog)}&estado=eliminado`);
}

export async function importCatalogAction(_previous: BoardGameFormState, form: FormData): Promise<BoardGameFormState> {
  await requireAdmin();
  const catalog = catalogSchema.safeParse(form.get("catalog"));
  const payload = form.get("rows");
  if (!catalog.success || typeof payload !== "string" || payload.length > 2 * 1024 * 1024 || form.get("confirmation") !== "import") {
    return { message: "Selecciona un archivo válido y confirma la importación." };
  }
  let rows: unknown;
  try { rows = JSON.parse(payload); }
  catch { return { message: "El archivo no es válido." }; }
  // Never trust client-side preview or field values. Validate the entire batch
  // again before inserting any products in a single atomic SQL statement.
  const preview = validateCatalogImport(rows, catalog.data);
  if (preview.errors.length) return { message: `No se importó ningún producto. ${preview.errors.slice(0, 5).join(" · ")}` };
  const entries = preview.products.map(({ catalog: key, row: _row, ...product }) => {
    void _row;
    const { category, gameSystem, item } = productCatalogs[key];
    return { ...product, category, game_system: gameSystem, slug: `${item}-${randomUUID()}`, status: "published" };
  });
  const { error } = await adminDb.from("pdh_products").insert(entries);
  if (error) return { message: "No se importó ningún producto. Revisa los datos e inténtalo de nuevo." };
  const importedCatalogs = [...new Set(preview.products.map(product => product.catalog))];
  invalidatePublicProducts(importedCatalogs, [], { recent: true, sitemap: true });
  revalidatePath(adminCatalogPath);
  after(() => submitToIndexNow(importedCatalogs.map(key => productCatalogs[key].href)));
  redirect(`${adminCatalogHref(catalog.data)}&estado=importado&cantidad=${entries.length}`);
}
