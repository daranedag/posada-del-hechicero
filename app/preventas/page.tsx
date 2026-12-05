import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, MessageCircle } from "lucide-react";
import { ShelfCard } from "@/components/product-shelf";
import type { BoardGame, ProductCatalogKey } from "@/lib/board-games";
import { productCatalogKeys } from "@/lib/board-games";
import { instagramChatUrl } from "@/lib/contact";
import { getBoardGames } from "@/lib/data/board-games";
import { preorderGroups } from "@/lib/store-showcase";

export const metadata: Metadata = {
  title: "Preventas",
  description: "Reserva las próximas preventas de Magic: The Gathering, Pokémon y juegos de mesa en la Posada del Hechicero, Valdivia.",
  alternates: { canonical: "/preventas" },
};
export const dynamic = "force-dynamic";

const gridSizes = "(min-width: 1024px) 23vw, (min-width: 768px) 31vw, 46vw";
const chatUrl = instagramChatUrl(process.env.NEXT_PUBLIC_INSTAGRAM_URL);

export default async function PreordersPage() {
  const results = await Promise.all(productCatalogKeys.map(async catalog => [catalog, await getBoardGames(catalog)] as const));
  const failed = results.some(([, result]) => result.error);
  const catalogs: Partial<Record<ProductCatalogKey, BoardGame[]>> = Object.fromEntries(results.map(([catalog, result]) => [catalog, result.games]));
  const groups = preorderGroups(catalogs);
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);

  return (
    <section className="pdh-container py-12 sm:py-16" aria-labelledby="preventas-title">
      <div className="pdh-heading-rule">
        <p className="pdh-kicker">Catálogo · Tienda WPN</p>
        <h1 id="preventas-title" tabIndex={-1} className="pdh-display-xl mt-3">Preventas</h1>
        <p className="mt-5 max-w-2xl text-base leading-7 text-muted-foreground">
          Asegura los próximos lanzamientos antes de que lleguen. Elige el producto, consúltanos por Instagram y reservamos el tuyo en la Posada.
        </p>
      </div>

      {groups.length > 1 && (
        <nav aria-label="Juegos con preventas" className="mt-7 flex flex-wrap gap-2">
          {groups.map(group => (
            <a key={group.catalog} href={`#preventas-${group.catalog}`} className="rounded-full border border-input px-4 py-2 text-sm font-bold text-foreground hover:bg-secondary">
              {group.title} <span className="text-muted-foreground">({group.items.length})</span>
            </a>
          ))}
        </nav>
      )}

      {failed && <p role="alert" className="pdh-panel mt-7 p-6">Parte del catálogo no se pudo cargar. Inténtalo nuevamente en un momento.</p>}

      {total > 0 ? groups.map(group => (
        <section key={group.catalog} id={`preventas-${group.catalog}`} aria-labelledby={`preventas-${group.catalog}-title`} className="mt-10 scroll-mt-28">
          <h2 id={`preventas-${group.catalog}-title`} className="text-xl">{group.title}</h2>
          <ul className="pdh-catalog-grid mt-4">
            {group.items.map(item => <li key={item.id} className="min-w-0"><ShelfCard item={item} sizes={gridSizes} /></li>)}
          </ul>
        </section>
      )) : !failed && (
        <div className="pdh-panel mt-8 grid gap-4 p-6 sm:grid-cols-[auto_1fr] sm:items-center sm:p-8">
          <CalendarClock className="size-10 text-ornament" strokeWidth={1.5} aria-hidden="true" />
          <div>
            <p className="text-lg font-bold">Por ahora no hay preventas publicadas.</p>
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
          <Link href="/#calendario" className="pdh-button-secondary">Ver prelanzamientos</Link>
        </div>
      </div>
    </section>
  );
}
