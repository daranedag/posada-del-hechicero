import assert from "node:assert/strict";
import test from "node:test";
import { accessoryCatalogLinks, adminCatalogHref, productCatalogKeys, productCatalogs, stockAvailability, purchaseAvailability } from "../lib/board-games";

test("la disponibilidad pública exige stock y precio para comprar", () => {
  assert.equal(purchaseAvailability("disponible", null, 5000), "consultar");
  assert.equal(purchaseAvailability("disponible", 2, null), "consultar");
  assert.equal(purchaseAvailability("disponible", 2, 0), "consultar");
  assert.equal(purchaseAvailability("disponible", 0, 5000), "agotado");
  assert.equal(purchaseAvailability("agotado", 2, 5000), "disponible");
  assert.equal(purchaseAvailability("preventa", 2, 5000), "preventa");
});
import { parseCsv, validateCatalogImport, importHeaders } from "../lib/catalog-import";
import { adminCatalogPageSize, catalogAdminHref, parseAdminCatalogFilters } from "../lib/admin-catalog-filters";
import { orderGroups, orderAdminHref, orderPageSize, parseOrderFilter } from "../lib/admin-order-filters";

test("el inventario administrativo limita los resultados y conserva búsqueda y página al editar", () => {
  assert.equal(adminCatalogPageSize, 12);
  assert.deepEqual(parseAdminCatalogFilters({ q: "  Pokémon  ", pagina: "2" }), { query: "Pokémon", page: 2 });
  for (const pagina of [undefined, "0", "-1", "1.5", "1000000", ["2"]]) {
    assert.equal(parseAdminCatalogFilters({ pagina }).page, 1);
  }
  assert.equal(catalogAdminHref("pokemon", "Pikachu & Eevee", 2, "new"), "/admin/juegos-de-mesa?catalogo=pokemon&q=Pikachu+%26+Eevee&pagina=2&nuevo=1");
  assert.equal(catalogAdminHref("magic", "box", 3, "123"), "/admin/juegos-de-mesa?catalogo=magic&q=box&pagina=3&editar=123");
});

test("pedidos muestra cuatro grupos, conserva filtros específicos y prioriza la gestión", () => {
  assert.deepEqual(orderGroups.map(group => group.id), ["por-atender", "seguimiento", "cerrados", "todos"]);
  assert.equal(parseOrderFilter(undefined), "por-atender");
  assert.equal(parseOrderFilter("invalid"), "por-atender");
  assert.equal(parseOrderFilter(undefined, true), "todos");
  assert.equal(parseOrderFilter("paid"), "paid");
  assert.equal(parseOrderFilter("entregados"), "entregados");
  assert.equal(orderAdminHref("cerrados", 3), "/admin/pedidos?filtro=cerrados&pagina=3");
  assert.equal(orderPageSize, 15);
});

test("los accesorios TCG conservan la categoría existente y los de imprimantes tienen una categoría independiente", () => {
  assert.equal(productCatalogs.accesorios.category, "accessory");
  assert.equal(productCatalogs.imprimantes.category, "printer-accessory");
  assert.equal(productCatalogs.accesorios.gameSystem, null);
  assert.equal(productCatalogs.imprimantes.gameSystem, null);
  assert.ok(productCatalogKeys.includes("accesorios"));
  assert.ok(productCatalogKeys.includes("imprimantes"));
  assert.equal(adminCatalogHref("accesorios"), "/admin/juegos-de-mesa?catalogo=accesorios");
  assert.equal(adminCatalogHref("imprimantes"), "/admin/juegos-de-mesa?catalogo=imprimantes");
});

test("cada catálogo tiene una ruta pública distinta y los enlaces de accesorios apuntan a su sección", () => {
  const hrefs = productCatalogKeys.map(key => productCatalogs[key].href);
  assert.equal(new Set(hrefs).size, hrefs.length);
  assert.deepEqual(accessoryCatalogLinks, [
    { label: "Imprimantes", href: "/accesorios/imprimantes" },
    { label: "TCG", href: "/accesorios/tcg" },
  ]);
});

test("stock real determina el estado disponible/agotado sin inventar cantidades ni cambiar preventas", () => {
  assert.equal(stockAvailability("disponible", 0), "agotado");
  assert.equal(stockAvailability("agotado", 2), "disponible");
  assert.equal(stockAvailability("disponible", null), "disponible");
  assert.equal(stockAvailability("preventa", 0), "preventa");
  assert.equal(stockAvailability("por_encargo", 0), "por_encargo");
});

test("CSV chileno interpreta UTF-8, campos con comillas, separador y saltos de línea", () => {
  assert.deepEqual(parseCsv('\uFEFFnombre;descripcion;stock\r\n"Caja; Pokémon";"Una ""caja""\nbonita";0\r\n'), [["nombre", "descripcion", "stock"], ["Caja; Pokémon", 'Una "caja"\nbonita', "0"]]);
  assert.deepEqual(parseCsv('nombre,descripcion\nCarta,"hola, mundo"'), [["nombre", "descripcion"], ["Carta", "hola, mundo"]]);
  assert.throws(() => parseCsv('nombre;descripcion\nCarta;"sin cerrar'));
});

test("valida filas de catálogo y normaliza estado, cantidades y catálogos", () => {
  const preview = validateCatalogImport([importHeaders,
    ["Caja", "caja sellada", "15000", "0", "Disponible", "Pokémon", "", "", ""],
    ["Juego", "juego familiar", "", "3", "agotado", "juegos-de-mesa", "2-4", "30 min", "8"],
    ["Fundas", "fundas", "5000", "", "", "", "", "", ""],
  ], "accesorios");
  assert.deepEqual(preview.errors, []);
  assert.equal(preview.products[0].availability, "agotado");
  assert.equal(preview.products[0].catalog, "pokemon");
  assert.equal(preview.products[1].availability, "disponible");
  assert.equal(preview.products[1].recommended_age, 8);
  assert.equal(preview.products[2].catalog, "accesorios");
  assert.equal(preview.products[2].stock, null);
});

test("filas inválidas identifican su número, incluyendo stock negativo y catálogo desconocido", () => {
  const preview = validateCatalogImport([["nombre", "descripcion", "stock", "catalogo"], ["Caja", "caja", "-1", "magic"], ["Cartas", "cartas", "1", "inventado"], ["Juego", "juego", "2", "juegos-de-mesa"]], "magic");
  assert.equal(preview.products.length, 0);
  assert.equal(preview.errors.length, 3);
  assert.match(preview.errors[0], /Fila 2/);
  assert.match(preview.errors[1], /Fila 3/);
  assert.match(preview.errors[2], /Fila 4/);
});
