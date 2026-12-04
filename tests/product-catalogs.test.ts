import assert from "node:assert/strict";
import test from "node:test";
import { accessoryCatalogLinks, adminCatalogHref, productCatalogKeys, productCatalogs } from "../lib/board-games";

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
