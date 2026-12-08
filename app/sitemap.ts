import type { MetadataRoute } from "next";
import { productCatalogKeys } from "@/lib/board-games";
import { getBoardGames } from "@/lib/data/board-games";
import { productHref } from "@/lib/store-showcase";

const siteUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "https://www.posadadelhechicero.cl").replace(/\/$/, "");

const routes: { path: string; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"]; priority: number }[] = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/juegos-de-mesa", changeFrequency: "weekly", priority: 0.9 },
  { path: "/magic", changeFrequency: "weekly", priority: 0.8 },
  { path: "/pokemon", changeFrequency: "weekly", priority: 0.8 },
  { path: "/preventas", changeFrequency: "daily", priority: 0.8 },
  { path: "/preventas/magic", changeFrequency: "daily", priority: 0.7 },
  { path: "/preventas/pokemon", changeFrequency: "daily", priority: 0.7 },
  { path: "/singles/pokemon", changeFrequency: "daily", priority: 0.8 },
  { path: "/accesorios", changeFrequency: "weekly", priority: 0.7 },
  { path: "/accesorios/tcg", changeFrequency: "weekly", priority: 0.7 },
  { path: "/accesorios/imprimantes", changeFrequency: "weekly", priority: 0.7 },
  { path: "/torneos", changeFrequency: "weekly", priority: 0.6 },
  { path: "/contacto", changeFrequency: "monthly", priority: 0.5 },
  { path: "/nosotros", changeFrequency: "monthly", priority: 0.6 },
  { path: "/preguntas-frecuentes", changeFrequency: "monthly", priority: 0.5 },
  { path: "/terminos-y-condiciones", changeFrequency: "yearly", priority: 0.3 },
  { path: "/politica-de-privacidad", changeFrequency: "yearly", priority: 0.3 },
];

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date();
  const pages: MetadataRoute.Sitemap = routes.map(({ path, changeFrequency, priority }) => ({
    url: `${siteUrl}${path === "/" ? "/" : path}`,
    lastModified,
    changeFrequency,
    priority,
  }));
  // Product pages are best effort: the static routes are still served if the catalog is unavailable.
  const catalogs = await Promise.all(productCatalogKeys.map(catalog => getBoardGames(catalog).catch(() => ({ games: [] }))));
  const products: MetadataRoute.Sitemap = catalogs.flatMap(({ games }) => games.map(game => ({
    url: `${siteUrl}${productHref(game)}`,
    lastModified,
    changeFrequency: "weekly" as const,
    priority: 0.6,
  })));
  return [...pages, ...products];
}
