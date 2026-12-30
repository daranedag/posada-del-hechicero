import "server-only";
import { unstable_cache } from "next/cache";
import { publicCacheKey, publicCacheTags, singleCacheTag } from "@/lib/data/public-cache";
import { cacheableCardFilters } from "@/lib/pokemon-singles";
import { adminDb } from "@/lib/db/admin";
import { queryDatabase, type DatabaseAccess } from "@/lib/db/server";
import type { AdminPokemonSingle, PokemonSingle, CardFilters } from "@/lib/pokemon-singles";

const columns = "id,name,set_name,collector_number,rarity,language,condition,variant,price_clp,stock,description,image_url";
const adminColumns = `${columns},image_key,status,reserved_stock,xmin`;
const pageSize = 24;
const sortSql = {
  name: "name ASC, set_name ASC, collector_number ASC, id ASC",
  "price-asc": "price_clp ASC NULLS LAST, name ASC, id ASC",
  "price-desc": "price_clp DESC NULLS LAST, name ASC, id ASC",
} as const;

async function listCards(access: DatabaseAccess, filters: CardFilters) {
  const size = access === "admin" ? 12 : pageSize;
  const conditions: string[] = [];
  const params: unknown[] = [];
  const param = (value: unknown) => { params.push(value); return `$${params.length}`; };
  if (access === "public") conditions.push("status = 'published'");
  if (filters.query) conditions.push(`strpos(lower(concat_ws(' ', name, set_name, collector_number)), lower(${param(filters.query)})) > 0`);
  if (filters.language) conditions.push(`language = ${param(filters.language)}`);
  if (filters.condition) conditions.push(`condition = ${param(filters.condition)}`);
  if (filters.inStock) conditions.push("stock > 0");
  if (filters.onlineOnly) conditions.push("stock > 0 AND price_clp > 0");
  if (filters.min !== null) conditions.push(`price_clp >= ${param(filters.min)}`);
  if (filters.max !== null) conditions.push(`price_clp <= ${param(filters.max)}`);
  const projection = access === "admin" ? adminColumns : columns;
  const where = conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
  const limit = param(size + 1);
  const offset = param((filters.page - 1) * size);
  try {
    const result = await queryDatabase(access, `SELECT ${projection} FROM public.pdh_pokemon_singles${where} ORDER BY ${sortSql[filters.sort]} LIMIT ${limit} OFFSET ${offset}`, params);
    return { rows: result.rows.slice(0, size), hasMore: result.rows.length > size, error: false };
  } catch {
    return { rows: [], hasMore: false, error: true };
  }
}

export async function readPublicPokemonSingles(filters: CardFilters) {
  const { rows, ...result } = await listCards("public", filters);
  return { ...result, cards: rows as unknown as PokemonSingle[] };
}

const cachedCards = unstable_cache(async (filters: CardFilters) => {
  const result = await readPublicPokemonSingles(filters);
  if (result.error) throw new Error("Singles no disponibles.");
  return result;
}, publicCacheKey("catalog-singles"), { tags: [publicCacheTags.singles], revalidate: 300 });

export async function getPokemonSingles(filters: CardFilters) {
  if (!cacheableCardFilters(filters)) return readPublicPokemonSingles(filters);
  try { return await cachedCards(filters); }
  catch { return { cards: [], hasMore: false, error: true }; }
}

export const getPublicPokemonSingle = (id: string) => unstable_cache(async () => {
  const { rows } = await queryDatabase("public", `SELECT ${columns} FROM public.pdh_pokemon_singles WHERE id=$1 AND status='published'`, [id]);
  return (rows[0] as unknown as PokemonSingle | undefined) ?? null;
}, publicCacheKey(`single-detail-${id.toLowerCase()}`), { tags: [singleCacheTag(id)], revalidate: 300 })();

export async function searchPokemonSingles(words: string[], requestedPage: number, size: number, filters?: Pick<CardFilters, "min" | "max" | "onlineOnly" | "sort">) {
  try {
    const { rows: [result] } = await queryDatabase("public", `
      WITH matches AS (
        SELECT ${columns} FROM public.pdh_pokemon_singles AS card
        WHERE status = 'published' AND (NOT $5::boolean OR (stock > 0 AND price_clp > 0))
          AND ($6::int IS NULL OR price_clp >= $6) AND ($7::int IS NULL OR price_clp <= $7) AND NOT EXISTS (
          SELECT 1 FROM unnest($1::text[]) AS query(word)
          WHERE strpos(lower(regexp_replace(normalize(concat_ws(' ', card.name, card.set_name, card.collector_number), NFD), $2, '', 'g')), word) = 0
        )
      ), pages AS (
        SELECT count(*)::int AS total,
          LEAST($4::bigint, GREATEST((count(*) - 1) / $3::int + 1, 1))::int AS page
        FROM matches
      )
      SELECT total, page, ARRAY(
        SELECT to_jsonb(card) FROM matches AS card ORDER BY ${sortSql[filters?.sort ?? "name"]}
        LIMIT $3 OFFSET (pages.page - 1) * $3
      ) AS cards FROM pages`, [words, "[\u0300-\u036f]", size, requestedPage, !!filters?.onlineOnly, filters?.min ?? null, filters?.max ?? null]);
    return { cards: result.cards as PokemonSingle[], total: Number(result.total), page: Number(result.page), error: false };
  } catch {
    return { cards: [], total: 0, page: 1, error: true };
  }
}

function toAdminCard(row: Record<string, unknown>) {
  const { xmin, ...card } = row;
  return { ...card, version: String(xmin) } as unknown as AdminPokemonSingle;
}

export async function getAdminPokemonSingles(filters: CardFilters) {
  const { rows, ...result } = await listCards("admin", filters);
  return { ...result, cards: rows.map(toAdminCard) };
}

export async function getAdminPokemonSingle(id: string) {
  const { data, error } = await adminDb.from("pdh_pokemon_singles").select(adminColumns).eq("id", id).maybeSingle();
  return { card: data ? toAdminCard(data) : null, error: !!error };
}
