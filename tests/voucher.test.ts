import assert from "node:assert/strict";
import { test } from "node:test";
import { brand } from "../lib/brand";
import type { PosSale } from "../lib/pos";
import { isValidRut } from "../lib/shipping";
import { splitIva, voucherHtml } from "../lib/voucher";

const sale: PosSale = { id: "s", number: 12, created_at: "2026-12-29T20:16:00Z", seller_name: "Francisco Duhalde",
  items: [{ type: "product", id: "a", name: "Splendor <b>", quantity: 2, unit_price_clp: 36000, stock_taken: 2 }], subtotal_clp: 72000, discount_clp: 2000, total_clp: 70000,
  payment_method: "efectivo", payments: [{ method: "efectivo", amount: 50000 }, { method: "debito", amount: 20000 }], channel: "tienda", receipt_number: "", note: "nota interna", status: "completed", voided_at: null, void_reason: "" };

test("IVA: neto más IVA siempre suma lo cobrado", () => {
  assert.deepEqual(splitIva(1190), { net: 1000, iva: 190 });
  assert.deepEqual(splitIva(70000), { net: 58824, iva: 11176 });
  for (const total of [0, 1, 250, 299, 8999, 78600]) { const { net, iva } = splitIva(total); assert.equal(net + iva, total); }
});

test("comprobante: datos de la tienda, montos y aviso de que no es boleta", () => {
  assert.ok(isValidRut(brand.rut));
  const html = voucherHtml(sale, "80");
  for (const part of [brand.rut, brand.address, brand.legalName, "N° 12", "29/12/2026 05:16 PM", "Francisco Duhalde", "2 × $36.000", "$72.000", "−$2.000", "$58.824", "$11.176", "$70.000", "Pago: Efectivo", "Pago: Débito", "No es boleta ni factura", "Splendor &lt;b&gt;"]) assert.ok(html.includes(part), part);
  assert.ok(!html.includes("nota interna") && !html.includes("ANULADA"));
  assert.ok(voucherHtml({ ...sale, status: "voided" }, "58").includes("VENTA ANULADA"));
});
