import "server-only";
import { adminDb } from "@/lib/db/admin";
import { queryDatabase, type DatabaseAccess } from "@/lib/db/server";
import type { AdminPokemonSingle, PokemonSingle, CardFilters } from "@/lib/pokemon-singles";

const columns = "id,name,set_name,collector_number,rarity,language,condition,variant,price_clp,stock,description,image_url";
const adminColumns = `${columns},image_key,status,xmin`;
const pageSize = 24;
const sortSql = {
  name: "name ASC, set_name ASC, collector_number ASC, id ASC",
  "price-asc": "price_clp ASC NULLS LAST, name ASC, id ASC",
  "price-desc": "price_clp DESC NULLS LAST, name ASC, id ASC",
} as const;

async function listCards(access: DatabaseAccess, filters: CardFilters) {
  const conditions: string[] = [];
  const params: unknown[] = [];
  const param = (value: unknown) => { params.push(value); return `$${params.length}`; };
  if (access === "public") conditions.push("status = 'published'");
  if (filters.query) conditions.push(`strpos(lower(concat_ws(' ', name, set_name, collector_number)), lower(${param(filters.query)})) > 0`);
  if (filters.language) conditions.push(`language = ${param(filters.language)}`);
  if (filters.condition) conditions.push(`condition = ${param(filters.condition)}`);
  if (filters.inStock) conditions.push("stock > 0");
  const projection = access === "admin" ? adminColumns : columns;
  const where = conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
  const limit = param(pageSize + 1);
  const offset = param((filters.page - 1) * pageSize);
  try {
    const result = await queryDatabase(access, `SELECT ${projection} FROM public.pdh_pokemon_singles${where} ORDER BY ${sortSql[filters.sort]} LIMIT ${limit} OFFSET ${offset}`, params);
    return { rows: result.rows.slice(0, pageSize), hasMore: result.rows.length > pageSize, error: false };
  } catch {
    return { rows: [], hasMore: false, error: true };
  }
}

export async function getPokemonSingles(filters: CardFilters) {
  const { rows, ...result } = await listCards("public", filters);
  return { ...result, cards: rows as unknown as PokemonSingle[] };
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
