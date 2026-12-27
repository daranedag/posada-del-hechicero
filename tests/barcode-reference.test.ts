import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBarcodeReference, suggestProducts } from "../lib/barcode-reference";
import type { PosCatalogItem } from "../lib/pos";

test("lee la exportación de Almacenes Digitales con título, códigos inválidos y repetidos", () => {
  const { items, skipped } = parseBarcodeReference([["Inventario completo"], ["Código de Barra", "Nombre", "Formato Venta", "Precio de Compra", "Precio de Venta", "Stock"],
    ["111111111", " JDM  CATAN ", "Unidad", "1", "44990", "3"], ["", "JDM TAKENOKO", "", "", "1000", "1"], [], ["222222222", "SIN PRECIO", "Unidad", "", "0", "-2"], ["111111111", "JDM CATAN PLUS", "", "", "45990", ""]]);
  assert.equal(skipped, 1);
  assert.deepEqual(items, [{ barcode: "111111111", name: "JDM CATAN PLUS", price: 45990 }, { barcode: "222222222", name: "SIN PRECIO", price: null }]);
  assert.throws(() => parseBarcodeReference([["Nombre", "Precio"]]), /Código de Barra/);
});

test("propone el producto de la web aunque el nombre antiguo sea distinto", () => {
  const catalog = ["Carcassonne", "Código Secreto: Imágenes", "Código Secreto", "Pandemic", "Dixit"].map((name): PosCatalogItem =>
    ({ type: "product", id: name, name, detail: "", barcode: null, price: 1, stock: 1, reserved: 0, published: true }));
  assert.deepEqual(suggestProducts(catalog, "JDM CARCASSONNE BASICO").map(item => item.name), ["Carcassonne"]);
  assert.equal(suggestProducts(catalog, "JUEGO DE MESA - CODIGO SECRETO (BASE)")[0].name, "Código Secreto");
  assert.deepEqual(suggestProducts(catalog, "PAPAS FRITAS KRYZPO"), []);
  assert.deepEqual(suggestProducts(catalog, "JUEGO DE MESA"), []);
});
