import "server-only";
import type { PoolClient } from "pg";
import { withDatabaseTransaction } from "@/lib/db/server";
import type { CustomerIdentity } from "@/lib/auth/customer";
import {
  consultLimit, favoriteLimit, profileSchema, uniqueReferences,
  type CustomerAccount, type ItemReference, type SavedItem, type CustomerMutation,
} from "@/lib/mi-posada";
import { boardGameAvailabilityLabels, productCatalogs, purchaseAvailability, type BoardGame } from "@/lib/board-games";
import { cardLanguages, pokemonSinglesPath, type PokemonSingle } from "@/lib/pokemon-singles";
import { catalogForProduct, formatClp, productHref } from "@/lib/store-showcase";
import { readEventChoices, setEventIntent } from "@/lib/data/portal-events";

type Mutation = Exclude<CustomerMutation, { action: "logout" }>;
export class CustomerListError extends Error {}

const itemsQuery = `
  SELECT i.list_kind, i.product_id, i.pokemon_single_id,
    p.name AS product_name, p.category, p.game_system, p.price_clp AS product_price,
    p.image_url AS product_image, p.availability, p.stock AS product_stock,
    s.name AS single_name, s.set_name, s.collector_number, s.variant, s.language,
    s.condition, s.price_clp AS single_price, s.image_url AS single_image, s.stock AS single_stock
  FROM public.pdh_customer_items i
  LEFT JOIN public.pdh_products p ON p.id=i.product_id AND p.status='published'
  LEFT JOIN public.pdh_pokemon_singles s ON s.id=i.pokemon_single_id AND s.status='published'
  WHERE i.user_id=$1 ORDER BY i.created_at DESC, i.id`;

function presentItem(row: Record<string, unknown>): SavedItem {
  const type = row.product_id ? "product" : "pokemon-single";
  const id = String(row.product_id ?? row.pokemon_single_id);
  if (type === "product" && row.product_name) {
    const name = String(row.product_name);
    const catalog = catalogForProduct(String(row.category), row.game_system as string | null);
    return {
      type, id, name, kind: catalog ? productCatalogs[catalog].title : "Producto",
      price: formatClp(row.product_price as number | null), image: row.product_image as string | null,
      href: productHref({ id, name }),
      availability: boardGameAvailabilityLabels[purchaseAvailability(row.availability as BoardGame["availability"], row.product_stock as number | null, row.product_price as number | null)],
    };
  }
  if (type === "pokemon-single" && row.single_name) {
    const name = String(row.single_name);
    return {
      type, id, name: [name, row.set_name, `#${row.collector_number}`, row.variant, cardLanguages[row.language as PokemonSingle["language"]], row.condition].filter(Boolean).join(" · "),
      kind: "Singles Pokémon", price: formatClp(row.single_price as number | null),
      image: row.single_image as string | null, href: `${pokemonSinglesPath}/${id}`,
      availability: boardGameAvailabilityLabels[purchaseAvailability("disponible", Number(row.single_stock), row.single_price as number | null)],
    };
  }
  // Never reveal details of unpublished catalog entries.
  return { type, id, name: "Producto no publicado", kind: "No disponible", price: null, image: null, href: null, availability: "No disponible" };
}

async function readAccount(client: PoolClient, identity: CustomerIdentity): Promise<CustomerAccount> {
  const profileResult = await client.query("SELECT display_name, nickname, avatar, interests FROM public.pdh_customer_profiles WHERE user_id=$1", [identity.id]);
  const row = profileResult.rows[0];
  const profile = row ? profileSchema.parse({ displayName: row.display_name, nickname: row.nickname, avatar: row.avatar, interests: row.interests }) :
    { displayName: identity.name, nickname: "", avatar: "initials" as const, interests: [] };
  const { rows } = await client.query(itemsQuery, [identity.id]);
  return {
    userId: identity.id, email: identity.email, profile,
    favorites: rows.filter(row => row.list_kind === "favorite").map(presentItem),
    consult: rows.filter(row => row.list_kind === "consult").map(presentItem),
    eventChoices: await readEventChoices(client, identity.id),
  };
}

export function readCustomerAccount(identity: CustomerIdentity) {
  return withDatabaseTransaction("admin", client => readAccount(client, identity));
}

function itemIds(item: ItemReference) {
  return [item.type === "product" ? item.id : null, item.type === "pokemon-single" ? item.id : null];
}

async function existingItem(client: PoolClient, userId: string, list: string, item: ItemReference) {
  const result = await client.query(`SELECT 1 FROM public.pdh_customer_items
    WHERE user_id=$1 AND list_kind=$2 AND product_id IS NOT DISTINCT FROM $3::uuid
    AND pokemon_single_id IS NOT DISTINCT FROM $4::uuid`, [userId, list, ...itemIds(item)]);
  return !!result.rowCount;
}

async function addItem(client: PoolClient, userId: string, list: "favorite" | "consult", item: ItemReference) {
  if (await existingItem(client, userId, list, item)) return "saved";
  const count = await client.query("SELECT count(*)::int AS total FROM public.pdh_customer_items WHERE user_id=$1 AND list_kind=$2", [userId, list]);
  if (count.rows[0].total >= (list === "consult" ? consultLimit : favoriteLimit)) return "limit";
  // Validate against the canonical catalog before inserting. No client-supplied price or name is persisted.
  const result = await client.query(`
    INSERT INTO public.pdh_customer_items (user_id,list_kind,product_id,pokemon_single_id)
    SELECT $1,$2,$3::uuid,$4::uuid
    WHERE ($3::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM public.pdh_products WHERE id=$3 AND status='published'))
       OR ($4::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM public.pdh_pokemon_singles WHERE id=$4 AND status='published'))
    ON CONFLICT DO NOTHING RETURNING id`, [userId, list, ...itemIds(item)]);
  return result.rowCount ? "saved" : "unavailable";
}

async function mergeConsult(client: PoolClient, userId: string, items: ItemReference[]) {
  // One bulk operation, retaining remote selections and respecting the existing
  // consultation limit. Ordinality preserves the guest's selection order.
  const { rows } = await client.query(`
    WITH requested AS (
      SELECT value->>'type' AS type, (value->>'id')::uuid AS item_id, ord
      FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS entry(value,ord)
    ), existing AS (
      SELECT r.* FROM requested r JOIN public.pdh_customer_items i
        ON i.user_id=$1 AND i.list_kind='consult'
        AND ((r.type='product' AND i.product_id=r.item_id) OR (r.type='pokemon-single' AND i.pokemon_single_id=r.item_id))
    ), eligible AS (
      SELECT r.* FROM requested r
      WHERE NOT EXISTS (SELECT 1 FROM existing e WHERE e.type=r.type AND e.item_id=r.item_id)
        AND ((r.type='product' AND EXISTS (SELECT 1 FROM public.pdh_products p WHERE p.id=r.item_id AND p.status='published'))
          OR (r.type='pokemon-single' AND EXISTS (SELECT 1 FROM public.pdh_pokemon_singles s WHERE s.id=r.item_id AND s.status='published')))
      ORDER BY r.ord
      LIMIT GREATEST(0, $3 - (SELECT count(*) FROM public.pdh_customer_items WHERE user_id=$1 AND list_kind='consult'))
    ), inserted AS (
      INSERT INTO public.pdh_customer_items (user_id,list_kind,product_id,pokemon_single_id)
      SELECT $1,'consult', CASE WHEN type='product' THEN item_id END, CASE WHEN type='pokemon-single' THEN item_id END
      FROM eligible ON CONFLICT DO NOTHING
      RETURNING product_id,pokemon_single_id
    )
    SELECT type, item_id AS id FROM existing
    UNION ALL
    SELECT CASE WHEN product_id IS NOT NULL THEN 'product' ELSE 'pokemon-single' END, COALESCE(product_id,pokemon_single_id)
    FROM inserted`, [userId, JSON.stringify(uniqueReferences(items)), consultLimit]);
  return rows as ItemReference[];
}

export async function mutateCustomerAccount(identity: CustomerIdentity, mutation: Mutation) {
  if (mutation.userId !== identity.id) throw new CustomerListError("Tu sesión cambió. Vuelve a entrar a Mi Posada.");
  return withDatabaseTransaction("admin", async client => {
    // Serialize writes for this account, including merges from multiple devices.
    await client.query("SELECT id FROM public.pdh_users WHERE id=$1 FOR UPDATE", [identity.id]);
    const merged: ItemReference[] = [];
    switch (mutation.action) {
      case "profile": {
        const profile = profileSchema.parse(mutation.profile);
        await client.query(`
          INSERT INTO public.pdh_customer_profiles (user_id,display_name,nickname,avatar,interests)
          VALUES ($1,$2,$3,$4,$5::text[])
          ON CONFLICT (user_id) DO UPDATE SET display_name=EXCLUDED.display_name,
            nickname=EXCLUDED.nickname, avatar=EXCLUDED.avatar, interests=EXCLUDED.interests`,
        [identity.id, profile.displayName, profile.nickname, profile.avatar, profile.interests]);
        break;
      }
      case "item":
        if (mutation.saved) {
          const result = await addItem(client, identity.id, mutation.list, mutation.item);
          if (result === "limit") throw new CustomerListError(`Tu lista admite hasta ${mutation.list === "consult" ? consultLimit : favoriteLimit} elementos.`);
          if (result === "unavailable") throw new CustomerListError("Este producto ya no está publicado.");
        } else {
          await client.query(`DELETE FROM public.pdh_customer_items WHERE user_id=$1 AND list_kind=$2
            AND product_id IS NOT DISTINCT FROM $3::uuid AND pokemon_single_id IS NOT DISTINCT FROM $4::uuid`,
          [identity.id, mutation.list, ...itemIds(mutation.item)]);
        }
        break;
      case "merge-consult":
        merged.push(...await mergeConsult(client, identity.id, mutation.items));
        break;
      case "clear-consult":
        await client.query("DELETE FROM public.pdh_customer_items WHERE user_id=$1 AND list_kind='consult'", [identity.id]);
        break;
      case "event":
        await setEventIntent(client, identity.id, mutation.event);
        break;
    }
    return { account: await readAccount(client, identity), merged };
  });
}
