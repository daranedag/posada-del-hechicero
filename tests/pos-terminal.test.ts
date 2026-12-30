import assert from "node:assert/strict";
import { test } from "node:test";
import { mergePosInventory, posCatalogVersions, posVersionSchema, type PosCatalogItem, type PosSale, type PosSaleInput } from "../lib/pos";
import { mergeTerminalCredits, mergeTerminalSale } from "../lib/pos-terminal";
import { getPosTerminalSnapshot, getPosSaleUpdate } from "../lib/data/pos-terminal";
import { handlePosTerminalRequest } from "../lib/data/pos-terminal-operations";
import { createPosSale } from "../lib/data/pos";

const productId = "00000000-0000-4000-8000-000000000001";
const sellerId = "00000000-0000-4000-8000-000000000002";
const saleId = "00000000-0000-4000-8000-000000000003";
const singleId = "00000000-0000-4000-8000-000000000004";
const item: PosCatalogItem = { type: "product", id: productId, name: "Juego", detail: "Juego de mesa", barcode: null, price: 1000, stock: 4, reserved: 1, published: true, version: "100" };
const single: PosCatalogItem = { ...item, type: "pokemon-single", id: singleId, name: "Carta", stock: 2, version: "200" };
const sale: PosSale = { id: saleId, number: 1, created_at: "2026-12-30T18:00:00Z", seller_name: "Vendedor", items: [], subtotal_clp: 1000, discount_clp: 0, total_clp: 1000, payment_method: "efectivo", channel: "tienda", receipt_number: "", note: "", status: "completed", voided_at: null, void_reason: "" };

test("inventory deltas merge absolute stock only for affected IDs, including deletion and retries", () => {
  const changed = { ...item, stock: 3, version: "101" };
  const delta = { items: [changed], removed: [] };
  const updated = mergePosInventory([item, single], delta);
  assert.deepEqual(updated.find(i => i.id === productId), changed);
  assert.deepEqual(updated.find(i => i.id === singleId), single);
  assert.deepEqual(mergePosInventory(updated, delta), updated);
  assert.deepEqual(mergePosInventory(updated, { items: [], removed: [{ type: "product", id: productId }] }), [single]);
});

test("version sync detects new products, retains separate identity types, and rejects malformed versions", () => {
  const sameIdSingle = { ...single, id: productId };
  const combined = mergePosInventory([item], { items: [sameIdSingle], removed: [] });
  assert.equal(combined.length, 2);
  assert.equal(posVersionSchema.safeParse(posCatalogVersions(combined)).success, true);
  assert.equal(posVersionSchema.safeParse([{ type: "product", id: productId, version: "invalid" }]).success, false);
});

test("receipts are immediately available and retries/annulments replace, never duplicate, the sale", () => {
  const added = mergeTerminalSale([], sale);
  assert.deepEqual(mergeTerminalSale(added, sale), added);
  const voided = { ...sale, status: "voided" as const, voided_at: "2026-12-30T18:02:00Z" };
  assert.deepEqual(mergeTerminalSale(added, voided), [voided]);
});

test("credit changes remove spent balances and restore refunded balances without changing other customers", () => {
  const first = { id: productId, name: "Cliente A", phoneEnd: "1234", balance: 1000 };
  const second = { id: singleId, name: "Cliente B", phoneEnd: "5678", balance: 2000 };
  const remaining = mergeTerminalCredits([first, second], [{ ...first, balance: 0 }]);
  assert.deepEqual(remaining, [second]);
  assert.deepEqual(mergeTerminalCredits(remaining, [first]), [first, second]);
});

async function mockPool<T>(row: Record<string, unknown>, work: () => Promise<T>) {
  const state = globalThis as typeof globalThis & { pdhPool?: unknown };
  const previous = state.pdhPool;
  const calls: { sql: string; values: unknown[] }[] = [];
  state.pdhPool = { query: async (sql: string, values: unknown[]) => { calls.push({ sql, values }); return { rows: [row] }; } };
  try { const value = await work(); return { value, calls }; }
  finally { state.pdhPool = previous; }
}

test("terminal sync groups all sections into one statement scoped to the authenticated seller", async () => {
  const versions = posCatalogVersions([item]);
  const { calls, value } = await mockPool({ catalog: null, removed: null, sales: [], credits: [], cash: null }, () => getPosTerminalSnapshot(sellerId, versions));
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].values, [sellerId, JSON.stringify(versions)]);
  assert.match(calls[0].sql, /seller_id=\$1/);
  assert.match(calls[0].sql, /k\.version IS DISTINCT FROM c\.version/);
  assert.deepEqual(value.inventory, { items: [], removed: [] });
});

test("the mutation response reads persisted receipt, matching products and affected credit in one scoped statement", async () => {
  const { calls, value } = await mockPool({ catalog: null, removed: null, sale, credits: [] }, () => getPosSaleUpdate(saleId, sellerId));
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].values, [saleId, sellerId]);
  assert.match(calls[0].sql, /seller_id=\$2/);
  assert.match(calls[0].sql, /jsonb_array_elements\(items\)/);
  assert.equal(value.sale?.id, saleId);
});

const origin = "https://posada.example";
const req = (body: unknown, requestOrigin = origin) => new Request(`${origin}/caja/operaciones`, { method: "POST", headers: { origin: requestOrigin, "content-type": "application/json" }, body: JSON.stringify(body) });
test("the terminal endpoint rejects cross-origin and unauthenticated calls before accessing data", async () => {
  assert.equal((await handlePosTerminalRequest(req({ op: "sync", versions: [] }, "https://other.example"), async () => { assert.fail("must not authenticate cross-origin"); })).status, 403);
  assert.equal((await handlePosTerminalRequest(req({ op: "sync", versions: [] }), async () => null)).status, 401);
});

test("seller operations cannot grant discounts via the incremental route", async () => {
  const response = await handlePosTerminalRequest(req({ op: "sell", input: { lines: [{ type: "free", name: "X", quantity: 1, unitPrice: 1000 }], payment: "efectivo", receipt: "", discount: 100, note: "", allowShort: false, requestId: saleId, total: 900 } }), async () => ({ kind: "seller", id: sellerId, name: "Vendedor" }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: false, error: "Solo un administrador puede hacer descuentos." });
});

test("a repeated sale request reuses the persisted sale and cannot be claimed by a different seller", async () => {
  const state = globalThis as typeof globalThis & { pdhPool?: unknown };
  const before = state.pdhPool;
  const statements: string[] = [];
  const previous = { id: saleId, number: 1, total_clp: 1000, items: [], seller_id: sellerId, created_by: null };
  const input: PosSaleInput = { lines: [{ type: "free", name: "X", quantity: 1, unitPrice: 1000 }], payment: "efectivo", receipt: "", discount: 0, note: "", allowShort: false, requestId: saleId, total: 1000 };
  state.pdhPool = { connect: async () => ({ query: async (sql: string) => { statements.push(sql); return { rows: sql.includes("WHERE request_id =") ? [previous] : [] }; }, release() {} }) };
  try {
    const result = await createPosSale(input, { id: null, sellerId, name: "Vendedor", requireCash: true });
    assert.equal(result.id, saleId);
    assert.equal(result.total, 1000);
    await assert.rejects(createPosSale(input, { id: null, sellerId: singleId, name: "Otro vendedor", requireCash: true }), /pertenece a otro usuario/);
    assert.ok(!statements.some(sql => sql.includes("pdh_pos_create_sale")));
  } finally { state.pdhPool = before; }
});

test("an unavailable credit schema does not prevent ordinary cash sales from loading", async () => {
  const state = globalThis as typeof globalThis & { pdhPool?: unknown };
  const before = state.pdhPool;
  const queries: string[] = [];
  state.pdhPool = { query: async (sql: string) => {
    queries.push(sql);
    if (sql.includes("pdh_credit_customers")) throw Object.assign(new Error("missing relation"), { code: "42P01" });
    return { rows: [{ catalog: [], removed: [], sales: [], credits: [], cash: null }] };
  } };
  try {
    const snapshot = await getPosTerminalSnapshot(null);
    assert.deepEqual(snapshot.credits, []);
    assert.equal(queries.length, 2);
    assert.doesNotMatch(queries[1], /pdh_credit_customers/);
  } finally { state.pdhPool = before; }
});
