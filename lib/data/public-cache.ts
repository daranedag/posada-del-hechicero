import "server-only";
import { createHash } from "node:crypto";

// Separate local/preview/production database snapshots without exposing connection credentials.
const namespace = createHash("sha256").update(process.env.DATABASE_URL ?? "unconfigured").digest("hex");

export function publicCacheKey(name: string) {
  return ["pdh-public-v1", namespace, name];
}

export const publicCacheTags = {
  appearance: "pdh-site-appearance",
  home: "pdh-home-content",
  products: "pdh-home-products",
  singles: "pdh-home-singles",
  calendar: "pdh-public-calendar",
} as const;
