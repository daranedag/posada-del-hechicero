"use client";

import Image from "next/image";
import { Dice5 } from "lucide-react";
import { useState } from "react";

export function BoardGameGallery({ name, images }: { name: string; images: string[] }) {
  const [selected, setSelected] = useState(0);
  const index = Math.min(selected, images.length - 1);

  return (
    <div className="bg-secondary">
      <div className="relative grid aspect-[4/3] place-items-center">
        {images.length ? (
          <Image src={images[index]} alt={images.length > 1 ? `${name}, imagen ${index + 1} de ${images.length}` : name}
            fill sizes="(min-width: 1280px) 370px, (min-width: 1024px) 30vw, (min-width: 640px) 46vw, 94vw"
            className="object-contain p-3" />
        ) : <Dice5 aria-hidden="true" className="size-12 text-muted-foreground" />}
      </div>
      {images.length > 1 && (
        <div role="group" aria-label={`Fotos de ${name}`} className="flex gap-2 overflow-x-auto px-3 pb-3 pt-1">
          {images.map((url, position) => (
            <button key={url} type="button" aria-label={`Ver imagen ${position + 1} de ${images.length}`}
              aria-pressed={index === position} onClick={() => setSelected(position)}
              className="relative size-12 shrink-0 rounded-md border-2 border-input bg-card hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary aria-pressed:border-primary">
              <Image src={url} alt="" fill sizes="48px" className="rounded object-contain p-0.5" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
