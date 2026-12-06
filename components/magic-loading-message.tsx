"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

const messages = [
  "Consultando el grimorio…",
  "Preparando los hechizos…",
  "Reuniendo los cristales de maná…",
  "Invocando a los guardianes de la Posada…",
  "Ordenando las cartas encantadas…",
  "Abriendo el portal a la aventura…",
] as const;

export function MagicLoadingMessage({ label = "Cargando contenido" }: { label?: string }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setIndex(previous => (previous + 1) % messages.length), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div role="status" className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-center text-sm font-semibold text-link">
      <span className="sr-only">{label}.</span>
      <Sparkles className="size-5 shrink-0 text-ornament motion-safe:animate-pulse" aria-hidden="true" />
      <span aria-hidden="true">{messages[index]}</span>
    </div>
  );
}
