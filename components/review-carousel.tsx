"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";

const arrowClass = "grid size-11 shrink-0 place-items-center rounded-full border border-input bg-card text-foreground transition hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-35";

export function ReviewCarousel({ children, count }: { children: ReactNode; count: number }) {
  const track = useRef<HTMLUListElement>(null);
  const trackId = useId();
  const [index, setIndex] = useState(0);

  function slideWidth(element: HTMLUListElement) {
    const first = element.children[0] as HTMLElement | undefined;
    const second = element.children[1] as HTMLElement | undefined;
    return first && second ? second.offsetLeft - first.offsetLeft : 0;
  }

  const update = useCallback(() => {
    const element = track.current;
    if (!element) return;
    const width = slideWidth(element);
    if (width > 0) setIndex(Math.max(0, Math.min(count - 1, Math.round(element.scrollLeft / width))));
  }, [count]);

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [update]);

  function step(direction: -1 | 1) {
    const element = track.current;
    if (!element) return;
    const width = slideWidth(element);
    if (width <= 0) return;
    const target = Math.max(0, Math.min(count - 1, index + direction));
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollTo({ left: target * width, behavior: reducedMotion ? "auto" : "smooth" });
  }

  return (
    <div className="flex w-full min-w-0 max-w-full flex-col">
      {count > 1 && (
        <div className="mb-3 flex items-center justify-between gap-2 sm:hidden">
          <p className="text-xs font-semibold text-muted-foreground">Desliza para ver más</p>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" className={arrowClass} aria-label="Opinión anterior" aria-controls={trackId} disabled={index === 0} onClick={() => step(-1)}>
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
            <span className="min-w-12 text-center text-xs font-bold tabular-nums" aria-live="polite" aria-atomic="true"><span className="sr-only">Opinión </span>{index + 1} de {count}</span>
            <button type="button" className={arrowClass} aria-label="Opinión siguiente" aria-controls={trackId} disabled={index >= count - 1} onClick={() => step(1)}>
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
      <ul id={trackId} ref={track} onScroll={update} aria-label="Opiniones destacadas de Google"
        className="pdh-shelf-track flex w-full min-w-0 max-w-full flex-1 snap-x snap-mandatory gap-4 overflow-x-auto pb-2 max-sm:[contain:inline-size] sm:grid sm:snap-none sm:grid-cols-2 sm:overflow-visible sm:pb-0 xl:grid-cols-3">
        {children}
      </ul>
    </div>
  );
}
