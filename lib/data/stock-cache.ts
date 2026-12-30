import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { revalidateTag } from "next/cache";
import { productCatalogKeys, productCatalogs } from "@/lib/board-games";
import { catalogCacheTag, productCacheTag, publicCacheTags, singleCacheTag } from "@/lib/data/public-cache";
import { queryDatabase } from "@/lib/db/server";

type StockRef = { type: string; id?: string | null; stock_taken?: number };
type CatalogRow = { category: string; game_system: string | null };

/** Free-form sales and lines that did not deduct stock do not affect the storefront. */
export function stockReferences(items: readonly StockRef[]) {
  const products = new Set<string>(), singles = new Set<string>();
  for (const item of items) {
    if (!item.id || item.stock_taken === 0) continue;
    if (item.type === "product") products.add(item.id.toLowerCase());
    else if (item.type === "pokemon-single") singles.add(item.id.toLowerCase());
  }
  return { products: [...products], singles: [...singles] };
}

/** One batch lookup, never one query per item. No unrelated catalog or sitemap tags. */
export async function stockCacheTags(items: readonly StockRef[], lookup: (ids: string[]) => Promise<CatalogRow[]>) {
  const { products, singles } = stockReferences(items);
  const tags = new Set(products.map(productCacheTag));
  if (singles.length) {
    tags.add(publicCacheTags.singles);
    for (const id of singles) tags.add(singleCacheTag(id));
  }
  if (products.length) {
    try {
      const rows = await lookup(products);
      for (const row of rows) {
        for (const key of productCatalogKeys) {
          const catalog = productCatalogs[key];
          if (catalog.category === row.category && (!catalog.gameSystem || catalog.gameSystem === row.game_system)) tags.add(catalogCacheTag(key));
        }
      }
    } catch {
      // A lookup failure must not leave stale stock after a committed sale.
      tags.add(publicCacheTags.products);
      console.warn("[cache] No se pudieron resolver los catálogos afectados; se invalidan los productos.");
    }
  }
  return [...tags];
}

const pending = new AsyncLocalStorage<StockRef[]>();

/** Call only AFTER the transaction commits. Outside an HTTP operation (e.g. SQL tests), no cache is involved. */
export function recordStockChange(items: readonly StockRef[]) {
  pending.getStore()?.push(...items);
}

/** Batch a whole action/webhook/cron, even if a subsequent email or provider operation fails. */
async function expireStockCaches(items: readonly StockRef[]) {
  const tags = await stockCacheTags(items, async ids => {
    const { rows } = await queryDatabase("public", "SELECT DISTINCT category, game_system FROM public.pdh_products WHERE status='published' AND id=ANY($1::uuid[])", [ids]);
    return rows as CatalogRow[];
  });
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
}

export async function withStockCacheInvalidation<T>(work: () => Promise<T>, flush = expireStockCaches): Promise<T> {
  if (pending.getStore()) return work();
  const items: StockRef[] = [];
  return pending.run(items, async () => {
    try { return await work(); }
    finally { if (items.length) await flush(items); }
  });
}
