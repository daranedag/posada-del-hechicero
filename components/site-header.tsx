"use client";

import Link from "next/link";
import { useState } from "react";
import { AtSign, Menu, MapPin } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const navItems = [
  { href: "/#calendario", label: "Calendario" },
  { href: "/juegos-de-mesa", label: "Juegos de mesa" },
  { href: "/#redes", label: "Redes" },
  { href: "/#direccion", label: "Dirección" },
  { href: "/#horarios", label: "Horarios" },
  { href: "/#buscar-juego", label: "Buscar un juego" },
  { href: "/torneos", label: "Inscribir mazo" },
];

export function SiteHeader({ showSingles }: { showSingles: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigation = showSingles
    ? [...navItems.slice(0, -1), { href: "/#singles", label: "Singles" }, ...navItems.slice(-1)]
    : navItems;
  const instagram =
    process.env.NEXT_PUBLIC_INSTAGRAM_URL ??
    "https://www.instagram.com/posada.delhechicero/";

  return (
    <header className="pdh-site-header sticky top-0 z-40 border-b border-foreground/10 bg-background/90 backdrop-blur-xl">
      <div className="pdh-container flex h-[5.25rem] items-center justify-between gap-5">
        <Link href="/" className="group flex items-center gap-3" aria-label="La Posada del Hechicero, inicio">
          <BrandMark className="h-[4.6rem] transition-transform duration-300 group-hover:scale-105" />
          <span className="hidden border-l border-foreground/15 pl-3 text-[0.62rem] font-bold uppercase leading-4 tracking-[0.17em] text-muted-foreground 2xl:block">
            Juegos y comunidad
            <br />
            en Valdivia
          </span>
        </Link>

        <nav className="hidden items-center gap-3 lg:flex xl:gap-5" aria-label="Navegacion principal">
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="whitespace-nowrap text-xs font-bold text-foreground/70 transition hover:text-primary xl:text-sm"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <a
            href="https://maps.google.com/?q=Anibal+Pinto+1843+Local+3+Valdivia"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-xs font-bold text-muted-foreground transition hover:text-foreground"
          >
            <MapPin className="size-4 text-copper" />
            Valdivia
          </a>
          <ThemeToggle />
          <Link href="/#contacto" className="pdh-button-primary h-9 px-4"><AtSign className="size-4" /> Contacto</Link>
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle />
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger
              aria-label="Abrir menu"
              className="grid size-10 place-items-center rounded-full border border-foreground/15 bg-card"
            >
              <Menu className="size-5" />
            </SheetTrigger>
            <SheetContent className="w-[88%] border-l-foreground/10 bg-background sm:max-w-sm">
              <SheetHeader className="border-b border-foreground/10 p-6 text-left">
                <SheetTitle className="font-display text-2xl">La Posada del Hechicero</SheetTitle>
                <SheetDescription>Anibal Pinto 1843, Local 3 · Valdivia</SheetDescription>
              </SheetHeader>
              <nav className="grid gap-1 p-4" aria-label="Navegacion movil">
                {navigation.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className="rounded-lg px-4 py-3 text-base font-bold transition hover:bg-secondary"
                  >
                    {item.label}
                  </Link>
                ))}
                <a href={instagram} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 font-bold text-primary-foreground">
                  <AtSign className="size-4" />
                  Hablar por Instagram
                </a>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
