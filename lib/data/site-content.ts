import { brand } from "@/lib/brand";
import { contactDescription } from "@/lib/contact";
import { publicDb } from "@/lib/db/public";
import { unstable_cache } from "next/cache";
import { publicCacheKey, publicCacheTags } from "@/lib/data/public-cache";

export const SITE_SECTION_KEYS = [
  "hero",
  "social",
  "address",
  "hours",
  "contact",
] as const;

export type SiteSectionKey = (typeof SITE_SECTION_KEYS)[number];
export type SiteItemType = "social" | "address" | "hours" | "contact" | "text";

export interface SiteSection {
  key: SiteSectionKey;
  admin_label: string;
  kicker: string;
  title: string;
  body: string;
  sort_order: number;
  is_visible: boolean;
}

export interface SiteItem {
  id: string;
  section_key: SiteSectionKey;
  item_type: SiteItemType;
  title: string;
  body: string;
  href: string | null;
  sort_order: number;
  is_visible: boolean;
}

export interface SiteMedia {
  id: string;
  section_key: SiteSectionKey;
  image_url: string;
  image_key: string | null;
  alt_text: string;
  caption: string;
  sort_order: number;
  is_visible: boolean;
}

export interface HomeContent {
  sections: SiteSection[];
  items: SiteItem[];
  media: SiteMedia[];
}

export const defaultHomeContent: HomeContent = {
  sections: [
    {
      key: "hero",
      admin_label: "Hero principal",
      kicker: "Tienda WPN · Valdivia",
      title: "Una mesa. Mil historias.",
      body: "Encuentra juegos de mesa, Magic: The Gathering, Pokémon TCG, Mitos y Leyendas, singles y accesorios. Ven a jugar y compartir con nuestra comunidad.",
      sort_order: 0,
      is_visible: true,
    },
    {
      key: "social",
      admin_label: "Redes sociales",
      kicker: "La Posada en línea",
      title: "Síguenos y entérate de todo.",
      body: "Preventas, novedades, lanzamientos y torneos: nuestras redes son el lugar más rápido para saber qué está pasando en la tienda.",
      sort_order: 10,
      is_visible: true,
    },
    {
      key: "address",
      admin_label: "Dirección",
      kicker: "Ven a conocernos",
      title: "Tu próxima partida está en Valdivia.",
      body: "Acércate a descubrir juegos, conocer la comunidad y encontrar una nueva mesa en Valdivia.",
      sort_order: 20,
      is_visible: true,
    },
    {
      key: "hours",
      admin_label: "Horarios",
      kicker: "Planifica tu visita",
      title: "¿Cuándo nos encontramos?",
      body: "Nuestros horarios pueden cambiar durante eventos y días festivos. Confirma las novedades en Instagram antes de venir.",
      sort_order: 30,
      is_visible: true,
    },
    {
      key: "contact",
      admin_label: "Formulario de contacto",
      kicker: "Hablemos",
      title: "¿Tienes alguna duda?",
      body: contactDescription,
      sort_order: 50,
      is_visible: true,
    },
  ],
  items: [
    {
      id: "instagram",
      section_key: "social",
      item_type: "social",
      title: "Instagram",
      body: "@posada.delhechicero",
      href: "https://www.instagram.com/posada.delhechicero/",
      sort_order: 10,
      is_visible: true,
    },
    {
      id: "store-address",
      section_key: "address",
      item_type: "address",
      title: "Dirección",
      body: brand.address,
      href: "https://maps.google.com/?q=Anibal+Pinto+1843+Local+3+Valdivia",
      sort_order: 10,
      is_visible: true,
    },
    ...brand.schedule.map((item, index): SiteItem => ({
      ...item, id: "hours-" + index, section_key: "hours", item_type: "hours",
      href: null, sort_order: 10 + index, is_visible: true,
    })),
  ],
  media: [
    {
      id: "hero",
      section_key: "hero",
      image_url: "/images/igexport-DMDetjAOfau.jpg",
      image_key: null,
      alt_text: "Jugadores reunidos en el local de Posada del Hechicero en Valdivia",
      caption: "",
      sort_order: 10,
      is_visible: true,
    },
    {
      id: "social-one",
      section_key: "social",
      image_url: "/images/igexport-DctcBb5keDr.jpg",
      image_key: null,
      alt_text: "Afiche de una preventa de Magic: The Gathering en Posada del Hechicero",
      caption: "Prelanzamientos",
      sort_order: 10,
      is_visible: true,
    },
    {
      id: "social-two",
      section_key: "social",
      image_url: "/images/igexport-DT_pelyFKDm.jpg",
      image_key: null,
      alt_text: "Afiche de un evento de Magic: The Gathering en Posada del Hechicero",
      caption: "Nuevas colecciones",
      sort_order: 20,
      is_visible: true,
    },
    {
      id: "social-three",
      section_key: "social",
      image_url: "/images/igexport-DYA8_eWluVG.jpg",
      image_key: null,
      alt_text: "Afiche de Store Championship de Magic: The Gathering",
      caption: "Juego competitivo",
      sort_order: 30,
      is_visible: true,
    },
  ],
};

async function readHomeContent(): Promise<HomeContent> {
  const [sectionsResult, itemsResult, mediaResult] = await Promise.all([
    publicDb
      .from("pdh_site_sections")
      .select("key,admin_label,kicker,title,body,sort_order,is_visible")
      .in("key", [...SITE_SECTION_KEYS])
      .order("sort_order", { ascending: true }),
    publicDb
      .from("pdh_site_items")
      .select("id,section_key,item_type,title,body,href,sort_order,is_visible")
      .in("section_key", [...SITE_SECTION_KEYS])
      .order("sort_order", { ascending: true }).order("id"),
    publicDb
      .from("pdh_site_media")
      .select("id,section_key,image_url,image_key,alt_text,caption,sort_order,is_visible")
      .in("section_key", [...SITE_SECTION_KEYS])
      .order("sort_order", { ascending: true }).order("created_at").order("id"),
  ]);

  if (sectionsResult.error || itemsResult.error || mediaResult.error) {
    console.error("No se pudo cargar el contenido administrable de la portada", {
      sections: sectionsResult.error?.message,
      items: itemsResult.error?.message,
      media: mediaResult.error?.message,
    });
    throw new Error("Contenido de portada no disponible.");
  }

  return {
    sections: (sectionsResult.data ?? []) as unknown as SiteSection[],
    items: (itemsResult.data ?? []) as unknown as SiteItem[],
    media: (mediaResult.data ?? []) as unknown as SiteMedia[],
  };
}

const cachedHomeContent = unstable_cache(readHomeContent, publicCacheKey("home"), { tags: [publicCacheTags.home], revalidate: 300 });

export async function getHomeContent(): Promise<HomeContent> {
  try { return await cachedHomeContent(); }
  catch { return defaultHomeContent; }
}
