import assert from "node:assert/strict";
import test from "node:test";
import { cardCatalogHref, parseCardFilters, pokemonCardDeleteSchema, pokemonCardSchema, pokemonSinglesPath, singlesLinks } from "../lib/pokemon-singles";

const validCard = {
  id: "", version: "", name: " Pikachu ", set_name: "151", collector_number: "025/165", rarity: "", language: "es",
  condition: "NM", variant: "Reverse Holo", price_clp: "1500", stock: "2", description: "", image: "", status: "published",
};

test("Singles conserva el enlace externo de Magic y la página interna de Pokémon", () => {
  assert.deepEqual(singlesLinks, [
    { href: "https://marketplace.scry.cl/posada-del-hechicero", label: "Magic The Gathering", external: true },
    { href: "/singles/pokemon", label: "Pokémon" },
  ]);
});

test("valida la carta, sus variantes, precio entero y stock; permite precio e imagen pendientes", () => {
  const card = pokemonCardSchema.parse(validCard);
  assert.equal(card.name, "Pikachu");
  assert.equal(card.price_clp, 1500);
  assert.equal(card.stock, 2);
  assert.equal(card.rarity, null);
  assert.equal(pokemonCardSchema.parse({ ...validCard, price_clp: "", stock: "0", status: "draft" }).price_clp, null);
  for (const fields of [{ price_clp: "-1" }, { price_clp: "1.5" }, { stock: "-1" }, { stock: "2147483648" }, { condition: "unknown" }, { language: "unknown" }, { name: " " }, { collector_number: "" }, { status: "archived" }, { image: "https://invalid.example/image.png" }]) {
    assert.equal(pokemonCardSchema.safeParse({ ...validCard, ...fields }).success, false);
  }
});

test("los filtros están acotados y la paginación mantiene los criterios sin aceptar órdenes SQL", () => {
  const filters = parseCardFilters({ q: " Pikachu 151 ", idioma: "es", estado: "NM", stock: "1", orden: "price-desc", pagina: "2" });
  assert.deepEqual(filters, { query: "Pikachu 151", language: "es", condition: "NM", inStock: true, onlineOnly: false, min: null, max: null, sort: "price-desc", page: 2 });
  assert.equal(cardCatalogHref(pokemonSinglesPath, filters, 3), "/singles/pokemon?q=Pikachu+151&idioma=es&estado=NM&stock=1&orden=price-desc&pagina=3");
  assert.deepEqual(parseCardFilters({ q: ["one", "two"], idioma: "bad", orden: "name; DROP TABLE", pagina: "-2" }), parseCardFilters({}));
  const online = parseCardFilters({ online: "1", min: "12000", max: "5000" });
  assert.equal(online.onlineOnly, true);
  assert.equal(online.min, 5000);
  assert.equal(online.max, 12000);
  assert.equal(cardCatalogHref(pokemonSinglesPath, online, 2), "/singles/pokemon?online=1&min=5000&max=12000&pagina=2");
});

test("eliminación requiere UUID, versión y confirmación explícita", () => {
  const id = "10000000-0000-4000-8000-000000000001";
  assert.equal(pokemonCardDeleteSchema.safeParse({ id, version: "123", confirmation: "delete" }).success, true);
  assert.equal(pokemonCardDeleteSchema.safeParse({ id, version: "123" }).success, false);
  assert.equal(pokemonCardDeleteSchema.safeParse({ id, version: "", confirmation: "delete" }).success, false);
});
