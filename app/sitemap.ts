import type { MetadataRoute } from "next";

const siteUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "https://www.posadadelhechicero.cl").replace(/\/$/, "");

const routes: { path: string; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"]; priority: number }[] = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/juegos-de-mesa", changeFrequency: "weekly", priority: 0.9 },
  { path: "/magic", changeFrequency: "weekly", priority: 0.8 },
  { path: "/pokemon", changeFrequency: "weekly", priority: 0.8 },
  { path: "/singles/pokemon", changeFrequency: "daily", priority: 0.8 },
  { path: "/accesorios", changeFrequency: "weekly", priority: 0.7 },
  { path: "/accesorios/tcg", changeFrequency: "weekly", priority: 0.7 },
  { path: "/accesorios/imprimantes", changeFrequency: "weekly", priority: 0.7 },
  { path: "/torneos", changeFrequency: "weekly", priority: 0.6 },
  { path: "/contacto", changeFrequency: "monthly", priority: 0.5 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return routes.map(({ path, changeFrequency, priority }) => ({
    url: `${siteUrl}${path === "/" ? "/" : path}`,
    lastModified,
    changeFrequency,
    priority,
  }));
}
