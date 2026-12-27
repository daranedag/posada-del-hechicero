import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePosFilter, posFilterQuery, posRangePreset, posSaleSchema, searchPosCatalog, summarizePosSales, toCsv, type PosCatalogItem, type PosSale } from "../lib/pos";

const item = (over: Partial<PosCatalogItem>): PosCatalogItem => ({ type: "product", id: crypto.randomUUID(), name: "X", detail: "", barcode: null, price: 1000, stock: 1, reserved: 0, published: true, ...over });

test("búsqueda de caja: código exacto primero, luego palabras sin tildes", () => {
  const catalog = [item({ name: "Catán", barcode: "8435407620001" }), item({ name: "Catan Expansión Navegantes" }), item({ name: "Dados", stock: 0 })];
  assert.deepEqual(searchPosCatalog(catalog, " 8435407620001 ").map(i => i.name), ["Catán"]);
  assert.deepEqual(searchPosCatalog(catalog, "catan").map(i => i.name), ["Catán", "Catan Expansión Navegantes"]);
  assert.deepEqual(searchPosCatalog(catalog, "expansion nave").map(i => i.name), ["Catan Expansión Navegantes"]);
  assert.deepEqual(searchPosCatalog(catalog, ""), []);
});

test("tramos rápidos en hora de Chile", () => {
  assert.deepEqual(posRangePreset("hoy", "2026-12-26"), { from: "2026-12-26", to: "2026-12-26" });
  assert.deepEqual(posRangePreset("semana", "2026-12-26"), { from: "2026-12-21", to: "2026-12-26" });
  assert.deepEqual(posRangePreset("mes-anterior", "2027-01-10"), { from: "2026-12-01", to: "2026-12-31" });
  assert.deepEqual(posRangePreset("30-dias", "2026-12-26"), { from: "2026-11-27", to: "2026-12-26" });
  assert.equal(posRangePreset("otro"), null);
});

test("filtros del historial: valida, ordena fechas y vuelve a la URL", () => {
  const filter = parsePosFilter({ desde: "2026-12-20", hasta: "2026-12-01", "hora-desde": "25:00", "hora-hasta": "18:30", pago: "cheque", buscar: "  sleeves " }, "2026-12-26");
  assert.equal(filter.preset, "personalizado");
  assert.deepEqual([filter.from, filter.to, filter.hourFrom, filter.hourTo, filter.payment, filter.query], ["2026-12-01", "2026-12-20", "", "18:30", "", "sleeves"]);
  assert.equal(parsePosFilter({ desde: "nada" }, "2026-12-26").preset, "hoy");
  assert.equal(parsePosFilter({ desde: "2020-01-01", hasta: "2026-12-26" }, "2026-12-26").from, "2025-11-21");
  assert.equal(parsePosFilter(Object.fromEntries(new URLSearchParams(posFilterQuery(filter))), "2026-12-26").to, "2026-12-20");
});

test("resumen: anuladas no suman, serie por día y productos agrupados", () => {
  const sale = (over: Partial<PosSale>): PosSale => ({ id: crypto.randomUUID(), number: 1, created_at: "2026-12-20T15:00:00Z", seller_name: "", items: [], subtotal_clp: 0, discount_clp: 0, total_clp: 0, payment_method: "efectivo", channel: "tienda", receipt_number: "", note: "", status: "completed", voided_at: null, void_reason: "", ...over });
  const id = crypto.randomUUID();
  const sales = [
    sale({ items: [{ type: "product", id, name: "Sleeves", quantity: 2, unit_price_clp: 5000, stock_taken: 2 }], subtotal_clp: 10000, discount_clp: 1000, total_clp: 9000 }),
    sale({ created_at: "2026-12-21T02:30:00Z", payment_method: "debito", items: [{ type: "product", id, name: "Sleeves", quantity: 1, unit_price_clp: 5000, stock_taken: 1 }], subtotal_clp: 5000, total_clp: 5000 }),
    sale({ status: "voided", voided_at: "2026-12-20T16:00:00Z", total_clp: 7000 }),
  ];
  const both = summarizePosSales([...sales, sale({ channel: "online", payment_method: "mercadopago", total_clp: 20000 })], "2026-12-19", "2026-12-21");
  assert.deepEqual([both.total, both.channels.tienda.total, both.channels.online.total], [34000, 14000, 20000]);
  assert.equal(parsePosFilter({ canal: "online" }).channel, "online");
  assert.equal(parsePosFilter({ canal: "otro" }).channel, "");
  const summary = summarizePosSales(sales, "2026-12-19", "2026-12-21");
  assert.equal(summary.bucket, "dia");
  assert.deepEqual([summary.total, summary.count, summary.average, summary.units, summary.discounts, summary.voidedCount], [14000, 2, 7000, 3, 1000, 1]);
  // 02:30 UTC del 21 es el 20 en la noche en Chile.
  assert.deepEqual(summary.series.map(p => [p.key, p.total]), [["2026-12-19", 0], ["2026-12-20", 14000], ["2026-12-21", 0]]);
  assert.deepEqual(summary.products.map(p => [p.name, p.units, p.total]), [["Sleeves", 3, 15000]]);
  assert.equal(summarizePosSales(sales, "2026-01-01", "2026-12-31").series.length, 12);
});

test("esquema de venta y CSV", () => {
  assert.equal(posSaleSchema.safeParse({ lines: [], payment: "efectivo", receipt: "", discount: 0, note: "", allowShort: false, requestId: crypto.randomUUID(), total: 1200 }).success, false);
  assert.equal(posSaleSchema.safeParse({ lines: [{ type: "free", name: "Bebida", quantity: 1, unitPrice: 1200 }], payment: "efectivo", receipt: "", discount: 0, note: "", allowShort: false, requestId: crypto.randomUUID(), total: 1200 }).success, true);
  assert.equal(toCsv([["=HYPERLINK(1)", "a;b"]]), "\uFEFF'=HYPERLINK(1);\"a;b\"");
});
