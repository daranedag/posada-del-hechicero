import assert from "node:assert/strict";
import test from "node:test";
import { brand } from "../lib/brand";
import { storeJsonLd } from "../lib/structured-data";

test("el schema de la tienda es LocalBusiness con los datos oficiales", () => {
  const data = storeJsonLd();
  assert.equal(data["@context"], "https://schema.org");
  assert.ok(data["@type"].includes("LocalBusiness"));
  assert.equal(data.name, brand.name);
  assert.equal(data.legalName, brand.legalName);
  assert.equal(data.taxID, brand.rut);
  assert.equal(data.address.addressLocality, "Valdivia");
  assert.equal(data.address.addressCountry, "CL");
  assert.equal(data.telephone, brand.phone);
});

test("los horarios coinciden con el manual de marca y el domingo no abre", () => {
  const specs = storeJsonLd().openingHoursSpecification;
  const days = specs.flatMap(spec => ([] as string[]).concat(spec.dayOfWeek));
  assert.ok(!days.includes("Sunday"));
  assert.deepEqual(specs[0], { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "14:30", closes: "22:00" });
  assert.equal(specs[1].opens, "12:00");
  assert.equal(specs[1].closes, "20:00");
});

test("el schema no declara reseñas ni calificaciones propias", () => {
  const data = storeJsonLd() as Record<string, unknown>;
  assert.equal(data.aggregateRating, undefined);
  assert.equal(data.review, undefined);
});

test("el schema es serializable y sin valores indefinidos", () => {
  const json = JSON.stringify(storeJsonLd());
  assert.ok(!json.includes("undefined"));
  assert.doesNotThrow(() => JSON.parse(json));
});
