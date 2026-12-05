"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { brand } from "@/lib/brand";

const messages = [
  { text: "Torneos de Magic y Pokémon todas las semanas", cta: "Ver calendario", href: "/#calendario" },
  { text: "Preventas y novedades: reserva la tuya en la Posada", cta: "Escríbenos", href: brand.instagramUrl, external: true },
  { text: `Visítanos en ${brand.address}`, cta: "Cómo llegar", href: brand.maps, external: true },
] as const;

const interval = 6000;

export function AnnouncementBar() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setIndex(previous => (previous + 1) % messages.length);
    }, interval);
    return () => window.clearInterval(timer);
  }, [paused]);

  const message = messages[index];
  const linkClass = "font-bold text-brand-parchment underline underline-offset-4 hover:text-white";

  return (
    <div className="pdh-announcement border-b border-white/10 bg-[var(--marca-morado-sombra)] text-brand-parchment"
      role="region" aria-label="Avisos de la Posada"
      onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="pdh-container flex h-9 items-center justify-between gap-2 text-xs sm:text-[0.8rem]">
        <button type="button" aria-label="Aviso anterior" className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-white/10"
          onClick={() => { setPaused(true); setIndex(previous => (previous - 1 + messages.length) % messages.length); }}>
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
        <p className="min-w-0 truncate text-center" aria-live={paused ? "polite" : "off"}>
          <span key={index} className="pdh-announcement-message">
          <span aria-hidden="true" className="mr-2 text-brand-gold">✦</span>
          <span>{message.text}</span>
          <span className="hidden sm:inline"> · </span>
          {"external" in message
            ? <a href={message.href} target="_blank" rel="noopener noreferrer" className={`ml-1 hidden sm:inline ${linkClass}`}>{message.cta}</a>
            : <Link href={message.href} className={`ml-1 hidden sm:inline ${linkClass}`}>{message.cta}</Link>}
          </span>
        </p>
        <button type="button" aria-label="Aviso siguiente" className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-white/10"
          onClick={() => { setPaused(true); setIndex(previous => (previous + 1) % messages.length); }}>
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
