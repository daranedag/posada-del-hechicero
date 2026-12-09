import assert from "node:assert/strict";
import test from "node:test";
import { parseDeckList } from "../lib/mtg/deck-parser.ts";

test("interpreta exportaciones de Moxfield y separa el sideboard", () => {
  const result = parseDeckList(`Deck
4 Consider (MID) 44
4 Consider
52 Island (FDN) 275

Sideboard
3 Negate (MOM) 68
12 Mountain`);

  assert.equal(result.mainCount, 60);
  assert.equal(result.sideboardCount, 15);
  assert.deepEqual(result.cards.find((card) => card.name === "Consider"), { board: "main", quantity: 8, name: "Consider" });
});

test("interpreta prefijos de MTGO/MTGTop8 y cantidades con x de ManaBox", () => {
  const result = parseDeckList(`60x Forest
SB: 4x Duress
SB: 11 Swamp`);

  assert.equal(result.mainCount, 60);
  assert.equal(result.sideboardCount, 15);
  assert.equal(result.cards.length, 3);
});

test("conserva nombres de cartas de doble cara", () => {
  const result = parseDeckList("4 Fire // Ice\n56 Island");
  assert.equal(result.cards[0].name, "Fire // Ice");
});

test("reconoce encabezados de mazo y banquillo en español", () => {
  const result = parseDeckList(`Mazo
60 Bosque

Banquillo
15 Montaña`);

  assert.equal(result.mainCount, 60);
  assert.equal(result.sideboardCount, 15);
  assert.deepEqual(result.cards[1], { board: "sideboard", quantity: 15, name: "Montaña" });
});

test("conserva las líneas de origen de cada carta para señalar errores", () => {
  const result = parseDeckList(`Deck
4 Consider
4 Carta Inventada (TST) 12

Sideboard
2 Carta Inventada`);

  assert.deepEqual(result.cardLines, [
    { lineNumber: 2, name: "Consider" },
    { lineNumber: 3, name: "Carta Inventada" },
    { lineNumber: 6, name: "Carta Inventada" },
  ]);
});

test("identifica todas las líneas inválidas en vez de omitir cartas", () => {
  const result = parseDeckList("Deck\n60 Island\nCarta sin cantidad\n0 Opt\n1000 Negate\n# comentario\n\nSideboard\n2 Negate");
  assert.deepEqual(result.invalidLines, [
    { lineNumber: 3, text: "Carta sin cantidad" },
    { lineNumber: 4, text: "0 Opt" },
    { lineNumber: 5, text: "1000 Negate" },
  ]);
  assert.equal(result.mainCount, 60);
  assert.equal(result.sideboardCount, 2);
});

test("Commander separa la zona de mando y cuenta el comandante dentro de las 100 cartas", () => {
  const parsed = parseDeckList("// Commander (1)\n1 Krenko, Mob Boss (M13) 138\n\n// Deck\n99 Mountain", true);
  assert.equal(parsed.mainCount, 100);
  assert.equal(parsed.sideboardCount, 0);
  assert.deepEqual(parsed.invalidLines, []);
  assert.deepEqual(parsed.cards.map(card => [card.board, card.quantity, card.name]), [
    ["commander", 1, "Krenko, Mob Boss"],
    ["main", 99, "Mountain"],
  ]);
});

test("Commander admite parejas, exportaciones con marcador y listas separadas por línea vacía", () => {
  const pair = parseDeckList("Comandantes:\n1 Tymna the Weaver\n1 Thrasios, Triton Hero\n\n98 Plains", true);
  assert.equal(pair.cards.filter(card => card.board === "commander").length, 2);
  assert.equal(pair.mainCount, 100);
  const marked = parseDeckList("1 Krenko, Mob Boss (M13) 138 *CMDR*\n99 Mountain", true);
  assert.equal(marked.cards[0].board, "commander");
  assert.equal(marked.cards[0].name, "Krenko, Mob Boss");
  assert.equal(marked.mainCount, 100);
});

test("las listas de torneo no aceptan una sección o marcador Commander", () => {
  const headed = parseDeckList("// Commander\n1 Krenko, Mob Boss\n\nDeck\n99 Mountain");
  assert.equal(headed.invalidLines.length, 1);
  const marked = parseDeckList("1 Krenko, Mob Boss *CMDR*\n99 Mountain");
  assert.equal(marked.invalidLines.length, 1);
  assert.equal(marked.cards.some(card => card.board === "commander"), false);
});

test("Commander no confunde las categorías del sideboard con cartas del mazo", () => {
  const result = parseDeckList("// Commander (1)\n1 Krenko, Mob Boss\n// Mainboard (99)\n99 Mountain\n// Sideboard (1)\n// Instants (1)\n1 Lightning Bolt", true);
  assert.equal(result.mainCount, 100);
  assert.equal(result.sideboardCount, 1);
});
