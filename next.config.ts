import type { NextConfig } from "next";

const imageKitEndpoint = process.env.IMAGEKIT_URL_ENDPOINT?.trim();
const imageKitUrl = imageKitEndpoint ? new URL(imageKitEndpoint) : null;
if (imageKitUrl && (imageKitUrl.protocol !== "https:" || imageKitUrl.username || imageKitUrl.password || imageKitUrl.search || imageKitUrl.hash)) {
  throw new Error("IMAGEKIT_URL_ENDPOINT debe ser una URL HTTPS pública sin parámetros ni credenciales.");
}

const nextConfig: NextConfig = {
  // Only the public delivery endpoint is needed in the browser; API keys stay server-only.
  env: {
    NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT: imageKitUrl?.href ?? "",
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", destination: "/inicio-calendario", has: [{ type: "query" as const, key: "mes" }] },
        ...["q", "idioma", "estado", "orden", "stock", "pagina", "online", "min", "max"].map(key => ({
          source: "/singles/pokemon", destination: "/singles/pokemon/filtrados", has: [{ type: "query" as const, key }],
        })),
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [
      { source: "/eventos", destination: "/calendario", permanent: true },
      // Rutas de la versión anterior del sitio que Google aún rastrea (Search Console, 404).
      { source: "/tcg/pokemon", destination: "/pokemon", permanent: true },
      { source: "/tcg/magic", destination: "/magic", permanent: true },
      { source: "/tcg/:path*", destination: "/magic", permanent: true },
    ];
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "6mb",
    },
  },
  images: {
    loader: "custom",
    loaderFile: "./lib/imagekit-loader.ts",
    remotePatterns: [
      ...(imageKitUrl ? [{
        protocol: "https" as const,
        hostname: imageKitUrl.hostname,
        port: imageKitUrl.port,
        pathname: `${imageKitUrl.pathname.replace(/\/+$/, "")}/**`,
        search: "",
      }] : []),
      {
        protocol: "https",
        hostname: "ik.imagekit.io",
        port: "",
        pathname: "/nc7yzttc6/posada-del-hechicero/**",
      },
    ],
  },
};

export default nextConfig;
