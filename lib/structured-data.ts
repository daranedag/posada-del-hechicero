import type { BoardGame } from "./board-games";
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
    sameAs: [brand.instagramUrl, brand.facebookUrl, brand.googleMapsUrl],
  };
}

const schemaAvailability: Record<string, string | undefined> = {
  disponible: "https://schema.org/InStock",
  agotado: "https://schema.org/OutOfStock",
  preventa: "https://schema.org/PreOrder",
  por_encargo: "https://schema.org/BackOrder",
};

export function productJsonLd(product: BoardGame, path: string, availability: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description || undefined,
    image: product.images.map(absolute),
    url: absolute(path),
    offers: product.price_clp === null ? undefined : {
      "@type": "Offer",
      price: product.price_clp,
      priceCurrency: "CLP",
      availability: schemaAvailability[availability],
      url: absolute(path),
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
