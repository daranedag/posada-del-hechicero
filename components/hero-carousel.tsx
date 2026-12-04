"use client";

import Image from "@/components/site-image";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { SiteMedia } from "@/lib/data/site-content";

const rotationInterval = 7000;
const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
const carouselButton = "grid size-11 shrink-0 place-items-center rounded-full bg-black/55 text-white hover:bg-black/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

function subscribeToMotionPreference(onChange: () => void) {
  const query = window.matchMedia(reducedMotionQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function prefersReducedMotion() {
  return window.matchMedia(reducedMotionQuery).matches;
}

export function HeroCarousel({ photos, background, sizes }: {
  photos: Pick<SiteMedia, "id" | "image_url" | "alt_text" | "caption">[];
  background: boolean;
  sizes: string;
}) {
  const [index, setIndex] = useState(0);
  const [rotation, setRotation] = useState<"auto" | "playing" | "paused">("auto");
  const [hovered, setHovered] = useState(false);
  const reducedMotion = useSyncExternalStore(subscribeToMotionPreference, prefersReducedMotion, () => true);
  const playing = rotation === "playing" || (rotation === "auto" && !reducedMotion);
  const current = photos[index];

  useEffect(() => {
    if (!playing || hovered) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setIndex(previous => (previous + 1) % photos.length);
    }, rotationInterval);
    return () => window.clearInterval(timer);
  }, [playing, hovered, photos.length]);

  function step(direction: -1 | 1) {
    setRotation("paused");
    setIndex(previous => (previous + direction + photos.length) % photos.length);
  }

  return (
    <div
      role="group"
      aria-roledescription="carrusel"
      aria-label="Fotos de la portada"
      className={background ? "absolute inset-0" : "pdh-hero-photo"}
      onPointerEnter={event => { if (event.pointerType === "mouse") setHovered(true); }}
      onPointerLeave={event => { if (event.pointerType === "mouse") setHovered(false); }}
      onFocus={event => {
        if (event.target.matches(":focus-visible") && !event.currentTarget.contains(event.relatedTarget)) setRotation("paused");
      }}
    >
      <Image key={current.id} src={current.image_url} alt={current.alt_text} fill preload={index === 0} sizes={sizes}
        className={background ? "object-cover object-center opacity-80" : "object-cover"} />
      <div className="absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 rounded-[inherit] bg-gradient-to-t from-black/80 to-transparent px-4 pb-4 pt-8 text-white">
        {!background && current.caption && <p className="min-w-0 flex-1 basis-40 break-words text-sm">{current.caption}</p>}
        <div className="flex items-center gap-2">
          <button type="button" className={carouselButton} aria-label={playing ? "Pausar carrusel" : "Reproducir carrusel"}
            onClick={() => setRotation(playing ? "paused" : "playing")}>
            {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
          </button>
          <button type="button" className={carouselButton} aria-label="Foto anterior" onClick={() => step(-1)}>
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <span className="px-1 text-xs font-bold tabular-nums" aria-live={playing && !hovered ? "off" : "polite"} aria-atomic="true">
            <span className="sr-only">Foto </span>{index + 1} de {photos.length}
          </span>
          <button type="button" className={carouselButton} aria-label="Foto siguiente" onClick={() => step(1)}>
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
