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

import { productBrand, productJsonLd, returnPolicyId, shippingServiceId } from "../lib/structured-data";

const sample = { id: "1", name: "Dragon Shield Sleeves Matte", players: null, duration: null, recommended_age: null, description: "", price_clp: 12990, stock: 3, availability: "disponible" as const, images: ["/x.webp"] };

test("la tienda publica política de devoluciones y de envíos para Google", () => {
  const data = storeJsonLd();
  assert.equal(data.hasMerchantReturnPolicy["@id"], returnPolicyId);
  assert.equal(data.hasMerchantReturnPolicy.applicableCountry, "CL");
  assert.equal(data.hasMerchantReturnPolicy.merchantReturnDays, 10);
  assert.equal(data.hasMerchantReturnPolicy.returnPolicyCategory, "https://schema.org/MerchantReturnFiniteReturnWindow");
  assert.equal(data.hasShippingService["@id"], shippingServiceId);
  assert.equal(data.hasShippingService.shippingConditions.shippingDestination.addressCountry, "CL");
});

test("cada oferta enlaza las políticas de la tienda y declara producto nuevo", () => {
  const offer = productJsonLd(sample, "/producto/x", "disponible", "accesorios").offers!;
  assert.deepEqual(offer.hasMerchantReturnPolicy, { "@id": returnPolicyId });
  assert.deepEqual(offer.shippingDetails, { "@id": shippingServiceId });
  assert.equal(offer.itemCondition, "https://schema.org/NewCondition");
});

test("la marca solo se declara cuando es segura", () => {
  assert.equal(productBrand("Caja de sobres", "magic"), "Magic: The Gathering");
  assert.equal(productBrand("Sobre de juego", "pokemon"), "Pokémon");
  assert.equal(productBrand("Carpeta Esencial TopDeck 160", "accesorios"), "TopDeck");
  assert.equal(productBrand("MTN Hardcore Negro", "imprimantes"), "Montana Colors");
  assert.equal(productBrand("Catan Edición Base", "juegos-de-mesa"), undefined);
  assert.equal(productJsonLd({ ...sample, name: "Catan" }, "/p", "disponible", "juegos-de-mesa").brand, undefined);
});

test("los productos no inventan reseñas ni calificaciones", () => {
  const data = productJsonLd(sample, "/p", "disponible", "accesorios") as Record<string, unknown>;
  assert.equal(data.aggregateRating, undefined);
  assert.equal(data.review, undefined);
});
