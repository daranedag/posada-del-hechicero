import assert from "node:assert/strict";
import { test } from "node:test";
import { creditMovementSchema, searchCredit } from "../lib/credit";
import { posSaleSchema, summarizePosSales, type PosCatalogItem, type PosSale } from "../lib/pos";
import { parseRestock, restockCost, restockList, restockText, soldUnits } from "../lib/restock";
import { duePeriods, previousPeriod, salesReportEmail, unsoldProducts } from "../lib/sales-report";

const item = (id: string, stock: number | null, extra: Partial<PosCatalogItem> = {}): PosCatalogItem => ({ type: "product", id, name: id, detail: "Accesorio", barcode: null, price: 1000, stock, reserved: 0, published: true, ...extra });
const sale = (id: string, quantity: number, status: PosSale["status"] = "completed"): PosSale => ({ id: `v-${id}`, number: 1, created_at: "2026-12-29T20:00:00Z", seller_name: "", items: [{ type: "product", id, name: id, quantity, unit_price_clp: 1000, stock_taken: quantity }],
  subtotal_clp: 1000 * quantity, discount_clp: 0, total_clp: 1000 * quantity, payment_method: "saldo", channel: "tienda", receipt_number: "", note: "", status, voided_at: null, void_reason: "" });

test("reposición: repone lo vendido o el mínimo, sin inventar demanda", () => {
  const sold = soldUnits([sale("bebida", 5), sale("bebida", 3), sale("juego", 1), sale("anulada", 9, "voided")]);
  assert.deepEqual([...sold], [["bebida", 8], ["juego", 1]]);
  const lines = restockList([item("bebida", 2), item("juego", 0), item("anulada", 0), item("agua", 1, { minStock: 6 }), item("sobra", 50), item("sin-cargar", null), item("carta", 0, { type: "pokemon-single" })], sold, new Map([["bebida", 800]]));
  assert.deepEqual(lines.map(line => [line.id, line.suggested]), [["bebida", 6], ["juego", 1], ["agua", 5]]);
  assert.deepEqual(restockCost(lines), { total: 4800, missing: 2 });
  assert.equal(restockText(lines), "6 × bebida\n1 × juego\n5 × agua");
  assert.deepEqual(parseRestock({ dias: "999" }), { days: "30", group: "" });
});

test("resúmenes: lunes la semana anterior y día 1 el mes anterior", () => {
  assert.deepEqual(duePeriods("2026-12-30"), []);
  assert.deepEqual(duePeriods("2027-01-04"), [{ kind: "semanal", from: "2026-12-28", to: "2027-01-03" }]);
  assert.deepEqual(duePeriods("2027-01-01"), [{ kind: "mensual", from: "2026-12-01", to: "2026-12-31" }]);
  assert.equal(duePeriods("2027-02-01").length, 2);
  assert.deepEqual(previousPeriod({ kind: "mensual", from: "2027-01-01", to: "2027-01-31" }), { from: "2026-12-01", to: "2026-12-31" });
  assert.deepEqual(previousPeriod({ kind: "semanal", from: "2026-12-28", to: "2027-01-03" }), { from: "2026-12-21", to: "2026-12-27" });
});

test("correo del resumen: compara, muestra ganancia y escapa los nombres", () => {
  const summary = summarizePosSales([sale("<b>x", 3)], "2026-12-28", "2027-01-03"), margin = { revenue: 3000, cost: 1500, profit: 1500, unknown: 0, products: new Map() };
  const base = { period: { kind: "semanal" as const, from: "2026-12-28", to: "2027-01-03" }, summary, margin, unsold: unsoldProducts([item("quieto", 2), item("<b>x", 2)], new Map([["<b>x", 3]])), restock: 1 };
  const email = salesReportEmail({ ...base, previousTotal: 2000 });
  assert.match(email.subject, /\$3\.000 vendidos \(\+50 %\)/);
  for (const part of ["50 % más que la semana anterior", "Saldo a favor", "3 × &lt;b&gt;x", "2 × quieto", "$1.500 · 50 %", "1 producto"]) assert.ok(email.html.includes(part), part);
  assert.ok(!email.html.includes("<b>x"));
  assert.match(salesReportEmail({ ...base, previousTotal: null }).html, /Sin comparación/);
});

test("crédito: búsqueda sin tildes y ajuste con motivo", () => {
  assert.equal(searchCredit([{ name: "José Pérez" }, { name: "Ana" }], "perez jose").length, 1);
  const base = { movementId: crypto.randomUUID(), customerId: crypto.randomUUID(), amount: "5000" };
  assert.ok(creditMovementSchema.safeParse({ ...base, kind: "carga", note: "" }).success);
  assert.ok(!creditMovementSchema.safeParse({ ...base, kind: "ajuste", note: "" }).success);
  assert.ok(!creditMovementSchema.safeParse({ ...base, kind: "carga", note: "", amount: "-5" }).success);
  assert.ok(posSaleSchema.safeParse({ lines: [{ type: "free", name: "x", quantity: 1, unitPrice: 1 }], payment: "saldo", creditCustomer: crypto.randomUUID(), receipt: "", discount: 0, note: "", allowShort: false, requestId: crypto.randomUUID(), total: 1 }).success);
});
