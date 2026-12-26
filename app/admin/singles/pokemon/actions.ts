"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { getAdminPokemonSingle } from "@/lib/data/pokemon-singles";
import { publicCacheTags } from "@/lib/data/public-cache";
import { adminDb } from "@/lib/db/admin";
import { getImageKitAsset } from "@/lib/imagekit";
import { adminPokemonSinglesPath, pokemonCardDeleteSchema, pokemonCardSchema, pokemonSinglesPath } from "@/lib/pokemon-singles";
import { availableFromPhysical } from "@/lib/inventory";

export interface PokemonCardFormState { message: string; errors?: Record<string, string[] | undefined> }

const conflict = "La carta cambió mientras la editabas. Vuelve a abrirla desde el catálogo e inténtalo nuevamente.";

export async function savePokemonCardAction(_previous: PokemonCardFormState, form: FormData): Promise<PokemonCardFormState> {
  await requireAdmin();
  const result = pokemonCardSchema.safeParse(Object.fromEntries(form));
  if (!result.success) return { message: "Revisa los campos indicados.", errors: result.error.flatten().fieldErrors };
  const { id, version, image, ...fields } = result.data;
  let reserved = 0;
  let imageFields: { image_url: string | null; image_key: string | null } = { image_url: null, image_key: null };
  if (id) {
    const { card, error } = await getAdminPokemonSingle(id);
    if (error) return { message: "No pudimos cargar la carta para guardar los cambios." };
    if (!card || card.version !== version) return { message: conflict };
    reserved = card.reserved_stock;
    if (reserved > 0 && (card.name !== fields.name || card.set_name !== fields.set_name || card.collector_number !== fields.collector_number || card.condition !== fields.condition || card.language !== fields.language || card.variant !== fields.variant))
      return { message: "No puedes cambiar la identidad de una carta con unidades reservadas. Resuelve sus pedidos primero." };
    if (image === "existing") {
      if (!card.image_url || !card.image_key) return { message: "La imagen guardada ya no está disponible." };
      imageFields = { image_url: card.image_url, image_key: card.image_key };
    }
  } else if (image === "existing" || version) return { message: "Abre una carta válida desde el panel." };
  let available: number;
  try { available = availableFromPhysical(fields.stock, reserved)!; }
  catch (error) { return { message: "Revisa el stock físico.", errors: { stock: [error instanceof Error ? error.message : "Stock inválido."] } }; }
  if (image.startsWith("imagekit:")) {
    try {
      const asset = await getImageKitAsset(image.slice("imagekit:".length));
      imageFields = { image_url: asset.url, image_key: `imagekit:${asset.fileId}` };
    } catch {
      return { message: "No pudimos verificar la imagen de ImageKit. Selecciónala nuevamente." };
    }
  }
  const table = adminDb.from("pdh_pokemon_singles");
  const values = { ...fields, stock: available, ...imageFields };
  const { data, error } = await (id ? table.update(values).eq("id", id).eq("xmin", version) : table.insert([values])).select("id").maybeSingle();
  if (error) return { message: error.code === "55000" ? "La carta tiene reservas activas. Actualiza el inventario y revisa sus pedidos." : "No pudimos guardar la carta. Inténtalo nuevamente." };
  if (!data) return { message: conflict };
  updateTag(publicCacheTags.singles);
  revalidatePath("/");
  revalidatePath(pokemonSinglesPath);
  revalidatePath(adminPokemonSinglesPath);
  redirect(`${adminPokemonSinglesPath}?resultado=guardado&editar=${data.id}`);
}

export async function deletePokemonCardAction(_previous: PokemonCardFormState, form: FormData): Promise<PokemonCardFormState> {
  await requireAdmin();
  const result = pokemonCardDeleteSchema.safeParse(Object.fromEntries(form));
  if (!result.success) return { message: "Vuelve a abrir la carta y confirma la eliminación." };
  const { id, version } = result.data;
  const { data, error } = await adminDb.from("pdh_pokemon_singles").delete().eq("id", id).eq("xmin", version).select("id").maybeSingle();
  if (error) return { message: error.code === "55000" ? "No puedes eliminar una carta con unidades reservadas. Resuelve sus pedidos primero." : "No pudimos eliminar la carta. Inténtalo nuevamente." };
  if (!data) return { message: conflict };
  updateTag(publicCacheTags.singles);
  revalidatePath("/");
  revalidatePath(pokemonSinglesPath);
  revalidatePath(adminPokemonSinglesPath);
  redirect(`${adminPokemonSinglesPath}?resultado=eliminado`);
}
