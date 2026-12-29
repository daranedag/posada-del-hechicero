import assert from "node:assert/strict";
import { test } from "node:test";
import { chileRegions, formatRut, isValidRut, isShipping, shippingLines, shippingNotice, shippingSchema } from "../lib/shipping";
import { checkoutSchema, contractVersion, sameOrderRequest } from "../lib/shop";
import { orderEmail } from "../lib/order-email";
import { orderMilestones, orderStatusView, type OrderStatusInput } from "../lib/order-status";
import { brand } from "../lib/brand";

const orderId = "df14cf62-4ddb-46ad-be76-b6a7d4bcb840";
const item = { type: "product" as const, id: "3f2b8c1e-9a4d-4e2f-8b1a-0c9d8e7f6a5b", quantity: 2 };
const shipping = { courier: "starken", destination: "sucursal", rut: "12.345.678-5", region: "Los Lagos", comuna: "Osorno", address: "Sucursal Osorno Centro" } as const;
const base = { id: orderId, items: [item], expectedPrices: [5000], expectedNames: ["Juego"], expectedTotal: 10000, name: "Cliente prueba", email: "test@example.com", phone: "+56 9 9999 9999", registered: false, accepted: true, version: contractVersion };
const order = {
  id: orderId, customer_name: "Cliente", customer_email: "test@example.com", customer_phone: "+56 9 9999 9999",
  items: [{ ...item, name: "Juego", unitPrice: 5000, stock: 4 }], total_clp: 10000, pickup_details: "Retiro sin costo en tienda.", decision_note: null,
  accepted_at: "2026-12-29T10:00:00Z", paid_at: "2026-12-29T11:00:00Z", terms_version: contractVersion, terms_snapshot: "Condiciones",
};
const shipped = { ...order, delivery_method: "shipping", shipping, pickup_details: shippingLines(shipping).join("\n") };

test("el RUT se valida con su dígito verificador y se guarda con un solo formato", () => {
  for (const rut of ["12.345.678-5", "12345678-5", "123456785", " 12.345.678-5 "]) assert.equal(isValidRut(rut), true, rut);
  assert.equal(isValidRut("12.345.670-K"), true);
  assert.equal(isValidRut("12.345.678-9"), false);
  assert.equal(isValidRut("texto"), false);
  assert.equal(formatRut("123456785"), "12.345.678-5");
  assert.equal(formatRut("12345670k"), "12.345.670-K");
});

test("el envío exige courier, destino, RUT, región, comuna y dirección", () => {
  assert.deepEqual(shippingSchema.parse({ ...shipping, rut: "123456785", comuna: "  Osorno " }), shipping);
  assert.equal(chileRegions.length, 16);
  for (const changes of [{ courier: "otro" }, { destination: "" }, { rut: "12.345.678-9" }, { region: "Patagonia" }, { comuna: " " }, { address: "" }, { address: "x".repeat(201) }])
    assert.equal(shippingSchema.safeParse({ ...shipping, ...changes }).success, false, JSON.stringify(changes));
});

test("un pedido sin envío sigue siendo retiro en tienda", () => {
  assert.equal(checkoutSchema.parse(base).shipping, null);
  assert.deepEqual(checkoutSchema.parse({ ...base, shipping }).shipping, shipping);
  assert.equal(checkoutSchema.safeParse({ ...base, shipping: { ...shipping, rut: "1" } }).success, false);
  // Los pedidos anteriores a la migración no traen estas columnas.
  assert.equal(isShipping({}), false);
  assert.equal(isShipping({ delivery_method: "pickup", shipping: null }), false);
  assert.equal(isShipping(shipped), true);
});

test("un reintento con otra entrega no recupera el pedido anterior", () => {
  const saved = { user_id: null, customer_name: base.name, customer_email: base.email, customer_phone: base.phone, items: order.items, total_clp: 10000, terms_version: contractVersion };
  const pickup = checkoutSchema.parse(base), ship = checkoutSchema.parse({ ...base, shipping });
  // jsonb no conserva el orden de las claves.
  const stored = { ...saved, delivery_method: "shipping", shipping: Object.fromEntries(Object.entries(shipping).reverse()) as typeof shipping };
  assert.equal(sameOrderRequest(saved, pickup, null, base.email), true);
  assert.equal(sameOrderRequest(stored, ship, null, base.email), true);
  assert.equal(sameOrderRequest(saved, ship, null, base.email), false);
  assert.equal(sameOrderRequest(stored, pickup, null, base.email), false);
  assert.equal(sameOrderRequest(stored, { ...ship, shipping: { ...shipping, comuna: "Puerto Montt" } }, null, base.email), false);
});

test("el detalle del envío aclara que lo paga el comprador y no expone el RUT", () => {
  const text = shippingLines(shipping).join("\n");
  assert.match(text, /Starken/);
  assert.match(text, /Sucursal Osorno Centro, Osorno, Los Lagos/);
  assert.ok(text.includes(shippingNotice("starken")));
  assert.match(shippingNotice("chilexpress"), /por pagar/i);
  assert.match(shippingNotice("chilexpress"), /Chilexpress/);
  assert.match(shippingNotice("chilexpress"), /no está incluido/);
  assert.ok(!text.includes("12.345.678"));
});

test("los correos de un envío no hablan de retiro en tienda", () => {
  const url = "https://www.mercadopago.cl/checkout/v1/mock";
  for (const kind of ["request", "approval_pending", "approved", "receipt"] as const) {
    const mail = orderEmail(kind, shipped, url), pickup = orderEmail(kind, order, url);
    for (const content of [mail.text, mail.html]) {
      assert.match(content, /Envío por pagar/, kind);
      assert.doesNotMatch(content, /Retiro/, kind);
      assert.ok(!content.includes("12.345.678"), kind);
    }
    assert.match(mail.text, /Total[^\n]*10\.000/);
    assert.match(pickup.html, /Retiro en tienda/);
    assert.doesNotMatch(pickup.text, /Envío por pagar/);
  }
  const approved = orderEmail("approved", shipped, url);
  assert.ok(approved.text.includes("Sucursal Osorno Centro"));
  assert.ok(approved.text.indexOf(url) < approved.text.indexOf("vigencia de 24 horas"));
  assert.ok(!orderEmail("approved", shipped, url).text.includes(brand.address));
  assert.ok(orderEmail("approved", order, url).text.includes(brand.address));
});

test("el seguimiento de un envío habla de despacho", () => {
  const state: OrderStatusInput = { status: "paid", fulfilled_at: null, customer_cancel_requested_at: null, customer_cancel_denied_at: null, cancellation_requested_at: null, refund_started_at: null, payment_create_started_at: null, approved_at: null, decision_sent_at: null, mp_order_id: null, paid_at: "2026-12-29T11:00:00Z", stock_reserved: true, mp_checkout_url: null };
  assert.match(orderStatusView(state).next, /retiro en tienda/);
  assert.match(orderStatusView({ ...state, delivery_method: "shipping" }).next, /despach/);
  const done = { ...state, fulfilled_at: "2026-12-30T11:00:00Z" };
  assert.equal(orderStatusView(done).title, "Pedido entregado");
  assert.equal(orderStatusView({ ...done, delivery_method: "shipping" }).title, "Pedido despachado");
  const milestones = { ...done, created_at: "2026-12-29T09:00:00Z", cancelled_at: null, refund_confirmed_at: null };
  assert.equal(orderMilestones(milestones).at(-1)?.label, "Pedido entregado");
  assert.equal(orderMilestones({ ...milestones, delivery_method: "shipping" }).at(-1)?.label, "Pedido despachado");
});
