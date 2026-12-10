import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { descriptionLimit, descriptionMin, productMetaDescription, productMetaTitle, titleLimit } from "../lib/seo";

const fullTitle = (title: ReturnType<typeof productMetaTitle>) => typeof title === "string" ? `${title} | Posada del Hechicero` : title.absolute;

test("los títulos de producto no superan 60 caracteres", () => {
  assert.equal(productMetaTitle("Catan"), "Catan");
  for (const name of ["Mazo de Commander Nauctis: The Sunken Realm – Terrors of the Abyss (Sultai)", "Dragon Shield Sleeves Standard Size Matte 100 Midnight Blue", "x".repeat(200)]) {
    assert.ok(fullTitle(productMetaTitle(name)).length <= titleLimit, name);
  }
});

test("las descripciones quedan entre 110 y 160 caracteres", () => {
  for (const description of ["", "Juego de cartas rápido.", "a ".repeat(300)]) {
    const text = productMetaDescription(description, "Sushi Go", "Juegos de mesa");
    assert.ok(text.length >= descriptionMin && text.length <= descriptionLimit, `${text.length}: ${text}`);
  }
});

test("el sitemap no incluye rutas que redirigen", () => {
  const sitemap = readFileSync("app/sitemap.ts", "utf8");
  assert.ok(!sitemap.includes('path: "/accesorios",'));
  assert.ok(!sitemap.includes('path: "/contacto"'));
});

test("los catálogos publican un índice de todos los productos en el HTML del servidor", () => {
  const page = readFileSync("components/product-catalog-page.tsx", "utf8");
  assert.ok(!page.startsWith('"use client"'));
  assert.match(page, /<CatalogIndex games=\{games\}/);
});
