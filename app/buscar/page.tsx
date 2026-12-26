import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { ShelfCard } from "@/components/product-shelf";
import { searchPublicProducts } from "@/lib/data/board-games";
import { searchPokemonSingles } from "@/lib/data/pokemon-singles";
import { magicSinglesUrl, pokemonSinglesPath, parseCardFilters, cardSorts, type CardSearchParams } from "@/lib/pokemon-singles";
import { searchWords, singleShelfItem } from "@/lib/store-showcase";

export const metadata: Metadata = {
  title: "Buscar",
  description: "Busca juegos de mesa, productos de Magic y Pokémon, singles y accesorios en la Posada del Hechicero.",
  robots: { index: false, follow: true },
};
export const dynamic = "force-dynamic";

const gridSizes = "(min-width: 1024px) 23vw, (min-width: 640px) 31vw, 46vw";
const pageSize = 24;

type ResultGroup = "productos" | "cartas";
type SearchParams = CardSearchParams;

function pageNumber(value: string | string[] | undefined) {
  const page = typeof value === "string" ? Number(value) : 1;
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

function ResultPagination({ criteria, pages, group, total }: {
  criteria: string;
  pages: Record<ResultGroup, number>;
  group: ResultGroup;
  total: number;
}) {
  const page = pages[group];
  const lastPage = Math.ceil(total / pageSize);
  if (lastPage <= 1) return null;

  function href(target: number) {
    const next = { ...pages, [group]: target };
    const params = new URLSearchParams(criteria);
    if (next.productos > 1) params.set("productos", String(next.productos));
    if (next.cartas > 1) params.set("cartas", String(next.cartas));
    return `/buscar?${params}#resultados-${group}`;
  }

  return (
    <nav aria-label={`Páginas de ${group}`} className="mt-6 flex flex-wrap items-center justify-center gap-3">
      {page > 1 && <Link href={href(page - 1)} prefetch={false} className="pdh-button-secondary"><ChevronLeft className="size-4" aria-hidden="true" /> Anterior</Link>}
      <span className="text-sm font-semibold">Página {page} de {lastPage}</span>
      {page < lastPage && <Link href={href(page + 1)} prefetch={false} className="pdh-button-secondary">Siguiente <ChevronRight className="size-4" aria-hidden="true" /></Link>}
    </nav>
  );
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const { q, productos, cartas } = raw;
  const filters = parseCardFilters(raw);
  const query = (typeof q === "string" ? q : "").trim().slice(0, 80);
  const words = searchWords(query);
  const shouldSearch = query.length >= 2 && words.length > 0;

  const [productResult, singlesResult] = shouldSearch ? await Promise.all([
    searchPublicProducts(words, pageNumber(productos), pageSize, filters),
    searchPokemonSingles(words, pageNumber(cartas), pageSize, filters),
  ]) : [null, null] as const;
  const criteria = new URLSearchParams({ q: query });
  if (filters.min !== null) criteria.set("min", String(filters.min));
  if (filters.max !== null) criteria.set("max", String(filters.max));
  if (filters.onlineOnly) criteria.set("online", "1");
  if (filters.sort !== "name") criteria.set("orden", filters.sort);
  const pages = {
    productos: productResult?.page ?? 1,
    cartas: singlesResult?.page ?? 1,
  };
  const visibleProducts = productResult?.items ?? [];
  const productTotal = productResult?.total ?? 0;
  const singles = singlesResult?.cards.map(singleShelfItem) ?? [];
  const total = productTotal + (singlesResult?.total ?? 0);
  const failed = productResult?.error || singlesResult?.error;

  return (
    <section className="pdh-container py-10 sm:py-14" aria-labelledby="search-title">
      <div className="pdh-heading-rule max-w-3xl">
        <p className="pdh-kicker">Tienda de la Posada</p>
        <h1 id="search-title" className="mt-3 pdh-display-xl">Buscar</h1>
      </div>

      <form action="/buscar" role="search" className="pdh-panel mt-7 grid gap-3 p-4">
        <div className="flex items-center gap-2">
        <label htmlFor="buscar-q" className="sr-only">Buscar productos y cartas</label>
        <Search className="ml-2 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input id="buscar-q" name="q" type="search" defaultValue={query} autoFocus={!query} minLength={2} maxLength={80}
          placeholder="Ej.: Catan, Commander, Charizard, fundas…" className="h-11 min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-muted-foreground" />
        <button type="submit" className="pdh-button-primary">Buscar</button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="grid gap-1 text-sm">Ordenar<select name="orden" defaultValue={filters.sort} className="pdh-input">{Object.entries(cardSorts).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="grid gap-1 text-sm">Precio mínimo (CLP)<input name="min" type="number" min={0} max={2147483647} defaultValue={filters.min ?? ""} className="pdh-input" /></label>
          <label className="grid gap-1 text-sm">Precio máximo (CLP)<input name="max" type="number" min={0} max={2147483647} defaultValue={filters.max ?? ""} className="pdh-input" /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="online" value="1" defaultChecked={filters.onlineOnly} /> Solo compra online</label>
        </div>
      </form>

      {shouldSearch && (
        <p role="status" className="mt-6 text-sm text-muted-foreground">
          {failed && total === 0 ? "No pudimos completar la búsqueda. Inténtalo nuevamente en un momento."
            : total === 0 ? `No encontramos resultados para «${query}».`
              : `${total} ${total === 1 ? "resultado" : "resultados"} para «${query}».${failed ? " Parte del catálogo no se pudo cargar." : ""}`}
        </p>
      )}
      {total > 0 && <nav aria-label="Grupos de resultados" className="mt-4 flex flex-wrap gap-2">{productTotal > 0 && <a className="pdh-button-secondary" href="#resultados-productos">Productos ({productTotal})</a>}{!!singlesResult?.total && <a className="pdh-button-secondary" href="#resultados-cartas">Singles Pokémon ({singlesResult.total})</a>}</nav>}

      {visibleProducts.length > 0 && (
        <section id="resultados-productos" aria-labelledby="productos-titulo" className="mt-8 scroll-mt-28">
          <h2 id="productos-titulo" className="text-xl">Productos ({productTotal})</h2>
          <ul className="pdh-catalog-grid mt-4">
            {visibleProducts.map(item => <li key={item.id} className="min-w-0"><ShelfCard item={item} sizes={gridSizes} /></li>)}
          </ul>
          <ResultPagination criteria={criteria.toString()} pages={pages} group="productos" total={productTotal} />
        </section>
      )}

      {singlesResult && singles.length > 0 && (
        <section id="resultados-cartas" aria-labelledby="cartas-titulo" className="mt-10 scroll-mt-28">
          <h2 id="cartas-titulo" className="text-xl">Singles Pokémon ({singlesResult.total})</h2>
          <ul className="pdh-catalog-grid mt-4">
            {singles.map(item => <li key={item.id} className="min-w-0"><ShelfCard item={item} sizes={gridSizes} /></li>)}
          </ul>
          <ResultPagination criteria={criteria.toString()} pages={pages} group="cartas" total={singlesResult.total} />
        </section>
      )}

      {shouldSearch && (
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
