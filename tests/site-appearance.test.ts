import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SECTION_ORDERS, isCompleteSectionOrder, isHeroMode, isSiteTemplate, normalizeHeroMode,
  normalizeSectionOrder, readSectionOrder, SITE_TEMPLATE_IDS,
} from "../lib/site-appearance";

test("usa foto fija cuando falta el modo de portada o el valor guardado es inválido", () => {
  assert.equal(normalizeHeroMode(undefined), "static");
  assert.equal(normalizeHeroMode("desconocido"), "static");
  assert.equal(normalizeHeroMode("carousel"), "carousel");
  assert.equal(isHeroMode("static"), true);
  assert.equal(isHeroMode("toString"), false);
});

test("cada diseño tiene un orden completo y el original conserva la secuencia publicada", () => {
  for (const template of SITE_TEMPLATE_IDS) {
    assert.ok(isCompleteSectionOrder(normalizeSectionOrder(template, null)));
  }
  assert.deepEqual(DEFAULT_SECTION_ORDERS.classic, [
    "hero", "calendar", "social", "address", "hours", "contact",
  ]);
  assert.equal(isSiteTemplate("toString"), false);
});

test("recupera órdenes antiguos sin perder sus prioridades ni duplicar secciones", () => {
  const stored = "calendar,game_request,social,singles,calendar,no-existe,hero";
  assert.equal(isCompleteSectionOrder(readSectionOrder(stored)), false);
  const result = normalizeSectionOrder("table", stored);
  assert.deepEqual(result.slice(0, 3), ["calendar", "social", "hero"]);
  assert.ok(isCompleteSectionOrder(result));
});

test("elimina la sección antigua de Singles sin alterar el orden guardado de las demás", () => {
  const stored = "hours,singles,hero,social,calendar,contact,address";
  for (const template of SITE_TEMPLATE_IDS) {
    assert.deepEqual(normalizeSectionOrder(template, stored), ["hours", "hero", "social", "calendar", "contact", "address"]);
  }
});
