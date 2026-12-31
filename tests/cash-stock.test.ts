import assert from "node:assert/strict";
import { test } from "node:test";
import { expectedCash } from "../lib/cash";
import { salePaymentLabel, summarizePosSales, type PosCatalogItem, type PosSale } from "../lib/pos";
import { filterStock, summarizeStock } from "../lib/stock-view";

test("efectivo esperado: inicial, ventas, movimientos y devoluciones de otros turnos", () => {
  const totals = { sales: 3, refunds: 5000, payments: { efectivo: 40000, debito: 90000 } };
  assert.equal(expectedCash(20000, totals, [{ kind: "retiro", amount: 10000 }, { kind: "ingreso", amount: 2000 }]), 47000);
  assert.equal(expectedCash(20000, { sales: 0, refunds: 0, payments: {} }, []), 20000);
});

test("un pago dividido se reparte por medio y el total no se duplica", () => {
  const sale: PosSale = { id: "a", number: 1, created_at: "2026-12-20T15:00:00Z", seller_name: "", items: [], subtotal_clp: 10000, discount_clp: 0, total_clp: 10000,
    payment_method: "efectivo", payments: [{ method: "efectivo", amount: 4000 }, { method: "debito", amount: 6000 }], channel: "tienda", receipt_number: "", note: "", status: "completed", voided_at: null, void_reason: "" };
  const summary = summarizePosSales([sale], "2026-12-20", "2026-12-20");
  assert.equal(summary.total, 10000);
  assert.deepEqual(summary.payments.map(pay => [pay.method, pay.total]), [["debito", 6000], ["efectivo", 4000]]);
  assert.equal(salePaymentLabel(sale), "Efectivo + Débito");
});

test("stock: por reponer, sin cargar y valor con lo apartado", () => {
  const item = (name: string, stock: number | null, over: Partial<PosCatalogItem> = {}): PosCatalogItem => ({ type: "product", id: name, name, detail: "", barcode: null, price: 1000, stock, reserved: 0, published: true, ...over });
  const catalog = [item("Uno", 1), item("Cero", 0, { reserved: 2 }), item("Cinco", 5), item("Nada", null), item("Carta", 0, { type: "pokemon-single" })];
  assert.deepEqual(filterStock(catalog, "reponer", "").map(i => i.name), ["Cero"]);
  const withMin = [item("Justo", 3, { minStock: 3 }), item("Sobra", 4, { minStock: 3 }), item("Bajo", 1, { minStock: 3 }), item("Sin mínimo", 1), item("Agotado", 0)];
  assert.deepEqual(filterStock(withMin, "reponer", "").map(i => i.name), ["Agotado", "Bajo", "Justo"]);
  assert.deepEqual(filterStock(catalog, "sin-cargar", "").map(i => i.name), ["Nada"]);
  assert.deepEqual(summarizeStock(catalog), { units: 8, value: 8000, counts: { todos: 5, reponer: 1, "sin-cargar": 1 } });
});

test("caja: un vendedor solo puede agregar efectivo, no sacarlo", async () => {
  const { cashMovementSchema, sellerCashMovementSchema } = await import("../lib/cash");
  const base = { id: "5b2e9597-ef03-428c-ab6b-ec338da963e5", amount: 1500, reason: "sencillo" };
  assert.equal(sellerCashMovementSchema.safeParse({ ...base, kind: "ingreso" }).success, true);
  assert.equal(sellerCashMovementSchema.safeParse({ ...base, kind: "retiro" }).success, false);
  assert.equal(cashMovementSchema.safeParse({ ...base, kind: "retiro" }).success, true);
});

test("caja cerrada: los movimientos posteriores no cambian el cierre y descuentan lo que queda", async () => {
  const { cashLeft, splitMovements } = await import("../lib/cash");
  const move = (id: string, createdAt: string, kind: "retiro" | "ingreso", amount: number) => ({ id, createdAt, userName: "Admin", kind, amount, reason: "prueba" });
  const during = move("a", "2026-12-30T20:00:00.000Z", "retiro", 5000), late = move("b", "2026-12-31T13:00:00.000Z", "retiro", 30000), added = move("c", "2026-12-31T14:00:00.000Z", "ingreso", 2000);
  const closedAt = "2026-12-31T01:00:00.000Z";
  assert.deepEqual(splitMovements([during, late, added], closedAt), { movements: [during], afterClose: [late, added] });
  assert.deepEqual(splitMovements([during, late], null), { movements: [during, late], afterClose: [] });
  assert.equal(cashLeft({ counted: 50000, afterClose: [late, added] }), 22000);
  assert.equal(cashLeft({ counted: null, afterClose: [] }), 0);
});
