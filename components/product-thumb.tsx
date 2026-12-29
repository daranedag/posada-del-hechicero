"use client";

import { Package } from "lucide-react";
import { useState } from "react";
import Image from "@/components/site-image";

/** Miniatura decorativa: el nombre va siempre al lado. Sin foto, o si no carga, muestra un ícono. */
export function ProductThumb({ src }: { src?: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  return <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-secondary text-muted-foreground">
    {src && failed !== src
      ? <Image src={src} alt="" width={56} height={56} className="size-full object-contain" onError={() => setFailed(src)} />
      : <Package aria-hidden="true" className="size-6" />}
  </span>;
}
