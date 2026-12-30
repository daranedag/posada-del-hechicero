import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, MessageCircle } from "lucide-react";
import { ShelfCard } from "@/components/product-shelf";
import type { CatalogProduct, ProductCatalogKey } from "@/lib/board-games";
import { productCatalogKeys } from "@/lib/board-games";
import { instagramChatUrl } from "@/lib/contact";
import { getBoardGames } from "@/lib/data/board-games";
import { preorderLinks } from "@/lib/preorders";
import { preorderGroups } from "@/lib/store-showcase";

const scopes = {
  magic: { title: "Preventas de Magic: The Gathering", short: "Magic: The Gathering" },
  pokemon: { title: "Preventas de Pokémon", short: "Pokémon" },
} as const;
export type PreorderScope = keyof typeof scopes;

export function preorderMetadata(scope?: PreorderScope): Metadata {
  return {
    title: scope ? scopes[scope].title : "Preventas",
    description: scope
      ? `Reserva las próximas preventas de ${scopes[scope].short} en la Posada del Hechicero, Valdivia.`
      : "Reserva las próximas preventas de Magic: The Gathering, Pokémon y juegos de mesa en la Posada del Hechicero, Valdivia.",
    alternates: { canonical: scope ? `/preventas/${scope}` : "/preventas" },
  };
}

const gridSizes = "(min-width: 1024px) 23vw, (min-width: 768px) 31vw, 46vw";
const chatUrl = instagramChatUrl(process.env.NEXT_PUBLIC_INSTAGRAM_URL);

export async function PreordersCatalog({ scope }: { scope?: PreorderScope }) {
  const keys: readonly ProductCatalogKey[] = scope ? [scope] : productCatalogKeys;
  const results = await Promise.all(keys.map(async catalog => [catalog, await getBoardGames(catalog)] as const));
  const failed = results.some(([, result]) => result.error);
  const catalogs: Partial<Record<ProductCatalogKey, CatalogProduct[]>> = Object.fromEntries(results.map(([catalog, result]) => [catalog, result.games]));
  const groups = preorderGroups(catalogs);
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);

  return (
    <section className="pdh-container py-12 sm:py-16" aria-labelledby="preventas-title">
      <div className="pdh-heading-rule">
        <p className="pdh-kicker">Catálogo · Tienda WPN</p>
        <h1 id="preventas-title" tabIndex={-1} className="pdh-display-xl mt-3">{scope ? scopes[scope].title : "Preventas"}</h1>
        <p className="mt-5 max-w-2xl text-base leading-7 text-muted-foreground">
          Asegura los próximos lanzamientos antes de que lleguen. Elige el producto, consúltanos por Instagram y reservamos el tuyo en la Posada.
        </p>
      </div>

      <nav aria-label="Preventas por juego" className="mt-7 flex flex-wrap gap-2">
        {[{ href: "/preventas", label: "Todas" }, ...preorderLinks].map(link => {
          const current = link.href === (scope ? `/preventas/${scope}` : "/preventas");
          return (
            <Link key={link.href} href={link.href} aria-current={current ? "page" : undefined}
              className={`rounded-full border px-4 py-2 text-sm font-bold ${current ? "border-primary bg-primary text-primary-foreground" : "border-input text-foreground hover:bg-secondary"}`}>
              {link.label}
            </Link>
          );
        })}
      </nav>

      {failed && <p role="alert" className="pdh-panel mt-7 p-6">Parte del catálogo no se pudo cargar. Inténtalo nuevamente en un momento.</p>}

      {total > 0 ? groups.map(group => (
        <section key={group.catalog} id={`preventas-${group.catalog}`} aria-labelledby={scope ? "preventas-title" : `preventas-${group.catalog}-title`} className={`scroll-mt-28 ${scope ? "mt-8" : "mt-10"}`}>
          {!scope && <h2 id={`preventas-${group.catalog}-title`} className="text-xl">{group.title}</h2>}
          <ul className="pdh-catalog-grid mt-4">
            {group.items.map(item => <li key={item.id} className="min-w-0"><ShelfCard item={item} sizes={gridSizes} /></li>)}
          </ul>
        </section>
      )) : !failed && (
        <div className="pdh-panel mt-8 grid gap-4 p-6 sm:grid-cols-[auto_1fr] sm:items-center sm:p-8">
          <CalendarClock className="size-10 text-ornament" strokeWidth={1.5} aria-hidden="true" />
          <div>
            <p className="text-lg font-bold">Por ahora no hay preventas{scope ? ` de ${scopes[scope].short}` : ""} publicadas.</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">Las anunciamos primero en Instagram. Escríbenos si buscas un lanzamiento en particular.</p>
          </div>
        </div>
      )}

      <div className="pdh-art pdh-starfield mt-12 grid gap-4 rounded-xl border border-white/10 p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-8">
        <div>
          <p className="font-display text-xl uppercase leading-tight [text-shadow:var(--sombra-texto-afiche)] sm:text-2xl">Reserva el tuyo en la Posada</p>
          <p className="mt-2 text-sm leading-6 text-brand-parchment/90">Te confirmamos disponibilidad, precio y fecha de llegada por Instagram.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={chatUrl} target="_blank" rel="noopener noreferrer" className="pdh-button-secondary"><MessageCircle className="size-4" aria-hidden="true" /> Escribir por Instagram</a>
          <Link href="/calendario" className="pdh-button-secondary">Ver prelanzamientos</Link>
        </div>
      </div>
    </section>
  );
}
