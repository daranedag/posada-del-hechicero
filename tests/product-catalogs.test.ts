import assert from "node:assert/strict";
import test from "node:test";
import { accessoryCatalogLinks, adminCatalogHref, productCatalogKeys, productCatalogs, stockAvailability } from "../lib/board-games";
import { parseCsv, validateCatalogImport, importHeaders } from "../lib/catalog-import";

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
