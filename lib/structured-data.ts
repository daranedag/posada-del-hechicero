import type { BoardGame, ProductCatalogKey } from "./board-games";
import { brand } from "./brand";

export const siteUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "https://www.posadadelhechicero.cl").replace(/\/$/, "");
const absolute = (path: string) => (/^https?:\/\//.test(path) ? path : `${siteUrl}${path.startsWith("/") ? "" : "/"}${path}`);

const storeAddress = {
  "@type": "PostalAddress",
  streetAddress: "Aníbal Pinto 1843, Local 3",
  addressLocality: "Valdivia",
  addressRegion: "Los Ríos",
  addressCountry: "CL",
};

export const returnPolicyId = `${siteUrl}/#politica-devoluciones`;
export const shippingServiceId = `${siteUrl}/#envios`;

/**
 * Store-wide return policy (Ley 19.496): 10-day withdrawal right on distance purchases,
 * unused and sealed. Google reads it from the Organization and offers point to it by @id.
 */
export function returnPolicyJsonLd() {
  return {
    "@type": "MerchantReturnPolicy",
    "@id": returnPolicyId,
    applicableCountry: "CL",
    returnPolicyCountry: "CL",
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: 10,
    returnMethod: ["https://schema.org/ReturnByMail", "https://schema.org/ReturnInStore"],
    refundType: "https://schema.org/FullRefund",
    itemCondition: "https://schema.org/NewCondition",
    merchantReturnLink: absolute("/terminos-y-condiciones#cambios-devoluciones"),
  };
}

/**
 * Store-wide shipping: Starken or Chilexpress to all of Chile, paid by the customer on
 * delivery, so no fixed rate is published (shippingRate is optional for Google).
 */
export function shippingServiceJsonLd() {
  return {
    "@type": "ShippingService",
    "@id": shippingServiceId,
    name: "Envío por pagar a todo Chile",
    description: `${brand.shipping}. El costo del envío lo paga el cliente al recibir.`,
    shippingConditions: {
      "@type": "ShippingConditions",
      shippingDestination: { "@type": "DefinedRegion", addressCountry: "CL" },
    },
  };
}

/** Opening hours from the brand manual (p. 5): Mon–Fri 14:30–22:00, Sat 12:00–20:00. */
export function storeJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": ["Store", "LocalBusiness"],
    "@id": `${siteUrl}/#tienda-fisica`,
    name: brand.name,
    legalName: brand.legalName,
    taxID: brand.rut,
    description: brand.description,
    priceRange: "$$",
    areaServed: [
      { "@type": "City", name: "Valdivia" },
      { "@type": "Country", name: "Chile" },
    ],
    knowsAbout: ["Juegos de mesa", "Magic: The Gathering", "Pokémon TCG", "Torneos de cartas"],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer service",
      telephone: brand.phone,
      email: brand.email,
      availableLanguage: "es",
    },
    url: `${siteUrl}/`,
    logo: absolute("/images/logo.png"),
    image: absolute("/images/posada-hero.png"),
    email: brand.email,
    telephone: brand.phone,
    address: storeAddress,
    geo: { "@type": "GeoCoordinates", latitude: -39.8254502, longitude: -73.2399756 },
    hasMap: brand.googleMapsUrl,
    openingHoursSpecification: [
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "14:30", closes: "22:00" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: "Saturday", opens: "12:00", closes: "20:00" },
    ],
    paymentAccepted: "Pago electrónico, transferencia, efectivo",
    currenciesAccepted: "CLP",
    hasMerchantReturnPolicy: returnPolicyJsonLd(),
    hasShippingService: shippingServiceJsonLd(),
    sameAs: [brand.instagramUrl, brand.facebookUrl, brand.googleMapsUrl],
  };
}

const schemaAvailability: Record<string, string | undefined> = {
  disponible: "https://schema.org/InStock",
  agotado: "https://schema.org/OutOfStock",
  preventa: "https://schema.org/PreOrder",
  por_encargo: "https://schema.org/BackOrder",
};

/** Brand only where the catalog or the product name makes it certain; never guessed. */
const nameBrands: [RegExp, string][] = [
  [/dragon shield/i, "Dragon Shield"],
  [/topdeck/i, "TopDeck"],
  [/\bmtn\b/i, "Montana Colors"],
];

export function productBrand(name: string, catalog?: ProductCatalogKey): string | undefined {
  if (catalog === "magic") return "Magic: The Gathering";
  if (catalog === "pokemon") return "Pokémon";
  return nameBrands.find(([pattern]) => pattern.test(name))?.[1];
}

export function productJsonLd(product: BoardGame, path: string, availability: string, catalog?: ProductCatalogKey) {
  const brandName = productBrand(product.name, catalog);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description || undefined,
    image: product.images.map(absolute),
    url: absolute(path),
    brand: brandName ? { "@type": "Brand", name: brandName } : undefined,
    offers: product.price_clp === null || product.price_clp <= 0 || availability === "consultar" ? undefined : {
      "@type": "Offer",
      price: product.price_clp,
      priceCurrency: "CLP",
      availability: schemaAvailability[availability],
      itemCondition: "https://schema.org/NewCondition",
      url: absolute(path),
      hasMerchantReturnPolicy: { "@id": returnPolicyId },
      shippingDetails: { "@id": shippingServiceId },
      seller: { "@type": "Organization", name: brand.name },
    },
  };
}

export function eventsJsonLd(events: { title: string; description: string; starts_at: string; ends_at: string | null; image_url: string | null }[]) {
  return events.map(event => ({
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.description || undefined,
    startDate: event.starts_at,
    endDate: event.ends_at ?? undefined,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    image: event.image_url ? [absolute(event.image_url)] : undefined,
    location: { "@type": "Place", name: brand.name, address: storeAddress },
    organizer: { "@type": "Organization", name: brand.name, url: `${siteUrl}/` },
  }));
}

export function faqJsonLd(items: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(item => ({ "@type": "Question", name: item.question, acceptedAnswer: { "@type": "Answer", text: item.answer } })),
  };
}
