import type { MetadataRoute } from "next";

const siteUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "https://www.posadadelhechicero.cl").replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/caja", "/api/", "/mi-posada", "/carro", "/compras"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
