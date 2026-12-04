import Image from "@/components/site-image";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <Image
      src="/images/logo.png"
      alt="Logo de Posada del Hechicero"
      width={236}
      height={210}
      className={cn(
        "h-16 min-w-16 w-auto object-contain drop-shadow-[0_0_16px_rgba(176,110,255,.25)]",
        className,
      )}
    />
  );
}
