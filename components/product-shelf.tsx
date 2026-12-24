"use client";

import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Dice5 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import Image from "@/components/site-image";
import type { ShelfBadge, ShelfItem } from "@/lib/store-showcase";
import { FavoriteButton } from "@/components/mi-posada/favorite-button";
import { AddToCartButton } from "@/components/shop/cart";

const badgeClass: Record<ShelfBadge, string> = {
  Preventa: "bg-brand-plum text-white",
  Disponible: "bg-secondary text-success",
  "Por encargo": "bg-secondary text-link",
  Consultar: "bg-secondary text-secondary-foreground",
  Agotado: "bg-secondary text-destructive",
};

const arrowClass = "grid size-10 place-items-center rounded-full border border-input bg-card text-foreground transition hover:bg-secondary disabled:pointer-events-none disabled:opacity-35";

export function ShelfCard({ item, sizes }: { item: ShelfItem; sizes: string }) {
  return (
    <article className="pdh-panel group relative flex h-full min-w-0 flex-col overflow-hidden text-foreground transition hover:-translate-y-1 hover:border-input motion-reduce:transition-none motion-reduce:hover:translate-y-0">
    <Link href={item.href} prefetch={false} className="flex flex-1 flex-col text-foreground">
      <div className="relative aspect-square bg-secondary">
        {item.image ? (
          <Image src={item.image} alt={item.name} fill sizes={sizes}
            className="object-contain p-4 transition duration-500 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
        ) : <Dice5 aria-hidden="true" className="absolute inset-0 m-auto size-10 text-muted-foreground" />}
        <span className="absolute left-2 top-2 flex flex-col items-start gap-1">
          {item.recent && <span className="pdh-product-badge bg-brand-gold text-brand-night">Recién agregado</span>}
          <span className={`pdh-product-badge ${badgeClass[item.badge]}`}>{item.badge}</span>
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
        <p className="line-clamp-1 text-xs text-muted-foreground">{item.detail}</p>
        <h3 className="line-clamp-2 break-words text-sm sm:text-base">{item.name}</h3>
        {item.variantDetail && <p className="break-words text-xs text-muted-foreground">{item.variantDetail}</p>}
        <p className="mt-auto pt-2 text-base font-bold tabular-nums sm:text-lg">{item.price ?? "Consultar precio"}</p>
        {item.stock !== null && <p className="text-xs text-muted-foreground">{item.stock} en stock</p>}
      </div>
    </Link>
    <div className="grid gap-2 px-3 pb-3 sm:px-4">
      {item.purchasable ? <AddToCartButton item={item.reference} stock={item.stock!} className="w-full px-2 text-xs sm:text-sm" /> :
        <Link href={item.href} prefetch={false} className="pdh-button-primary w-full px-2 text-xs sm:text-sm">{item.badge === "Preventa" ? "Consultar preventa" : item.badge === "Agotado" ? "Consultar reposición" : item.badge === "Por encargo" ? "Consultar encargo" : "Consultar"}</Link>}
      <div className="flex items-center justify-between gap-1">
        <Link href={item.href} prefetch={false} className="text-xs font-semibold text-link hover:underline">Ver detalle</Link>
        <FavoriteButton item={item.reference} name={item.name} iconOnly />
      </div>
    </div>
    </article>
  );
}

export function ProductShelf({ id, kicker, title, description, items, viewAll }: {
  id: string;
  kicker: string;
  title: string;
  description: string;
  items: ShelfItem[];
  viewAll: { href: string; label: string };
}) {
  const track = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const update = useCallback(() => {
    const element = track.current;
    if (!element) return;
    setEdges({ start: element.scrollLeft <= 4, end: element.scrollLeft + element.clientWidth >= element.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    // Fires once on observe, so the arrows start in the right state.
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [update]);

  function scroll(direction: -1 | 1) {
    const element = track.current;
    if (!element) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollBy({ left: direction * element.clientWidth * 0.85, behavior: reduced ? "auto" : "smooth" });
  }

  if (items.length === 0) return null;

  return (
    <section className="pdh-container py-10 sm:py-12" aria-labelledby={`${id}-title`}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="pdh-heading-rule max-w-2xl">
          <p className="pdh-kicker">{kicker}</p>
          <h2 id={`${id}-title`} className="mt-3 pdh-display-lg">{title}</h2>
          <p className="mt-4 text-sm leading-6 text-muted-foreground sm:text-base">{description}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href={viewAll.href} className="mr-2 inline-flex items-center gap-1.5 text-sm font-bold text-link hover:underline">
            {viewAll.label} <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <button type="button" className={arrowClass} aria-label="Ver productos anteriores" aria-controls={`${id}-track`} disabled={edges.start} onClick={() => scroll(-1)}>
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <button type="button" className={arrowClass} aria-label="Ver más productos" aria-controls={`${id}-track`} disabled={edges.end} onClick={() => scroll(1)}>
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <ul id={`${id}-track`} ref={track} onScroll={update}
        className="pdh-shelf-track -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 pb-4 sm:mx-0 sm:scroll-px-0 sm:px-0 lg:gap-6">
        {items.map(item => (
          <li key={item.id} className="w-[46%] shrink-0 snap-start sm:w-[31%] lg:w-[23%] xl:w-[18.6%]">
            <ShelfCard item={item} sizes="(min-width: 1280px) 18vw, (min-width: 1024px) 23vw, (min-width: 640px) 31vw, 46vw" />
          </li>
        ))}
      </ul>
    </section>
  );
}
