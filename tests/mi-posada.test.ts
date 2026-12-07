import assert from "node:assert/strict";
import { test } from "node:test";
import { customerMutationSchema, itemKey, profileSchema, safeCustomerReturn, uniqueReferences } from "../lib/mi-posada";
import { addConsultItem, parseConsultItems, sameConsultItem } from "../lib/consult-cart";
import { customerFailureCode } from "../lib/auth/customer-diagnostics";

const id = "3f2b8c1e-9a4d-4e2f-8b1a-0c9d8e7f6a5b";
const userId = "df14cf62-4ddb-46ad-be76-b6a7d4bcb840";

test("el perfil valida nombre, avatar e intereses y elimina duplicados", () => {
  const profile = profileSchema.parse({ displayName: "  Aventurero  ", nickname: " Mago ", avatar: "wizard", interests: ["pokemon", "pokemon", "comunidad"] });
  assert.equal(profile.displayName, "Aventurero");
  assert.equal(profile.nickname, "Mago");
  assert.deepEqual(profile.interests, ["pokemon", "comunidad"]);
  assert.equal(profileSchema.safeParse({ ...profile, avatar: "https://example.test/avatar" }).success, false);
  assert.equal(profileSchema.safeParse({ ...profile, displayName: " " }).success, false);
});

test("los retornos OAuth solo aceptan rutas públicas previstas", () => {
  for (const path of ["https://example.test", "//example.test", "/\\example.test", "/admin", "/api/auth", "/mi-posada/ingresar", "/producto/../admin"]) {
    assert.equal(safeCustomerReturn(path), "/mi-posada", path);
  }
  assert.equal(safeCustomerReturn("/producto/mi-juego"), "/producto/mi-juego");
  assert.equal(safeCustomerReturn("/singles/pokemon?q=Charizard"), "/singles/pokemon?q=Charizard");
  assert.equal(safeCustomerReturn("/"), "/");
});

test("las mutaciones no admiten referencias arbitrarias ni importaciones superiores al límite", () => {
  assert.equal(customerMutationSchema.safeParse({ action: "item", userId, list: "favorite", item: { type: "sql", id }, saved: true }).success, false);
  assert.equal(customerMutationSchema.safeParse({ action: "item", userId, list: "favorite", item: { type: "product", id: "inventado" }, saved: true }).success, false);
  assert.equal(customerMutationSchema.safeParse({ action: "merge-consult", userId, items: Array(31).fill({ type: "product", id }) }).success, false);
});

test("identifica productos y singles independientemente y mantiene compatibilidad con la lista anterior", () => {
  const product = { id, name: "Producto", kind: "Magic", price: "$10.000" };
  const single = { ...product, type: "pokemon-single" as const, kind: "Singles Pokémon" };
  const items = parseConsultItems(JSON.stringify([product, single]));
  assert.equal(items.length, 2);
  assert.notEqual(itemKey({ type: "product", id }), itemKey({ type: "pokemon-single", id }));
  assert.equal(sameConsultItem(product, { ...product, type: "product" }), true);
  assert.equal(sameConsultItem(product, single), false);
  assert.equal(addConsultItem(items, product).length, 2);
  assert.equal(uniqueReferences([{ type: "product", id }, { type: "product", id }, { type: "pokemon-single", id }]).length, 2);
});

test("el diagnóstico distingue errores operativos sin exponer mensajes ni credenciales", () => {
  assert.equal(customerFailureCode({ code: "42P01", message: "detalles privados" }), "42P01");
  assert.equal(customerFailureCode({ code: "AUTH_SESSION" }), "AUTH_SESSION");
  assert.equal(customerFailureCode({ cause: { code: "ENOTFOUND" } }), "ENOTFOUND");
  assert.equal(customerFailureCode({ code: "postgresql://secret", message: "secret" }), "UNKNOWN");
  assert.equal(customerFailureCode(new Error("private data")), "UNKNOWN");
});
