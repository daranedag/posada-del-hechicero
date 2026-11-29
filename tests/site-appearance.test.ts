import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SECTION_ORDERS, isCompleteSectionOrder, isHeroMode, isSiteTemplate, moxfieldLinks, normalizeHeroMode,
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
  assert.deepEqual(DEFAULT_SECTION_ORDERS.classic.filter((section) => section !== "singles"), [
    "hero", "calendar", "social", "address", "hours", "game_request", "contact",
  ]);
  assert.equal(isSiteTemplate("toString"), false);
});

test("recupera órdenes antiguos sin perder sus prioridades ni duplicar secciones", () => {
  const stored = "calendar,social,calendar,no-existe,hero";
  assert.equal(isCompleteSectionOrder(readSectionOrder(stored)), false);
  const result = normalizeSectionOrder("table", stored);
  assert.deepEqual(result.slice(0, 3), ["calendar", "social", "hero"]);
  assert.ok(isCompleteSectionOrder(result));
});

test("convierte enlaces de mazo y de inserción en URLs canónicas", () => {
  const id = "aMoxfield-Deck_Id";
  const expected = {
    deck: `https://moxfield.com/decks/${id}`,
    embed: `https://moxfield.com/embed/${id}`,
  };
  assert.deepEqual(moxfieldLinks(` https://www.moxfield.com/decks/${id}?utm_source=share `), expected);
  assert.deepEqual(moxfieldLinks(`https://moxfield.com/embed/${id}/`), expected);
});

test("rechaza URLs ajenas a Moxfield y enlaces que no se pueden insertar", () => {
  for (const input of [
    "", "https://moxfield.com.ejemplo.cl/decks/abc", "https://user@moxfield.com/embed/abc",
    "http://moxfield.com/decks/abc", "https://moxfield.com:123/embed/abc", "https://moxfield.com/users/abc",
    "https://moxfield.com/decks/abc/primer", "https://moxfield.com/embed/%2Fabc", "<iframe src='https://moxfield.com/embed/abc'>",
  ]) assert.equal(moxfieldLinks(input), null, input);
});
