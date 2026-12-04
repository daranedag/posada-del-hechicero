"use client";

import type { ImageLoaderProps } from "next/image";

// Also support the original delivery URLs already stored in the database.
const legacyEndpoint = "https://ik.imagekit.io/nc7yzttc6/posada-del-hechicero";

function matchesEndpoint(url: URL, endpoint: string | undefined): boolean {
  if (!endpoint) return false;
  try {
    const base = new URL(endpoint.trim());
    const path = base.pathname.replace(/\/+$/, "");
    return base.protocol === "https:" && !base.username && !base.password && !base.search && !base.hash
      && url.origin === base.origin && url.pathname.startsWith(`${path}/`);
  } catch {
    return false;
  }
}

/** Only transform public raster originals belonging to our ImageKit endpoint. */
export function isOptimizableImageKitSource(
  src: unknown,
  endpoint = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT,
): src is string {
  if (typeof src !== "string") return false;
  try {
    const url = new URL(src);
    return url.protocol === "https:" && !url.username && !url.password
      && (matchesEndpoint(url, endpoint) || matchesEndpoint(url, legacyEndpoint))
      // Preserve signed, already transformed, and GIF images as-is.
      && !src.includes("?") && !src.includes("#") && !/\/tr:/i.test(url.pathname)
      && /\.(?:jpe?g|png|webp|avif)$/i.test(url.pathname);
  } catch {
    return false;
  }
}

export default function imageKitLoader({ src, width, quality }: ImageLoaderProps): string {
  // A future direct next/image usage must never fall back to Vercel's optimizer.
  if (!isOptimizableImageKitSource(src)) return src;

  // ImageKit handles responsive resizing, compression and format negotiation.
  // Keep the original aspect ratio without cropping or enlarging small images.
  return `${new URL(src).href}?tr=w-${width},q-${quality ?? 75},c-at_max,f-auto`;
}
