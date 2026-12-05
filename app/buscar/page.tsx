import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { ShelfCard } from "@/components/product-shelf";
import type { BoardGame, ProductCatalogKey } from "@/lib/board-games";
import { productCatalogKeys } from "@/lib/board-games";
import { getBoardGames } from "@/lib/data/board-games";
import { getPokemonSingles } from "@/lib/data/pokemon-singles";
import { magicSinglesUrl, parseCardFilters, pokemonSinglesPath } from "@/lib/pokemon-singles";
import { productSearchItems, singleShelfItems } from "@/lib/store-showcase";

export const metadata: Metadata = {
  title: "Buscar",
  description: "Busca juegos de mesa, productos de Magic y Pokémon, singles y accesorios en la Posada del Hechicero.",
  robots: { index: false, follow: true },
};
export const dynamic = "force-dynamic";

const gridSizes = "(min-width: 1024px) 23vw, (min-width: 640px) 31vw, 46vw";

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const query = (typeof q === "string" ? q : "").trim().slice(0, 80);

  let products: ReturnType<typeof productSearchItems> = [];
  let singles: ReturnType<typeof singleShelfItems> = [];
  let failed = false;
  if (query.length >= 2) {
    const [catalogResults, singlesResult] = await Promise.all([
      Promise.all(productCatalogKeys.map(async catalog => {
        const result = await getBoardGames(catalog);
        if (result.error) failed = true;
        return [catalog, result.games] as const;
      })),
      getPokemonSingles(parseCardFilters({ q: query, stock: "1" })),
    ]);
    if (singlesResult.error) failed = true;
    const catalogs: Partial<Record<ProductCatalogKey, BoardGame[]>> = Object.fromEntries(catalogResults);
    products = productSearchItems(catalogs, query);
    singles = singleShelfItems(singlesResult.cards, 24);
  }
  const total = products.length + singles.length;

  return (
    <section className="pdh-container py-10 sm:py-14" aria-labelledby="search-title">
      <div className="pdh-heading-rule max-w-3xl">
        <p className="pdh-kicker">Tienda de la Posada</p>
        <h1 id="search-title" className="mt-3 pdh-display-xl">Buscar</h1>
      </div>

      <form action="/buscar" role="search" className="pdh-panel mt-7 flex max-w-3xl items-center gap-2 p-2">
        <label htmlFor="buscar-q" className="sr-only">Buscar productos y cartas</label>
        <Search className="ml-2 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input id="buscar-q" name="q" type="search" defaultValue={query} autoFocus={!query} minLength={2} maxLength={80}
          placeholder="Ej.: Catan, Commander, Charizard, fundas…" className="h-11 min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-muted-foreground" />
        <button type="submit" className="pdh-button-primary">Buscar</button>
      </form>

      {query.length >= 2 && (
        <p role="status" className="mt-6 text-sm text-muted-foreground">
          {total === 0 ? `No encontramos resultados para «${query}».` : `${total} ${total === 1 ? "resultado" : "resultados"} para «${query}».`}
          {failed && " Parte del catálogo no se pudo cargar; inténtalo nuevamente en un momento."}
        </p>
      )}

      {products.length > 0 && (
        <section aria-labelledby="resultados-productos" className="mt-8">
          <h2 id="resultados-productos" className="text-xl">Productos</h2>
          <ul className="pdh-catalog-grid mt-4">
            {products.map(item => <li key={item.id} className="min-w-0"><ShelfCard item={item} sizes={gridSizes} /></li>)}
          </ul>
        </section>
      )}

      {singles.length > 0 && (
        <section aria-labelledby="resultados-singles" className="mt-10">
          <h2 id="resultados-singles" className="text-xl">Singles Pokémon</h2>
          <ul className="pdh-catalog-grid mt-4">
            {singles.map(item => <li key={item.id} className="min-w-0"><ShelfCard item={item} sizes={gridSizes} /></li>)}
          </ul>
        </section>
      )}

      {query.length >= 2 && (
        <div className="pdh-panel mt-10 grid gap-3 p-5 text-sm sm:grid-cols-[1fr_auto] sm:items-center">
          <p className="text-muted-foreground">¿Buscas una carta de Magic? Nuestro inventario de singles está en Scry. ¿No encuentras algo? Escríbenos y lo buscamos.</p>
          <div className="flex flex-wrap gap-2">
            <a href={magicSinglesUrl} target="_blank" rel="noopener noreferrer" className="pdh-button-secondary">Singles Magic en Scry</a>
            <Link href={pokemonSinglesPath} className="pdh-button-secondary">Singles Pokémon</Link>
          </div>
        </div>
      )}
    </section>
  );
}
