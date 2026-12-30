import "server-only";
import { createHash } from "node:crypto";
import type { ProductCatalogKey } from "@/lib/board-games";

// Separate local/preview/production database snapshots without exposing connection credentials.
const namespace = createHash("sha256").update(process.env.DATABASE_URL ?? "unconfigured").digest("hex");

export function publicCacheKey(name: string) {
  return ["pdh-public-v2", namespace, name];
}

export const publicCacheTags = {
  appearance: "pdh-site-appearance",
  home: "pdh-home-content",
  products: "pdh-home-products",
  singles: "pdh-home-singles",
  recentProducts: "pdh-recent-products",
  sitemapProducts: "pdh-sitemap-products",
  calendar: "pdh-public-calendar",
  instagram: "pdh-public-instagram",
} as const;

export const publicContentTtl = {
  appearance: 3600,
  home: 3600,
  calendar: 1800,
  sitemap: 21600,
} as const;

export const catalogCacheTag = (catalog: ProductCatalogKey) => `pdh-catalog-${catalog}`;
export const productCacheTag = (id: string) => `pdh-product-${id.toLowerCase()}`;
export const singleCacheTag = (id: string) => `pdh-single-${id.toLowerCase()}`;
