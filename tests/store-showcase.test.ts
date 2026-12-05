import assert from "node:assert/strict";
import test from "node:test";
import type { BoardGame } from "../lib/board-games";
import type { PokemonSingle } from "../lib/pokemon-singles";
import { categoryTiles, formatClp, productShelfItems, singleShelfItems } from "../lib/store-showcase";

const game = (id: string, overrides: Partial<BoardGame> = {}): BoardGame => ({
  id, name: `Juego ${id}`, players: null, duration: null, recommended_age: null, description: "",
  price_clp: 36000, stock: null, availability: "disponible", images: [`https://ik.imagekit.io/${id}.jpg`], ...overrides,
});

const card = (id: string, overrides: Partial<PokemonSingle> = {}): PokemonSingle => ({
  id, name: `Carta ${id}`, set_name: "Set", collector_number: "12", rarity: null, language: "es", condition: "NM",
  variant: "Normal", price_clp: 8500, stock: 1, description: "", image_url: `https://ik.imagekit.io/${id}.png`, ...overrides,
});

test("formatea precios en pesos con punto de miles y sin decimales", () => {
  assert.equal(formatClp(8500), "$8.500");
  assert.equal(formatClp(36000), "$36.000");
  assert.equal(formatClp(1234567.4), "$1.234.567");
  assert.equal(formatClp(null), null);
});

test("la vitrina omite productos sin foto, prioriza preventas y deja los agotados al final", () => {
  const items = productShelfItems({
    magic: [game("a", { stock: 0 }), game("b", { availability: "preventa" }), game("c", { images: [] })],
    pokemon: [game("d")],
  });
  assert.deepEqual(items.map(item => item.id), ["magic-b", "pokemon-d", "magic-a"]);
  assert.equal(items[0].badge, "Preventa");
  assert.equal(items.at(-1)?.badge, "Agotado");
  assert.equal(items[1].href, "/pokemon");
});

test("la vitrina alterna catálogos y respeta el límite", () => {
  const items = productShelfItems({ magic: [game("a"), game("b"), game("c")], pokemon: [game("d")] }, 3);
  assert.deepEqual(items.map(item => item.id), ["magic-a", "pokemon-d", "magic-b"]);
});

test("los singles destacados solo incluyen cartas con stock y foto", () => {
  const items = singleShelfItems([card("1"), card("2", { stock: 0 }), card("3", { image_url: null })]);
  assert.deepEqual(items.map(item => item.id), ["pokemon-single-1"]);
  assert.equal(items[0].href, "/singles/pokemon?q=Carta%201");
  assert.equal(items[0].detail, "Set · #12");
});

test("las categorías usan la primera foto disponible de cada catálogo", () => {
  const tiles = categoryTiles({ "juegos-de-mesa": [game("x", { images: [] }), game("y")] }, []);
  assert.equal(tiles[0].image, "https://ik.imagekit.io/y.jpg");
  assert.equal(tiles[0].count, 2);
  assert.ok(tiles.find(tile => tile.key === "singles-magic")?.external);
});
