import assert from "node:assert/strict";
import { test } from "node:test";
import type { CashSession } from "../lib/cash";
import { cashReportEmail } from "../lib/cash-email";
import { code128, code128Svg } from "../lib/code128";
import { internalBarcode, labelsHtml } from "../lib/labels";
import { costAt, marginPercent, summarizeMargin, type CostHistory } from "../lib/margin";
import { barcodePattern, type PosSale } from "../lib/pos";

const history: CostHistory = new Map([["a", [{ from: "2026-12-10T12:00:00Z", cost: 600 }, { from: "2026-12-20T12:00:00Z", cost: 700 }]], ["b", [{ from: "2026-12-10T12:00:00Z", cost: null }]]]);
const line = (id: string | null, price: number, quantity = 1) => ({ type: id ? "product" as const : "free" as const, id, name: id ?? "Bebida", quantity, unit_price_clp: price, stock_taken: 0 });
const sale = (created_at: string, items: PosSale["items"], discount = 0, over: Partial<PosSale> = {}): PosSale => {
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unit_price_clp, 0);
  return { id: created_at, number: 1, created_at, seller_name: "", items, subtotal_clp: subtotal, discount_clp: discount, total_clp: subtotal - discount, payment_method: "efectivo", channel: "tienda", receipt_number: "", note: "", status: "completed", voided_at: null, void_reason: "", ...over };
};

test("costo: el vigente en la fecha de la venta, y el primero para ventas anteriores", () => {
  assert.equal(costAt(history, "a", "2026-12-01T00:00:00Z"), 600);
  assert.equal(costAt(history, "a", "2026-12-15T00:00:00Z"), 600);
  assert.equal(costAt(history, "a", "2026-12-25T00:00:00Z"), 700);
  assert.equal(costAt(history, "b", "2026-12-25T00:00:00Z"), null);
  assert.equal(costAt(history, "c", "2026-12-25T00:00:00Z"), null);
});

test("ganancia: reparte el descuento, separa lo que no tiene costo y omite anuladas", () => {
  const margin = summarizeMargin([
    sale("2026-12-15T12:00:00Z", [line("a", 1000, 2), line(null, 2000)], 400),
    sale("2026-12-25T12:00:00Z", [line("a", 1000), line("b", 500)]),
    sale("2026-12-25T13:00:00Z", [line("a", 1000)], 0, { status: "voided" }),
  ], history);
  assert.deepEqual([margin.revenue, margin.cost, margin.profit, margin.unknown], [2800, 1900, 900, 2300]);
  assert.deepEqual(margin.products.get("product:a"), { revenue: 2800, cost: 1900, profit: 900 });
  assert.equal(marginPercent(margin), 32);
  assert.equal(marginPercent({ revenue: 0, cost: 0, profit: 0 }), null);
});

test("código de barras: suma de control y ancho conocidos", () => {
  // «PJJ123C» es el ejemplo clásico de Code 128: control 54 y 11 módulos por símbolo, más 13 del cierre.
  assert.equal(code128("PJJ123C").width, 11 * 9 + 13);
  assert.equal(code128("201234567890").width, 11 * 8 + 13);
  assert.throws(() => code128("ñ"));
  assert.match(code128Svg("ABC"), /^<svg/);
  assert.equal(internalBarcode(() => 0.99), "209999999999");
  assert.match(internalBarcode(), barcodePattern);
});

test("etiquetas: copias, hojas, espacios usados y nombres escapados", () => {
  const label = { name: "Dados <b> & más", code: "201234567890", price: 1000, copies: 31 };
  const roll = labelsHtml([label], "rollo-50x25", { showPrice: true });
  assert.equal(roll.match(/<section>/g)!.length, 31);
  assert.ok(roll.includes("Dados &lt;b&gt; &amp; más") && roll.includes("$1.000"));
  const sheet = labelsHtml([label], "hoja-carta", { showPrice: false, skip: 29 });
  assert.equal(sheet.match(/<section>/g)!.length, 2);
  assert.ok(!sheet.includes("$1.000"));
});

test("correo de cierre: diferencia, anuladas y caja sin cerrar", () => {
  const session: CashSession = { id: "s", number: 7, openedAt: "2026-12-29T15:00:00Z", openedBy: "Victor", opening: 20000, closedAt: "2026-12-30T01:00:00Z", closedBy: "Francisco", counted: 48000, expected: 50000,
    totals: { sales: 3, refunds: 0, payments: { efectivo: 35000, debito: 10000 } }, note: "<ojo>",
    movements: [{ id: "m", createdAt: "2026-12-29T20:00:00Z", userName: "Francisco", kind: "retiro", amount: 5000, reason: "Pan" }], afterClose: [],
    voids: [{ id: "v", number: 12, voidedAt: "2026-12-29T21:00:00Z", name: "Francisco", bySeller: true, reason: "Error", total: 3000, cash: 3000 }] };
  const report = { session, products: Array.from({ length: 12 }, (_, i) => ({ name: `P${i}`, units: 1, total: 100 })), online: { count: 1, total: 9000 } };
  const email = cashReportEmail(report);
  assert.equal(email.subject, "Cierre de caja N° 7: $45.000 vendidos, faltan $2.000");
  for (const part of ["- Diferencia: −$2.000", "- Retiro: Pan (Francisco): −$5.000", "N° 12 · deshecha por Francisco: Error", "- Y 2 productos más: $200", "- 1 pedido: $9.000", "- Débito: $10.000"]) assert.ok(email.text.includes(part), part);
  assert.ok(email.html.includes("&lt;ojo&gt;") && !email.html.includes("<ojo>"));
  assert.match(cashReportEmail({ ...report, session: { ...session, counted: 50000 } }).subject, /cuadra$/);
  const open = cashReportEmail({ ...report, session: { ...session, closedAt: null, closedBy: "", counted: null } });
  assert.match(open.subject, /quedó abierta/);
  assert.ok(!open.text.includes("Diferencia"));
});
