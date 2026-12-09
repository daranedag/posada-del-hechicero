import assert from "node:assert/strict";
import test from "node:test";
import { evaluateDeckRules } from "../lib/mtg/deck-rules.ts";
import { parseDeckList } from "../lib/mtg/deck-parser.ts";
import type { ParsedDeckCard } from "../lib/mtg/deck-parser.ts";
import type { ScryfallCard } from "../lib/mtg/scryfall.ts";

const pioneer = { code: "pioneer", label: "Pioneer", scryfall_key: "pioneer", min_main_cards: 60, max_sideboard_cards: 15, max_copies: 4 };

function card(name: string, options: Partial<ScryfallCard> = {}): ScryfallCard {
  return {
    id: `${name}-id`, oracle_id: `${name}-oracle`, name, set: "tst", collector_number: "1", type_line: "Instant", oracle_text: "", legalities: { pioneer: "legal" }, ...options,
  };
}

function parsed(cards: ParsedDeckCard[]) {
  return {
    cards,
    invalidLines: [],
    cardLines: cards.map((item, index) => ({ lineNumber: index + 1, name: item.name })),
    mainCount: cards.filter((item) => item.board === "main").reduce((sum, item) => sum + item.quantity, 0),
    sideboardCount: cards.filter((item) => item.board === "sideboard").reduce((sum, item) => sum + item.quantity, 0),
  };
}

test("acepta tierras básicas sin límite de copias", () => {
  const forest = card("Forest", { type_line: "Basic Land — Forest" });
  const mountain = card("Mountain", { type_line: "Basic Land — Mountain" });
  const result = evaluateDeckRules(
    parsed([{ board: "main", quantity: 60, name: "Forest" }, { board: "sideboard", quantity: 15, name: "Mountain" }]),
    pioneer,
    new Map([["forest", forest], ["mountain", mountain]]),
  );
  assert.equal(result.valid, true);
  assert.equal(result.mainCount, 60);
  assert.equal(result.sideboardCount, 15);
});

test("rechaza cartas prohibidas y exceso de copias entre main y sideboard", () => {
  const forest = card("Forest", { type_line: "Basic Land — Forest" });
  const opt = card("Opt");
  const banned = card("Field of the Dead", { type_line: "Land", legalities: { pioneer: "banned" } });
  const result = evaluateDeckRules(
    parsed([{ board: "main", quantity: 56, name: "Forest" }, { board: "main", quantity: 4, name: "Opt" }, { board: "sideboard", quantity: 1, name: "Opt" }, { board: "sideboard", quantity: 1, name: "Field of the Dead" }]),
    pioneer,
    new Map([["forest", forest], ["opt", opt], ["field of the dead", banned]]),
  );
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.includes("prohibida")));
  assert.ok(result.errors.some((error) => error.includes("5 copias")));
});

test("respeta excepciones de cantidad declaradas por la carta", () => {
  const mountain = card("Mountain", { type_line: "Basic Land — Mountain" });
  const dwarves = card("Seven Dwarves", { type_line: "Creature — Dwarf", oracle_text: "A deck can have up to seven cards named Seven Dwarves." });
  const result = evaluateDeckRules(
    parsed([{ board: "main", quantity: 53, name: "Mountain" }, { board: "main", quantity: 7, name: "Seven Dwarves" }]),
    pioneer,
    new Map([["mountain", mountain], ["seven dwarves", dwarves]]),
  );
  assert.equal(result.valid, true);
});

test("suma las copias escritas en inglés y español usando el mismo oracle_id", () => {
  const forest = card("Forest", { type_line: "Basic Land — Forest" });
  const bolt = card("Lightning Bolt");
  const result = evaluateDeckRules(
    parsed([
      { board: "main", quantity: 55, name: "Forest" },
      { board: "main", quantity: 3, name: "Lightning Bolt" },
      { board: "main", quantity: 2, name: "Relámpago" },
    ]),
    pioneer,
    new Map([
      ["forest", forest],
      ["lightning bolt", bolt],
      ["relampago", bolt],
    ]),
  );

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.includes("Lightning Bolt: 5 copias")));
  assert.deepEqual(result.cards.map((item) => [item.card_name, item.quantity]), [["Forest", 55], ["Lightning Bolt", 5]]);
});

test("informa el nombre y las líneas de las cartas no encontradas", () => {
  const deck = parsed([
    { board: "main", quantity: 56, name: "Forest" },
    { board: "main", quantity: 4, name: "Carta Inventada" },
  ]);
  deck.cardLines.push({ lineNumber: 8, name: "Carta Inventada" });

  const result = evaluateDeckRules(deck, pioneer, new Map(), ["Carta Inventada"]);

  assert.deepEqual(result.notFoundCards, [{ name: "Carta Inventada", lineNumbers: [2, 8] }]);
});

test("rechaza una lista con 60 cartas legales si otra línea no se puede validar", () => {
  const forest = card("Forest", { type_line: "Basic Land — Forest" });
  const result = evaluateDeckRules(parseDeckList("Deck\n60 Forest\nCarta sin cantidad"), pioneer, new Map([["forest", forest]]));
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => /línea 3/.test(error)));
});

test("agrupa nombres ingleses y españoles en una sola fila por carta y zona para Neon", () => {
  const forest = card("Forest", { type_line: "Basic Land — Forest" });
  const opt = card("Opt");
  const result = evaluateDeckRules(
    parseDeckList("Deck\n56 Forest\n2 Opt\n2 Optar\nSideboard\n15 Bosque"),
    pioneer,
    new Map([["forest", forest], ["bosque", forest], ["opt", opt], ["optar", opt]]),
  );
  assert.equal(result.valid, true);
  assert.deepEqual(result.cards.map(c => [c.board, c.card_name, c.quantity]), [
    ["main", "Forest", 56], ["main", "Opt", 4], ["sideboard", "Forest", 15],
  ]);
});

const commander = { code: "commander", label: "Commander", scryfall_key: "commander", min_main_cards: 100, max_sideboard_cards: 0, max_copies: 1 };
const cmdCard = (name: string, options: Partial<ScryfallCard> = {}) =>
  card(name, { legalities: { commander: "legal" }, color_identity: [], ...options });
const krenko = cmdCard("Krenko, Mob Boss", { type_line: "Legendary Creature — Goblin Warrior", color_identity: ["R"] });
const mountain = cmdCard("Mountain", { type_line: "Basic Land — Mountain", color_identity: ["R"] });
const bolt = cmdCard("Lightning Bolt", { color_identity: ["R"] });
const island = cmdCard("Island", { type_line: "Basic Land — Island", color_identity: ["U"] });
const snow = cmdCard("Snow-Covered Mountain", { type_line: "Basic Snow Land — Mountain", color_identity: ["R"] });

function commanderResult(raw: string, extra: ScryfallCard[] = []) {
  const indexed = new Map([...extra, krenko, mountain, bolt, island, snow].map(card => [card.name.toLowerCase(), card]));
  return evaluateDeckRules(parseDeckList(raw, true), commander, indexed);
}

test("Commander valida exactamente 100 cartas, contando el comandante y permitiendo tierras básicas nevadas", () => {
  const result = commanderResult("Commander\n1 Krenko, Mob Boss\nDeck\n49 Mountain\n49 Snow-Covered Mountain\n1 Lightning Bolt");
  assert.equal(result.valid, true);
  assert.equal(result.mainCount, 100);
  assert.equal(result.cards[0].board, "commander");
  for (const quantity of [98,100]) {
    assert.ok(commanderResult(`Commander\n1 Krenko, Mob Boss\nDeck\n${quantity} Mountain`).errors.some(error => error.includes("exactamente 100")));
  }
  assert.equal(commanderResult("Deck\n100 Mountain").valid, false);
});

test("Commander rechaza copias repetidas, identidad de color ajena, sideboard y cartas prohibidas", () => {
  const banned = cmdCard("Mana Crypt", { legalities: { commander: "banned" } });
  const result = commanderResult("Commander\n1 Krenko, Mob Boss\nDeck\n94 Mountain\n2 Lightning Bolt\n1 Krenko, Mob Boss\n1 Island\n1 Mana Crypt\nSideboard\n1 Mountain", [banned]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("Lightning Bolt: 2 copias")));
  assert.ok(result.errors.some(error => error.includes("Krenko, Mob Boss: 2 copias")));
  assert.ok(result.errors.some(error => error.includes("Island") && error.includes("identidad de color")));
  assert.ok(result.errors.some(error => error.includes("sideboard")));
  assert.ok(result.errors.some(error => error.includes("Mana Crypt") && error.includes("prohibida")));
});

test("Commander admite parejas Partner con identidad combinada y rechaza parejas incompatibles", () => {
  const first = cmdCard("Partner red", { type_line: "Legendary Creature — Goblin", color_identity: ["R"], keywords: ["Partner"] });
  const second = cmdCard("Partner blue", { type_line: "Legendary Creature — Wizard", color_identity: ["U"], oracle_text: "Partner (You can have two commanders if both have partner.)" });
  assert.equal(commanderResult("Commander\n1 Partner red\n1 Partner blue\nDeck\n49 Mountain\n49 Island", [first,second]).valid,true);
  const invalid = commanderResult("Commander\n1 Krenko, Mob Boss\n1 Partner blue\nDeck\n49 Mountain\n49 Island", [second]);
  assert.ok(invalid.errors.some(error => error.includes("pareja de comandantes")));
  assert.ok(commanderResult("Commander\n1 Lightning Bolt\nDeck\n99 Mountain").errors.some(error => error.includes("no puede ser tu comandante")));
});

test("Commander admite Partner with, Background y comandantes especiales", () => {
  const creature = (name: string, oracle_text: string) => cmdCard(name, { type_line: "Legendary Creature — Human", oracle_text, color_identity: ["R"] });
  const alpha = creature("Alpha", "Partner with Beta (When this creature enters, target player may search.)");
  const beta = creature("Beta", "Partner with Alpha (When this creature enters, target player may search.)");
  const background = cmdCard("Background", { type_line: "Legendary Enchantment — Background", color_identity: ["U"] });
  const chooser = creature("Chooser", "Choose a Background (You can have a Background as a second commander.)");
  const vehicle = cmdCard("Vehicle", { type_line: "Legendary Artifact — Vehicle", power: "4", toughness: "4", color_identity: ["R"] });
  const walker = cmdCard("Walker", { type_line: "Legendary Planeswalker — Test", oracle_text: "Walker can be your commander.", color_identity: ["R"] });
  assert.equal(commanderResult("Commander\n1 Alpha\n1 Beta\nDeck\n98 Mountain", [alpha,beta]).valid,true);
  assert.equal(commanderResult("Commander\n1 Chooser\n1 Background\nDeck\n49 Mountain\n49 Island", [chooser,background]).valid,true);
  assert.equal(commanderResult("Commander\n1 Vehicle\nDeck\n99 Mountain", [vehicle]).valid,true);
  assert.equal(commanderResult("Commander\n1 Walker\nDeck\n99 Mountain", [walker]).valid,true);
});
