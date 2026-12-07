import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { queryDatabase, withDatabaseTransaction } from "../lib/db/server";
import { mutateCustomerAccount, readCustomerAccount } from "../lib/data/mi-posada";
import type { CustomerIdentity } from "../lib/auth/customer";
import type { ItemReference } from "../lib/mi-posada";

// Only run against an explicitly supplied isolated Neon test branch, never
// the application .env.local database or production.
const expectedHost = process.env.PDH_MI_POSADA_TEST_HOST;
if (!expectedHost || !process.env.DATABASE_URL || new URL(process.env.DATABASE_URL).hostname !== expectedHost) {
  throw new Error("Configura DATABASE_URL y PDH_MI_POSADA_TEST_HOST de la rama de pruebas aislada.");
}

const identity = (name: string): CustomerIdentity => {
  const id = randomUUID();
  return { id, name, email: `${id}@example.invalid` };
};
const first = identity("Primer aventurero");
const second = identity("Segundo aventurero");
const products = Array.from({ length: 31 }, () => randomUUID());
const singleId = randomUUID();
const product: ItemReference = { type: "product", id: products[0] };
const single: ItemReference = { type: "pokemon-single", id: singleId };

async function main() {
  try {
    await withDatabaseTransaction("admin", async client => {
      for (const user of [first, second]) {
        await client.query("INSERT INTO public.pdh_users(id,email,email_verified) VALUES ($1,$2,true)", [user.id, user.email]);
      }
      for (const id of products) {
        await client.query(`INSERT INTO public.pdh_products(id,slug,name,category,description,price_clp,availability,stock,status)
          VALUES ($1,$2,'Producto de prueba','board-game','Fixture de Mi Posada',12345,'disponible',3,'published')`, [id, `fixture-${id}`]);
      }
      await client.query(`INSERT INTO public.pdh_pokemon_singles(id,name,set_name,collector_number,language,condition,price_clp,stock,status)
        VALUES ($1,'Carta de prueba','Set de prueba','123','es','NM',500,1,'published')`, [singleId]);
    });
    assert.equal((await readCustomerAccount(first)).profile.displayName, first.name);
    const profile = { displayName: "Mago de prueba", nickname: "El Mago", avatar: "wizard" as const, interests: ["pokemon", "comunidad"] as const };
    const updated = await mutateCustomerAccount(first, { action: "profile", userId: first.id, profile: { ...profile, interests: [...profile.interests] } });
    assert.equal(updated.account.profile.nickname, "El Mago");
    assert.equal((await readCustomerAccount(second)).profile.nickname, "");
    assert.deepEqual((await readCustomerAccount(first)).profile.interests, [...profile.interests]);

    await mutateCustomerAccount(first, { action: "item", userId: first.id, list: "favorite", item: product, saved: true });
    await mutateCustomerAccount(first, { action: "item", userId: first.id, list: "favorite", item: product, saved: true });
    const merged = await mutateCustomerAccount(first, { action: "merge-consult", userId: first.id, items: [product, single, product, { type: "product", id: randomUUID() }] });
    assert.equal(merged.merged.length, 2);
    assert.equal(merged.account.favorites.length, 1);
    assert.equal(merged.account.consult.length, 2);
    assert.equal(merged.account.favorites[0].price, "$12.345");
    assert.equal((await readCustomerAccount(second)).consult.length, 0);
    await assert.rejects(mutateCustomerAccount(first, { action: "clear-consult", userId: second.id }));

    const limit = await mutateCustomerAccount(first, { action: "merge-consult", userId: first.id, items: products.slice(1).map(id => ({ type: "product", id })) });
    assert.equal(limit.account.consult.length, 30);
    assert.equal(limit.merged.length, 28);
    await assert.rejects(mutateCustomerAccount(first, { action: "item", userId: first.id, list: "consult", item: { type: "product", id: products[30] }, saved: true }), /hasta 30/);
    await mutateCustomerAccount(first, { action: "item", userId: first.id, list: "consult", item: single, saved: false });
    assert.equal((await readCustomerAccount(first)).consult.length, 29);
    await queryDatabase("admin", "UPDATE public.pdh_products SET price_clp=15000,status='draft' WHERE id=$1", [product.id]);
    const hidden = (await readCustomerAccount(first)).favorites[0];
    assert.equal(hidden.href, null);
    assert.equal(hidden.price, null);
    await queryDatabase("admin", "UPDATE public.pdh_products SET status='published' WHERE id=$1", [product.id]);
    assert.equal((await readCustomerAccount(first)).favorites[0].price, "$15.000");
    await assert.rejects(queryDatabase("public", "SELECT * FROM public.pdh_customer_items"));
    await assert.rejects(queryDatabase("public", "SELECT * FROM public.pdh_customer_profiles"));
    await mutateCustomerAccount(first, { action: "clear-consult", userId: first.id });
    assert.equal((await readCustomerAccount(first)).consult.length, 0);
    assert.equal((await readCustomerAccount(first)).favorites.length, 1);
    console.log("Mi Posada: perfil, aislamiento, favoritos idempotentes, mezcla, límite, precios actuales y RLS verificados.");
  } finally {
    // Only the generated fixture IDs; foreign keys cascade their own saved items.
    await withDatabaseTransaction("admin", async client => {
      await client.query("DELETE FROM public.pdh_users WHERE id=ANY($1::uuid[])", [[first.id, second.id]]);
      await client.query("DELETE FROM public.pdh_products WHERE id=ANY($1::uuid[])", [products]);
      await client.query("DELETE FROM public.pdh_pokemon_singles WHERE id=$1", [singleId]);
    });
  }
}

main().catch(error => { console.error("Fallo en pruebas de Mi Posada:", error instanceof Error ? error.message : "error desconocido"); process.exitCode = 1; });
