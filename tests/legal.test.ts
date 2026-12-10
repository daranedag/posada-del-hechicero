import assert from "node:assert/strict";
import test from "node:test";
import { faqCategories, faqItems, plainFaqAnswer } from "../lib/faq";
import { formatLegalDate, privacyDocument, richText, termsDocument } from "../lib/legal";
import { isMetricoolEnabled, shouldTrackMetricoolPath } from "../lib/metricool";

test("convierte enlaces [texto](ruta) en segmentos", () => {
  assert.deepEqual(richText("Lee los [Términos](/terminos-y-condiciones) y [SERNAC](https://www.sernac.cl)."), [
    { text: "Lee los " },
    { text: "Términos", href: "/terminos-y-condiciones" },
    { text: " y " },
    { text: "SERNAC", href: "https://www.sernac.cl" },
    { text: "." },
  ]);
  assert.deepEqual(richText("Sin enlaces"), [{ text: "Sin enlaces" }]);
});

test("las secciones legales tienen anclas únicas", () => {
  for (const document of [termsDocument, privacyDocument]) {
    const ids = document.sections.map(section => section.id);
    assert.equal(new Set(ids).size, ids.length, document.title);
    for (const id of ids) assert.match(id, /^[a-z0-9-]+$/);
  }
});

test("los enlaces internos de FAQ apuntan a anclas existentes", () => {
  const anchors: Record<string, string[]> = {
    "/terminos-y-condiciones": termsDocument.sections.map(section => section.id),
    "/politica-de-privacidad": privacyDocument.sections.map(section => section.id),
  };
  const texts = [
    ...faqCategories.flatMap(category => category.items.map(item => item.answer)),
    ...[termsDocument, privacyDocument].flatMap(document => document.sections.flatMap(section => section.body.flatMap(block => typeof block === "string" ? [block] : block.list))),
  ];
  for (const text of texts) {
    for (const { href } of richText(text)) {
      if (!href) continue;
      const [path, hash] = href.split("#");
      if (hash && anchors[path]) assert.ok(anchors[path].includes(hash), href);
    }
  }
});

test("las FAQ no repiten preguntas y el JSON-LD queda sin formato de enlace", () => {
  const items = faqItems();
  assert.equal(new Set(items.map(item => item.question)).size, items.length);
  assert.ok(items.every(item => !/\]\(/.test(item.answer)));
  assert.equal(plainFaqAnswer("Ver [Preventas](/preventas)."), "Ver Preventas.");
});

test("formatea la fecha de actualización en español", () => {
  assert.equal(formatLegalDate("2026-12-08"), "8 de diciembre de 2026");
});

test("Metricool registra páginas públicas y excluye rutas privadas", () => {
  for (const path of ["/", "/magic", "/producto/mazo", "/torneos", "/torneos/ABC123"]) {
    assert.equal(shouldTrackMetricoolPath(path), true, path);
  }
  for (const path of ["/admin", "/admin/login", "/%61dmin/login", "/mi-posada", "/mi-posada/ingresar", "/api/mi-posada", "/torneos/ABC123/editar/token-privado", "/torneos/ABC123/%65ditar/token-privado", "/torneos/ABC123/mi-lista", "/%invalid"]) {
    assert.equal(shouldTrackMetricoolPath(path), false, path);
  }
  assert.equal(shouldTrackMetricoolPath(null), false);
});

test("Metricool se habilita exclusivamente en producción", () => {
  assert.equal(isMetricoolEnabled("production"), true);
  for (const environment of ["preview", "development", "", undefined]) {
    assert.equal(isMetricoolEnabled(environment), false);
  }
});
