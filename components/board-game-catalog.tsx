"use client";

import { Slider } from "@base-ui/react/slider";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BoardGameGallery } from "@/components/board-game-gallery";
import { InstagramMessageButton } from "@/components/instagram-message-button";
import {
  boardGameAvailabilityLabels, boardGamePageNumbers, boardGameSortOptions, filterBoardGames, type BoardGame, type BoardGameSort,
} from "@/lib/board-games";

const desktopQuery = "(min-width: 640px)";
const currencyFormat = { style: "currency", currency: "CLP" } as const;
const price = new Intl.NumberFormat("es-CL", currencyFormat);
type PriceRange = [min: number, max: number];
const initialFilters = { name: "", prices: null as PriceRange | null, sort: "name" as BoardGameSort };

const priceThumbClass = "size-5 rounded-full border-2 border-primary bg-background shadow-sm focus-within:z-10 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2";

const availabilityClass = {
  disponible: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  agotado: "bg-secondary text-secondary-foreground",
  por_encargo: "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-200",
  preventa: "bg-secondary text-secondary-foreground",
  consultar: "bg-secondary text-secondary-foreground",
};

function subscribeToViewport(onChange: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function pageSize() {
  return window.matchMedia(desktopQuery).matches ? 24 : 3;
}

function GameCard({ game }: { game: BoardGame }) {
  return (
    <article className="pdh-panel flex h-full flex-col overflow-hidden">
      <BoardGameGallery name={game.name} images={game.images} />
      <div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
        <span className={`w-fit rounded-full px-3 py-1 text-xs font-bold ${availabilityClass[game.availability]}`}>
          {boardGameAvailabilityLabels[game.availability]}
        </span>
        <h2 className="break-words text-3xl leading-none">{game.name}</h2>
        <dl className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {game.players && <div><dt className="text-muted-foreground">Jugadores</dt><dd className="font-bold">{game.players}</dd></div>}
          {game.duration && <div><dt className="text-muted-foreground">Duración</dt><dd className="font-bold">{game.duration}</dd></div>}
          {game.recommended_age !== null && <div><dt className="text-muted-foreground">Edad recomendada</dt><dd className="font-bold">{game.recommended_age}+ años</dd></div>}
        </dl>
        <p className="break-words text-sm leading-6 text-muted-foreground">{game.description}</p>
        <div className="mt-auto grid gap-3 pt-1">
          {game.price_clp !== null && <p className="text-lg font-extrabold">{price.format(game.price_clp)}</p>}
          <InstagramMessageButton label="Consultar" accessibleLabel={`Consultar por ${game.name} en Instagram`}
            message={`Hola, quisiera consultar por el juego de mesa «${game.name}». ¿Me pueden contar sobre su disponibilidad?`} />
        </div>
      </div>
    </article>
  );
}

function Pagination({ position, page, pages, onChange }: {
  position: "superior" | "inferior";
  page: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  const buttonSize = "h-10 min-w-7 shrink-0 px-1 tabular-nums sm:min-w-10";
  const arrowClass = `pdh-button-secondary ${buttonSize} disabled:pointer-events-none disabled:opacity-50`;

  return (
    <nav aria-label={`Paginación ${position} del catálogo`} className="flex flex-wrap items-center justify-center gap-0.5 sm:gap-1.5">
      <button type="button" className={arrowClass} aria-label="Página anterior"
        disabled={page === 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft aria-hidden="true" className="size-5" />
      </button>
      {boardGamePageNumbers(page, pages).map((number, index) => number === null ? (
        <span key={`gap-${index}`} aria-hidden="true" className="mx-0.5 text-sm text-muted-foreground">…</span>
      ) : (
        <button key={number} type="button" aria-label={`Página ${number}`} aria-current={number === page ? "page" : undefined}
          className={`${number === page ? "pdh-button-primary" : "pdh-button-secondary"} ${buttonSize}`}
          onClick={() => onChange(number)}>
          {number}
        </button>
      ))}
      <button type="button" className={arrowClass} aria-label="Página siguiente"
        disabled={page === pages} onClick={() => onChange(page + 1)}>
        <ChevronRight aria-hidden="true" className="size-5" />
      </button>
    </nav>
  );
}

export function BoardGameCatalog({ games }: { games: BoardGame[] }) {
  const [filters, setFilters] = useState(initialFilters);
  const [offset, setOffset] = useState(0);
  const perPage = useSyncExternalStore(subscribeToViewport, pageSize, () => 3);
  const results = useRef<HTMLDivElement>(null);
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

  const pages = Math.max(1, Math.ceil(matching.length / perPage));
  const page = Math.min(pages, Math.floor(offset / perPage) + 1);
  const start = (page - 1) * perPage;

  function setFilter<Key extends keyof typeof filters>(key: Key, value: (typeof filters)[Key]) {
    setFilters(previous => ({ ...previous, [key]: value }));
    setOffset(0);
  }

  function goToPage(nextPage: number, fromBottom = false) {
    if (nextPage === page) return;
    setOffset((nextPage - 1) * perPage);
    if (fromBottom) {
      results.current?.focus({ preventScroll: true });
      results.current?.scrollIntoView({ block: "start" });
    }
  }

  return (
    <>
      <section aria-label="Filtros del catálogo" className="pdh-panel mt-8 grid gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1.5fr)_auto] lg:items-end">
        <label className="grid min-w-0 gap-2">
          <span className="pdh-label">Nombre del juego</span>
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
          setOffset(0);
        }}>
          Limpiar filtros
        </button>
      </section>
      {matching.length > 0 ? (
        <div ref={results} tabIndex={-1} role="region" aria-label="Resultados del catálogo" className="mt-6 grid scroll-mt-28 gap-5">
          <p role="status" className="text-sm text-muted-foreground">
            Mostrando {start + 1}–{Math.min(start + perPage, matching.length)} de {matching.length} {matching.length === 1 ? "juego" : "juegos"}
          </p>
          {pages > 1 && <Pagination position="superior" page={page} pages={pages} onChange={goToPage} />}
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {matching.slice(start, start + perPage).map(game => <li key={game.id} className="min-w-0"><GameCard game={game} /></li>)}
          </ul>
          {pages > 1 && <Pagination position="inferior" page={page} pages={pages} onChange={next => goToPage(next, true)} />}
        </div>
      ) : (
        <p role="status" className="pdh-panel mt-6 p-6 text-muted-foreground">No encontramos juegos con esos filtros.</p>
      )}
    </>
  );
}
