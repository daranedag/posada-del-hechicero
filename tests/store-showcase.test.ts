import assert from "node:assert/strict";
import test from "node:test";
import type { BoardGame } from "../lib/board-games";
import type { PokemonSingle } from "../lib/pokemon-singles";
import { filterBoardGames } from "../lib/board-games";
import { addConsultItem, consultMessage, createConsultCartStorage, parseConsultItems } from "../lib/consult-cart";
import { catalogForProduct, categoryTiles, formatClp, groupShowcaseProducts, matchesQuery, productHref, productIdFromParam, preorderGroups, productSearchItems, recentBatch, productShelfItems, searchWords, singleShelfItem, singleShelfItems, slugify, type ShowcaseRow } from "../lib/store-showcase";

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
  assert.equal(items[1].href, productHref({ id: "d", name: "Juego d" }));
});

test("la vitrina alterna catálogos y respeta el límite", () => {
  const items = productShelfItems({ magic: [game("a"), game("b"), game("c")], pokemon: [game("d")] }, 3);
  assert.deepEqual(items.map(item => item.id), ["magic-a", "pokemon-d", "magic-b"]);
});

test("la consulta agrupada conserva el orden, la portada, los catálogos y los productos recién agregados", () => {
  const row = (id: string, category: string, game_system: string | null, image_url: string | null): ShowcaseRow => ({
    id, name: `Producto ${id}`, category, game_system, image_url, price_clp: 9000, stock: 1, availability: "disponible",
  });
  const catalogs = groupShowcaseProducts([
    row("a", "tcg", "magic", null), row("b", "board-game", null, "https://example.com/b.jpg"),
    row("c", "tcg", "pokemon", "https://example.com/c.jpg"), row("d", "tcg", "magic", "https://example.com/d.jpg"),
    row("e", "printer-accessory", null, "https://example.com/e.jpg"), row("other", "tcg", "other", null),
  ], new Set(["d"]));
  assert.deepEqual(catalogs.magic.map(product => product.id), ["a", "d"]);
  assert.deepEqual(catalogs.magic[0].images, []);
  assert.equal(catalogs.magic[1].recent, true);
  assert.deepEqual(catalogs.accesorios, []);
  assert.equal(catalogs.imprimantes[0].id, "e");
  const tile = categoryTiles(catalogs, []).find(item => item.key === "magic");
  assert.equal(tile?.count, 2);
  assert.equal(tile?.image, "https://example.com/d.jpg");
  assert.equal(productShelfItems(catalogs)[0].id, "magic-d");
});

test("los singles destacados solo incluyen cartas con stock y foto", () => {
  const items = singleShelfItems([card("1"), card("2", { stock: 0 }), card("3", { image_url: null })]);
  assert.deepEqual(items.map(item => item.id), ["pokemon-single-1"]);
  assert.equal(items[0].href, "/singles/pokemon/1");
  assert.equal(items[0].detail, "Set · #12");
});

test("las categorías usan la primera foto disponible de cada catálogo", () => {
  const tiles = categoryTiles({ "juegos-de-mesa": [game("x", { images: [] }), game("y")] }, []);
  assert.equal(tiles[0].image, "https://ik.imagekit.io/y.jpg");
  assert.equal(tiles[0].count, 2);
  assert.ok(tiles.find(tile => tile.key === "singles-magic")?.external);
});

const uuid = "3f2b8c1e-9a4d-4e2f-8b1a-0c9d8e7f6a5b";

test("las URL de producto son legibles y se resuelven por el UUID", () => {
  assert.equal(slugify("Catán: Ampliación 5-6 Jugadores!"), "catan-ampliacion-5-6-jugadores");
  const href = productHref({ id: uuid, name: "Pokémon Combina y Combate" });
  assert.equal(href, `/producto/pokemon-combina-y-combate-${uuid}`);
  assert.equal(productIdFromParam(href.replace("/producto/", "")), uuid);
  assert.equal(productIdFromParam("sin-id"), null);
  assert.equal(productHref({ id: uuid, name: "¡¡!!" }), `/producto/${uuid}`);
});

test("cada producto se asocia a su catálogo", () => {
  assert.equal(catalogForProduct("tcg", "magic"), "magic");
  assert.equal(catalogForProduct("board-game", null), "juegos-de-mesa");
  assert.equal(catalogForProduct("printer-accessory", null), "imprimantes");
  assert.equal(catalogForProduct("tcg", "mitos-y-leyendas"), null);
});

test("la búsqueda ignora tildes y mayúsculas y exige todas las palabras", () => {
  assert.ok(matchesQuery("Pokémon Combina y Combate", searchWords("combate POKEMON")));
  assert.ok(!matchesQuery("Pokémon Combina y Combate", searchWords("pokemon catan")));
  assert.ok(!matchesQuery("Catan", searchWords("   ")));
  const results = productSearchItems({ "juegos-de-mesa": [game("a", { name: "Catán", images: [] }), game("b", { name: "Carcassonne" })] }, searchWords("catan"));
  assert.deepEqual(results.map(item => item.name), ["Catán"]);
  assert.equal(results[0].image, null);
});

test("la búsqueda devuelve todas las coincidencias para paginar y admite cartas sin foto", () => {
  const games = Array.from({ length: 65 }, (_, index) => game(String(index + 1)));
  const results = productSearchItems({ "juegos-de-mesa": games }, searchWords("juegos de mesa"));
  assert.equal(results.length, 65);
  assert.equal(results.at(-1)?.id, "juegos-de-mesa-65");
  const result = singleShelfItem(card("1", { name: "Energía Agua Básica", image_url: null }));
  assert.equal(result.name, "Energía Agua Básica");
  assert.equal(result.image, null);
});

test("la lista de consulta no duplica productos y arma el mensaje", () => {
  const item = { id: "1", name: "Catan", kind: "Juegos de mesa", price: "$36.000" };
  const items = addConsultItem(addConsultItem([], item), item);
  assert.equal(items.length, 1);
  assert.match(consultMessage(items), /• Catan \(Juegos de mesa, \$36\.000\)/);
  assert.deepEqual(parseConsultItems("no es json"), []);
  assert.deepEqual(parseConsultItems(JSON.stringify([{ id: 1 }, item])), [item]);
});

test("la lista de consulta mantiene y permite editar selecciones cuando localStorage falla", () => {
  const item = { id: "1", name: "Catan", kind: "Juegos de mesa", price: null };
  const blocked = () => { throw new Error("Storage unavailable"); };

  for (const load of [blocked, () => "[]"]) {
    const storage = createConsultCartStorage(load, blocked);
    storage.update(items => addConsultItem(items, item));
    assert.deepEqual(storage.read(), [item]);
    assert.strictEqual(storage.read(), storage.read());
    storage.update(() => []);
    assert.deepEqual(storage.read(), []);
  }
});

test("las preventas se agrupan por catálogo y excluyen otros estados", () => {
  const groups = preorderGroups({
    pokemon: [game("p", { availability: "preventa" }), game("q")],
    magic: [game("m", { availability: "preventa", stock: 0 })],
    "juegos-de-mesa": [game("j")],
  });
  assert.deepEqual(groups.map(group => [group.catalog, group.items.map(item => item.name)]), [["magic", ["Juego m"]], ["pokemon", ["Juego p"]]]);
  assert.equal(groups[0].items[0].badge, "Preventa");
});

test("«Recién agregado» marca solo la última tanda y reemplaza a la anterior", () => {
  const since = "2026-12-05T14:20:00Z";
  assert.equal(recentBatch([{ id: "viejo", created_at: "2026-12-01T10:00:00Z" }], since).size, 0);
  const first = recentBatch([
    { id: "a", created_at: "2026-12-06T15:00:00Z" },
    { id: "b", created_at: "2026-12-06T18:30:00Z" },
  ], since);
  assert.deepEqual([...first].sort(), ["a", "b"]);
  const next = recentBatch([
    { id: "a", created_at: "2026-12-06T15:00:00Z" },
    { id: "b", created_at: "2026-12-06T18:30:00Z" },
    { id: "c", created_at: "2026-12-10T12:00:00Z" },
  ], since);
  assert.deepEqual([...next], ["c"]);
});

test("los recién agregados encabezan el orden por defecto y las vitrinas", () => {
  const sorted = filterBoardGames([game("a", { name: "Azul" }), game("z", { name: "Zombicide", recent: true })], { name: "", min: null, max: null, sort: "recent" });
  assert.deepEqual(sorted.map(item => item.name), ["Zombicide", "Azul"]);
  assert.deepEqual(filterBoardGames(sorted, { name: "", min: null, max: null, sort: "name" }).map(item => item.name), ["Azul", "Zombicide"]);
  assert.deepEqual(filterBoardGames(sorted, { name: "", min: null, max: null, sort: "name", recentOnly: true }).map(item => item.name), ["Zombicide"]);
  const shelf = productShelfItems({ magic: [game("x", { availability: "preventa" }), game("y", { recent: true })] });
  assert.deepEqual(shelf.map(item => [item.id, item.recent]), [["magic-y", true], ["magic-x", false]]);
});

test("los agotados quedan al final del catálogo con cualquier orden", () => {
  const games = [game("a", { name: "Azul", stock: 0, price_clp: 1000, recent: true }), game("b", { name: "Bang!", stock: 1, price_clp: 5000 }), game("c", { name: "Catan", stock: 2, price_clp: 3000 }), game("d", { name: "Dixit", availability: "agotado", price_clp: 9000 })];
  const names = (sort: Parameters<typeof filterBoardGames>[1]["sort"]) => filterBoardGames(games, { name: "", min: null, max: null, sort }).map(item => item.name);
  assert.deepEqual(names("recent"), ["Bang!", "Catan", "Azul", "Dixit"]);
  assert.deepEqual(names("name"), ["Bang!", "Catan", "Azul", "Dixit"]);
  assert.deepEqual(names("price-asc"), ["Catan", "Bang!", "Azul", "Dixit"]);
  assert.deepEqual(names("price-desc"), ["Bang!", "Catan", "Dixit", "Azul"]);
});

test("el catálogo y las vitrinas distinguen consulta de compra online", () => {
  const games = [game("ready", { stock: 2 }), game("unknown"), game("sold", { stock: 0 }), game("quote", { stock: 2, price_clp: null })];
  const filtered = filterBoardGames(games, { name: "", min: null, max: null, sort: "name", availability: "disponible" });
  assert.deepEqual(filtered.map(item => item.id), ["ready"]);
  const shelf = productShelfItems({ magic: games });
  assert.equal(shelf.find(item => item.reference.id === "unknown")?.badge, "Consultar");
  assert.equal(shelf.find(item => item.reference.id === "ready")?.purchasable, true);
  assert.equal(singleShelfItem(card("sold", { stock: 0 })).badge, "Agotado");
  assert.equal(singleShelfItem(card("quote", { price_clp: null })).purchasable, false);
});
