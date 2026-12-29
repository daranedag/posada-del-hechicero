import assert from "node:assert/strict";
import { test } from "node:test";
import { hashPin, isWeakPin, newDeviceCode, normalizeDeviceCode, pinPattern, verifyPin } from "../lib/pos-access";

test("PIN: se guarda con sal, se comprueba y rechaza los obvios", async () => {
  const [a, b] = await Promise.all([hashPin("4827"), hashPin("4827")]);
  assert.notEqual(a, b);
  assert.equal(a.includes("4827"), false);
  assert.equal(await verifyPin("4827", a), true);
  assert.equal(await verifyPin("4828", a), false);
  assert.equal(await verifyPin("4827", "basura"), false);
  assert.deepEqual(["1111", "1234", "654321", "1212", "4827"].map(isWeakPin), [true, true, true, false, false]);
  assert.deepEqual(["123", "123456789", "12a4", "0482", "48203917"].map(pin => pinPattern.test(pin)), [false, false, false, true, true]);
});

test("código de computador: 8 caracteres legibles y tolera guion y minúsculas", () => {
  const code = newDeviceCode();
  assert.match(code, /^[A-HJKMNP-Z2-9]{8}$/);
  assert.equal(normalizeDeviceCode(` ${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `), code);
});
