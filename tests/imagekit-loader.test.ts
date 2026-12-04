import assert from "node:assert/strict";
import { test } from "node:test";
import imageKitLoader, { isOptimizableImageKitSource } from "../lib/imagekit-loader";
import nextConfig from "../next.config";

const legacy = "https://ik.imagekit.io/nc7yzttc6/posada-del-hechicero";
const source = `${legacy}/foto%20producto.png`;

test("el loader global genera variantes responsive de ImageKit sin usar /_next/image", () => {
  assert.equal(nextConfig.images?.loader, "custom");
  assert.equal(nextConfig.images?.loaderFile, "./lib/imagekit-loader.ts");
  assert.equal(imageKitLoader({ src: source, width: 96 }), `${source}?tr=w-96,q-75,c-at_max,f-auto`);
  assert.equal(imageKitLoader({ src: source, width: 640, quality: 80 }), `${source}?tr=w-640,q-80,c-at_max,f-auto`);
  for (const width of [48, 96, 160, 640, 1080, 1920]) {
    const result = new URL(imageKitLoader({ src: source, width }));
    assert.equal(result.origin, "https://ik.imagekit.io");
    assert.equal(result.pathname, new URL(source).pathname);
    assert.match(result.searchParams.get("tr") ?? "", new RegExp(`^w-${width},q-75,`));
  }
});

test("reconoce el endpoint configurado, dominios personalizados y la ruta histórica", () => {
  const custom = "https://media.example.com/tienda/";
  assert.equal(isOptimizableImageKitSource(`${custom}carpeta/foto.JPG`, custom), true);
  assert.equal(isOptimizableImageKitSource(source, custom), true);
  assert.equal(isOptimizableImageKitSource("https://media.example.com/otra-tienda/foto.jpg", custom), false);
  assert.equal(isOptimizableImageKitSource("https://media.example.com/tienda-extra/foto.jpg", custom), false);
  assert.equal(isOptimizableImageKitSource("https://media.example.com.evil.test/tienda/foto.jpg", custom), false);
  assert.equal(isOptimizableImageKitSource("https://media.example.com:8443/tienda/foto.jpg", custom), false);
  assert.equal(isOptimizableImageKitSource("http://media.example.com/tienda/foto.jpg", custom), false);
  assert.equal(isOptimizableImageKitSource("https://media.example.com/tienda/foto.jpg", "invalid"), false);
});

test("recursos locales, externos, firmados o transformados y GIF conservan la URL original", () => {
  const originals = [
    "/images/logo.png",
    "https://scontent.cdninstagram.com/foto.jpg?token=123",
    "https://ik.imagekit.io/otra-cuenta/foto.jpg",
    `${legacy}/foto.gif`, `${legacy}/logo.svg`, `${source}?tr=w-200`,
    `${source}?ik-t=123&ik-s=signature`, `${source}?`, `${legacy}/tr:w-200/foto.png`,
    "data:image/png;base64,AAAA", "blob:https://example.com/id",
  ];
  for (const src of originals) {
    assert.equal(isOptimizableImageKitSource(src, ""), false, src);
    assert.equal(imageKitLoader({ src, width: 640 }), src);
  }
  assert.equal(isOptimizableImageKitSource({ src: "/images/logo.png", width: 236, height: 210 }, ""), false);
});
