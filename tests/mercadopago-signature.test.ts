import { strict as assert } from "node:assert";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { verifyMercadoPagoSignature } from "../lib/mercadopago-signature.ts";

const secret = "clave-de-prueba";
const sign = (manifest: string) => createHmac("sha256", secret).update(manifest).digest("hex");
const now = 1_765_300_000_000;

test("acepta una firma válida de Mercado Pago", () => {
  const ts = String(now);
  const v1 = sign(`id:123456;request-id:req-1;ts:${ts};`);
  assert.equal(verifyMercadoPagoSignature({ signature: `ts=${ts},v1=${v1}`, requestId: "req-1", dataId: "123456", secret }), true);
});

test("rechaza firmas alteradas o incompletas", () => {
  const ts = String(now);
  const v1 = sign(`id:123456;request-id:req-1;ts:${ts};`);
  assert.equal(verifyMercadoPagoSignature({ signature: `ts=${ts},v1=${v1}`, requestId: "req-1", dataId: "999", secret }), false);
  assert.equal(verifyMercadoPagoSignature({ signature: `ts=${ts},v1=${v1}`, requestId: "req-1", dataId: "123456", secret: "otra" }), false);
  assert.equal(verifyMercadoPagoSignature({ signature: null, requestId: "req-1", dataId: "123456", secret }), false);
  assert.equal(verifyMercadoPagoSignature({ signature: `ts=${ts}`, requestId: "req-1", dataId: "123456", secret }), false);
});

test("omite request-id cuando no viene y usa id en minúsculas", () => {
  const ts = String(now);
  const v1 = sign(`id:abc12;ts:${ts};`);
  assert.equal(verifyMercadoPagoSignature({ signature: `ts=${ts},v1=${v1}`, requestId: null, dataId: "ABC12", secret }), true);
});
