"use client";

import { useState } from "react";
import Image from "@/components/site-image";

export function InstagramThumbnail({ src, alt }: { src: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  // Cached Instagram content still links to the original post if Meta's
  // temporary CDN URL expires during an outage.
  return src && !failed ? <Image src={src} alt={alt} fill unoptimized
    className="object-cover transition duration-500 group-hover:scale-[1.03]"
    sizes="(max-width: 639px) 100vw, (max-width: 1023px) 33vw, 24vw"
    onError={() => setFailed(true)} />
    : <span className="absolute inset-0 grid place-items-center text-sm">Ver en Instagram</span>;
}
