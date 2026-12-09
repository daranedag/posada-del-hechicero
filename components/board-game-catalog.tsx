"use client";

import { Slider } from "@base-ui/react/slider";
import { ArrowUp } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BoardGameGallery } from "@/components/board-game-gallery";
import Link from "next/link";
import { AddToConsultButton } from "@/components/consult-cart";
import { AddToCartButton } from "@/components/shop-cart";
import { canBuyOnline } from "@/lib/shop";
import { FavoriteButton } from "@/components/mi-posada/favorite-button";
import { InstagramMessageButton } from "@/components/instagram-message-button";
import { formatClp, productHref } from "@/lib/store-showcase";
import {
  boardGameAvailabilityLabels, boardGameSortOptions, filterBoardGames, productCatalogs, stockAvailability, type BoardGame, type BoardGameSort, type ProductCatalogKey,
} from "@/lib/board-games";

const desktopQuery = "(min-width: 640px)";
const mobileBatchSize = 4;
const currencyFormat = { style: "currency", currency: "CLP" } as const;
const price = new Intl.NumberFormat("es-CL", currencyFormat);
type PriceRange = [min: number, max: number];
const initialFilters = { name: "", prices: null as PriceRange | null, sort: "name" as BoardGameSort };

const priceThumbClass = "size-5 rounded-full border-2 border-primary bg-background shadow-sm focus-within:z-10 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2";

const availabilityClass = {
  disponible: "bg-secondary text-success",
  agotado: "bg-secondary text-destructive",
  por_encargo: "bg-secondary text-link",
  preventa: "bg-brand-plum text-white",
  consultar: "bg-secondary text-secondary-foreground",
};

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

function GameCard({ game, catalog }: { game: BoardGame; catalog: ProductCatalogKey }) {
  const { gameSystem, item, title } = productCatalogs[catalog];
  const isBoardGame = catalog === "juegos-de-mesa";
  const productLabel = isBoardGame ? "juego de mesa" : gameSystem ? `${item} de ${title}` : item;
  const availability = stockAvailability(game.availability, game.stock);
  return (
    <article className="pdh-panel pdh-catalog-card">
      <BoardGameGallery name={game.name} images={isBoardGame ? game.images.slice(0, 2) : game.images} />
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 lg:p-6">
        <div className="flex flex-wrap gap-1.5">
          {game.recent && <span className="pdh-product-badge max-w-full break-words bg-brand-gold text-brand-night">Recién agregado</span>}
          <span className={`pdh-product-badge max-w-full break-words ${availabilityClass[availability]}`}>
            {boardGameAvailabilityLabels[availability]}
          </span>
        </div>
        {game.stock !== null && <p className="text-xs text-muted-foreground">Stock: {game.stock} {game.stock === 1 ? "unidad" : "unidades"}</p>}
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 break-words text-lg"><Link href={productHref(game)} prefetch={false} className="text-foreground hover:text-link hover:underline">{game.name}</Link></h3>
          <FavoriteButton item={{ type: "product", id: game.id }} name={game.name} iconOnly />
        </div>
        {isBoardGame && <dl className="flex flex-wrap gap-x-3 gap-y-2 text-xs sm:text-sm">
          {game.players && <div><dt className="text-muted-foreground">Jugadores</dt><dd className="font-bold">{game.players}</dd></div>}
          {game.duration && <div><dt className="text-muted-foreground">Duración</dt><dd className="font-bold">{game.duration}</dd></div>}
          {game.recommended_age !== null && <div><dt className="text-muted-foreground">Edad recomendada</dt><dd className="font-bold">{game.recommended_age}+ años</dd></div>}
        </dl>}
        <p className="break-words text-sm leading-6 text-muted-foreground">{game.description}</p>
        <div className="mt-auto grid gap-3 pt-1">
          {game.price_clp !== null && <p className="pdh-product-price">{price.format(game.price_clp)}</p>}
          {canBuyOnline(game) && <AddToCartButton className="w-full px-2 text-xs sm:text-sm"
            product={{ id: game.id, name: game.name, price: game.price_clp!, max: game.stock!, href: productHref(game) }} />}
          <InstagramMessageButton label="Consultar por Instagram" accessibleLabel={`Consultar por ${game.name} en Instagram`}
            message={`Hola, quisiera consultar por el ${productLabel} «${game.name}». ¿Me pueden contar sobre su disponibilidad?`} />
          <AddToConsultButton className="pdh-consult-button w-full px-2 text-xs sm:text-sm" item={{ id: game.id, name: game.name, kind: title, price: formatClp(game.price_clp) }} />
        </div>
      </div>
    </article>
  );
}

export function BoardGameCatalog({ games, catalog }: { games: BoardGame[]; catalog: ProductCatalogKey }) {
  const { item, items } = productCatalogs[catalog];
  const [filters, setFilters] = useState(initialFilters);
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
    name: filters.name, min, max, sort: filters.sort,
  }), [games, filters.name, filters.sort, min, max]);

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
    setFilters(previous => ({ ...previous, [key]: value }));
    setVisibleLimit(0);
  }

  return (
    <>
      <section aria-label="Filtros del catálogo" className="pdh-panel mt-8 grid gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1.5fr)_auto] lg:items-end">
        <label className="grid min-w-0 gap-2">
          <span className="pdh-label">Nombre del {item}</span>
          <input className="pdh-input min-w-0" type="search" placeholder="Buscar por nombre"
            value={filters.name} onChange={event => setFilter("name", event.target.value)} />
        </label>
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
        <label className="grid min-w-0 gap-2">
          <span className="pdh-label">Ordenar por</span>
          <select className="pdh-input min-w-0" value={filters.sort}
            onChange={event => setFilter("sort", event.target.value as BoardGameSort)}>
            {Object.entries(boardGameSortOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <button type="button" className="pdh-button-secondary h-11 self-end" onClick={() => {
          setFilters(initialFilters);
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
            {matching.slice(0, visibleCount).map(game => <li key={game.id} className="min-w-0"><GameCard game={game} catalog={catalog} /></li>)}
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
