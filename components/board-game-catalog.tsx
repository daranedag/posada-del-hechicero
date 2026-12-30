"use client";

import { Slider } from "@base-ui/react/slider";
import { ArrowUp } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ShelfCard } from "@/components/product-shelf";
import { toShelfItem } from "@/lib/store-showcase";
import { boardGameAvailabilityLabels, boardGameSortOptions, filterBoardGames, productCatalogs, type CatalogProduct, type BoardGameSort, type ProductCatalogKey } from "@/lib/board-games";
const desktopQuery = "(min-width: 640px)";
const mobileBatchSize = 4;
const currencyFormat = { style: "currency", currency: "CLP" } as const;
const price = new Intl.NumberFormat("es-CL", currencyFormat);
type PriceRange = [min: number, max: number];
const initialFilters = { name: "", prices: null as PriceRange | null, sort: "recent" as BoardGameSort, availability: "", recentOnly: false };

function readFilters(search: string): typeof initialFilters {
  const params = new URLSearchParams(search);
  const sort = params.get("orden") ?? "", availability = params.get("disponibilidad") ?? "";
  const from = params.get("min"), to = params.get("max"), low = Number(from), high = Number(to);
  return { name: (params.get("q") ?? "").slice(0, 160), sort: Object.hasOwn(boardGameSortOptions, sort) ? sort as BoardGameSort : "recent", availability: Object.hasOwn(boardGameAvailabilityLabels, availability) ? availability : "", recentOnly: params.get("recientes") === "1", prices: from !== null && to !== null && Number.isSafeInteger(low) && Number.isSafeInteger(high) && low >= 0 && high >= low ? [low, high] : null };
}
function subscribeToFilters(callback: () => void) {
  window.addEventListener("popstate", callback); window.addEventListener("pdh-catalog-filters", callback);
  return () => { window.removeEventListener("popstate", callback); window.removeEventListener("pdh-catalog-filters", callback); };
}
function writeFilters(filters: typeof initialFilters) {
  const url = new URL(window.location.href);
  for (const key of ["q", "orden", "disponibilidad", "recientes", "min", "max"]) url.searchParams.delete(key);
  if (filters.name) url.searchParams.set("q", filters.name);
  if (filters.sort !== "recent") url.searchParams.set("orden", filters.sort);
  if (filters.availability) url.searchParams.set("disponibilidad", filters.availability);
  if (filters.recentOnly) url.searchParams.set("recientes", "1");
  if (filters.prices) { url.searchParams.set("min", String(filters.prices[0])); url.searchParams.set("max", String(filters.prices[1])); }
  window.history.replaceState(null, "", url); window.dispatchEvent(new Event("pdh-catalog-filters"));
}
const priceThumbClass = "size-5 rounded-full border-2 border-primary bg-background shadow-sm focus-within:z-10 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2";

function subscribeToViewport(onChange: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function getBatchSize() {
  return window.matchMedia(desktopQuery).matches ? 24 : mobileBatchSize;
}

function subscribeToScroll(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
}

function isScrolledDown() {
  return window.scrollY >= 320;
}

function BackToCatalogStart() {
  const visible = useSyncExternalStore(subscribeToScroll, isScrolledDown, () => false);
  if (!visible) return null;

  return (
    <button type="button" aria-label="Volver al inicio del catálogo" title="Volver al inicio del catálogo"
      className="pdh-button-primary fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-30 size-11 p-0 shadow-lg sm:right-6 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
      onClick={() => {
        document.getElementById("inicio-catalogo")?.focus({ preventScroll: true });
        window.scrollTo({ top: 0 });
      }}>
      <ArrowUp aria-hidden="true" className="size-5" />
    </button>
  );
}

export function BoardGameCatalog({ games, catalog }: { games: CatalogProduct[]; catalog: ProductCatalogKey }) {
  const { item, items } = productCatalogs[catalog];
  const search = useSyncExternalStore(subscribeToFilters, () => window.location.search, () => "");
  const filters = useMemo(() => readFilters(search), [search]);
  const [showFilters, setShowFilters] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(0);
  const batchSize = useSyncExternalStore(subscribeToViewport, getBatchSize, () => mobileBatchSize);
  const loadMoreButton = useRef<HTMLButtonElement>(null);
  const priceBounds = useMemo<PriceRange | null>(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const game of games) {
      if (game.price_clp === null) continue;
      min = Math.min(min, game.price_clp);
      max = Math.max(max, game.price_clp);
    }
    return min <= max ? [min, max] : null;
  }, [games]);
  const priceRange = useMemo<PriceRange | null>(() => {
    if (!priceBounds) return null;
    const [min, max] = priceBounds;
    const [from, to] = filters.prices ?? priceBounds;
    return [Math.max(min, Math.min(from, max)), Math.max(min, Math.min(to, max))];
  }, [filters.prices, priceBounds]);
  const min = priceRange && priceRange[0] !== priceBounds?.[0] ? priceRange[0] : null;
  const max = priceRange && priceRange[1] !== priceBounds?.[1] ? priceRange[1] : null;
  const hasPriceRange = priceBounds && priceRange && priceBounds[0] < priceBounds[1];

  const matching = useMemo(() => filterBoardGames(games, {
    name: filters.name, min, max, sort: filters.sort, availability: filters.availability, recentOnly: filters.recentOnly,
  }), [games, filters.name, filters.sort, filters.availability, filters.recentOnly, min, max]);

  const visibleCount = Math.min(matching.length, Math.max(batchSize, visibleLimit));
  const hasMore = visibleCount < matching.length;
  const loadMore = useCallback(() => {
    const nextLimit = Math.min(matching.length, visibleCount + batchSize);
    setVisibleLimit(current => Math.max(current, nextLimit));
  }, [batchSize, matching.length, visibleCount]);

  useEffect(() => {
    const button = loadMoreButton.current;
    if (!hasMore || !button || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) loadMore();
    }, { rootMargin: "0px 0px 240px 0px" });
    observer.observe(button);
    return () => observer.disconnect();
  }, [hasMore, loadMore, matching]);

  function setFilter<Key extends keyof typeof filters>(key: Key, value: (typeof filters)[Key]) {
    writeFilters({ ...filters, [key]: value });
    setVisibleLimit(0);
  }

  return (
    <>
      <section aria-label="Filtros del catálogo" className="pdh-panel mt-8 grid gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:items-end">
        <label className="grid min-w-0 gap-2">
          <span className="pdh-label">Nombre del {item}</span>
          <input className="pdh-input min-w-0" type="search" placeholder="Buscar por nombre"
            value={filters.name} onChange={event => setFilter("name", event.target.value)} />
        </label>
        <label className="grid min-w-0 gap-2">
          <span className="pdh-label">Ordenar por</span>
          <select className="pdh-input min-w-0" value={filters.sort}
            onChange={event => setFilter("sort", event.target.value as BoardGameSort)}>
            {Object.entries(boardGameSortOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <button type="button" className="pdh-button-secondary sm:col-span-2 lg:hidden" aria-expanded={showFilters} aria-controls="opciones-catalogo" onClick={() => setShowFilters(v => !v)}>{showFilters ? "Ocultar filtros" : "Más filtros"}{filters.availability || filters.recentOnly || filters.prices ? " (activos)" : ""}</button>
        <div id="opciones-catalogo" className={`sm:col-span-2 gap-4 lg:grid lg:grid-cols-3 ${showFilters ? "grid" : "hidden"}`}>
          <div className="grid min-w-0 gap-2" role="group" aria-label="Rango de precios en pesos chilenos">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <span className="pdh-label">Rango de precios</span>
            {hasPriceRange && (
              <span className="text-sm tabular-nums text-muted-foreground">{price.format(priceRange[0])} – {price.format(priceRange[1])}</span>
            )}
          </div>
          {hasPriceRange ? (
            <Slider.Root className="px-3" min={priceBounds[0]} max={priceBounds[1]} value={priceRange}
              locale="es-CL" format={currencyFormat} largeStep={1000} thumbCollisionBehavior="none"
              onValueChange={next => setFilter("prices", next[0] === priceBounds[0] && next[1] === priceBounds[1] ? null : next)}>
              <Slider.Control className="flex h-11 w-full cursor-pointer touch-none select-none items-center">
                <Slider.Track className="relative h-1.5 w-full rounded-full bg-input">
                  <Slider.Indicator className="rounded-full bg-primary" />
                  <Slider.Thumb index={0} getAriaLabel={() => "Precio desde"} className={priceThumbClass} />
                  <Slider.Thumb index={1} getAriaLabel={() => "Precio hasta"} className={priceThumbClass} />
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>
          ) : (
            <p className="flex h-11 items-center text-sm text-muted-foreground">
              {priceBounds ? `Precio único: ${price.format(priceBounds[0])}` : "No hay precios publicados."}
            </p>
          )}
        </div>
          <label className="grid gap-2"><span className="pdh-label">Disponibilidad</span><select className="pdh-input" value={filters.availability} onChange={e => setFilter("availability", e.target.value)}><option value="">Todas</option>{Object.entries(boardGameAvailabilityLabels).map(([key, label]) => <option key={key} value={key}>{key === "disponible" ? "Compra online" : label}</option>)}</select></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={filters.recentOnly} onChange={e => setFilter("recentOnly", e.target.checked)} /> Solo recién agregados</label>
        </div>
        <button type="button" className="pdh-button-secondary h-11 self-end" onClick={() => {
          writeFilters(initialFilters);
          setVisibleLimit(0);
        }}>
          Limpiar filtros
        </button>
      </section>
      {matching.length > 0 ? (
        <section aria-label="Resultados del catálogo" className="mt-6 grid gap-5">
          <p role="status" className="text-sm text-muted-foreground">
            Mostrando {visibleCount} de {matching.length} {matching.length === 1 ? item : items}
          </p>
          <ul className="pdh-catalog-grid">
            {matching.slice(0, visibleCount).map(game => <li key={game.id} className="min-w-0"><ShelfCard item={toShelfItem(catalog, game)} sizes="(min-width: 1024px) 23vw, (min-width: 640px) 31vw, 46vw" /></li>)}
          </ul>
          {hasMore && (
            <button ref={loadMoreButton} type="button" className="pdh-button-secondary justify-self-center" onClick={loadMore}>
              Mostrar más {items}
            </button>
          )}
        </section>
      ) : (
        <p role="status" className="pdh-panel mt-6 p-6 text-muted-foreground">No encontramos {items} con esos filtros.</p>
      )}
      <BackToCatalogStart />
    </>
  );
}
