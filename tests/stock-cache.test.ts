import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogCacheTag, productCacheTag, publicCacheTags, singleCacheTag } from "../lib/data/public-cache";
import { recordStockChange, stockCacheTags, stockReferences, withStockCacheInvalidation } from "../lib/data/stock-cache";

const magic = { type: "product", id: "a" };
const pokemon = { type: "product", id: "b" };
const single = { type: "pokemon-single", id: "c" };

test("stock invalidation deduplicates products and targets only the affected catalogs and individual details", async () => {
  let lookups = 0;
  const tags = await stockCacheTags([magic, pokemon, magic, single], async ids => {
    lookups++;
    assert.deepEqual(ids, ["a", "b"]);
    return [{ category: "tcg", game_system: "magic" }, { category: "tcg", game_system: "pokemon" }];
  });
  assert.equal(lookups, 1);
  assert.deepEqual(new Set(tags), new Set([productCacheTag("a"), productCacheTag("b"), publicCacheTags.singles, singleCacheTag("c"), catalogCacheTag("magic"), catalogCacheTag("pokemon")]));
  assert.ok(!tags.includes(publicCacheTags.recentProducts));
  assert.ok(!tags.includes(publicCacheTags.sitemapProducts));
  assert.ok(!tags.includes(publicCacheTags.products));
});

test("single-only sales and free lines never query product catalogs", async () => {
  const noLookup = async () => { assert.fail("No product lookup should occur"); };
  assert.deepEqual(await stockCacheTags([single, single], noLookup), [publicCacheTags.singles, singleCacheTag("c")]);
  assert.deepEqual(await stockCacheTags([{ type: "free", id: null }, { ...magic, stock_taken: 0 }], noLookup), []);
  assert.deepEqual(stockReferences([{ ...magic, id: "A", stock_taken: 1 }, magic]), { products: ["a"], singles: [] });
});

test("a failed catalog lookup conservatively expires product caches but not sitemap or singles", async () => {
  const tags = await stockCacheTags([magic], async () => { throw new Error("Database unavailable"); });
  assert.deepEqual(new Set(tags), new Set([productCacheTag("a"), publicCacheTags.products]));
});

test("committed stock changes are flushed even when a later provider operation fails", async () => {
  const flushed: unknown[][] = [];
  await assert.rejects(withStockCacheInvalidation(async () => {
    recordStockChange([magic]);
    await withStockCacheInvalidation(async () => { recordStockChange([single]); });
    throw new Error("Provider timeout");
  }, async refs => { flushed.push([...refs]); }), /Provider timeout/);
  assert.deepEqual(flushed, [[magic, single]]);
});

test("status-only checks do not flush and concurrent HTTP operations keep independent stock changes", async () => {
  const flushed: unknown[][] = [];
  const flush = async (refs: readonly unknown[]) => { flushed.push([...refs]); };
  await withStockCacheInvalidation(async () => true, flush);
  assert.equal(flushed.length, 0);
  await Promise.all([
    withStockCacheInvalidation(async () => { await Promise.resolve(); recordStockChange([magic]); }, flush),
    withStockCacheInvalidation(async () => { recordStockChange([single]); }, flush),
  ]);
  assert.equal(flushed.length, 2);
  assert.ok(flushed.some(refs => refs.length === 1 && refs[0] === magic));
  assert.ok(flushed.some(refs => refs.length === 1 && refs[0] === single));
});
