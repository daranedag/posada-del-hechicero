"use client";

import { Menu as DropdownMenu } from "@base-ui/react/menu";
import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowRight, AtSign, CalendarDays, ChevronDown, Dice5, ExternalLink, Layers, Menu, MapPin, Search, Shield, Sparkles, Swords, type LucideIcon } from "lucide-react";
import { brand } from "@/lib/brand";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { ConsultCartButton } from "@/components/consult-cart";
import { preorderLinks } from "@/lib/preorders";
import { accessoryCatalogLinks, productCatalogKeys, productCatalogs } from "@/lib/board-games";
import { magicSinglesUrl, pokemonSinglesPath, singlesLinks } from "@/lib/pokemon-singles";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const visitLinks = [
  { href: "/nosotros", label: "La Posada" },
  { href: "/preguntas-frecuentes", label: "Preguntas frecuentes" },
  { href: "/#calendario", label: "Calendario" },
  { href: "/#redes", label: "Redes" },
  { href: "/#direccion", label: "Dirección" },
  { href: "/#horarios", label: "Horarios" },
];

const visitLabel = "Nosotros";
const catalogs = productCatalogKeys
  .filter(key => key !== "accesorios" && key !== "imprimantes")
  .map(key => ({ href: productCatalogs[key].href, label: productCatalogs[key].title }));
const iconButton = "grid size-10 place-items-center rounded-md border border-input bg-card text-foreground hover:bg-secondary";
const desktopLink = "whitespace-nowrap text-xs font-bold text-muted-foreground transition hover:text-link xl:text-sm";
const mobileLink = "rounded-lg px-4 py-3 text-base font-bold transition hover:bg-secondary";

type NavigationLink = { href: string; label: string; external?: boolean };

function DesktopDropdown({ label, links, prefetch }: { label: string; links: readonly NavigationLink[]; prefetch?: boolean }) {
  const mousePress = useRef(false);

  return (
    <DropdownMenu.Root modal={false} onOpenChange={(_, details) => {
      if (details.reason === "trigger-press" && mousePress.current
        && details.event instanceof MouseEvent && details.event.detail > 0) {
        details.cancel();
      }
    }}>
      <DropdownMenu.Trigger openOnHover closeDelay={150}
        onPointerDown={event => { mousePress.current = event.pointerType === "mouse"; }}
        className={`group inline-flex items-center gap-1.5 rounded-md px-1 py-2 focus-visible:ring-2 focus-visible:ring-ring ${desktopLink}`}>
        {label}
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 group-data-[popup-open]:rotate-180" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Positioner align="start" sideOffset={8} className="z-50">
          <DropdownMenu.Popup className="min-w-44 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg outline-none">
            {links.map(({ href, label, external }) => (
              <DropdownMenu.LinkItem key={href} render={external ? <a href={href} target="_blank" rel="noopener noreferrer" /> : <Link href={href} prefetch={prefetch} />} closeOnClick
                className="flex items-center justify-between gap-2 whitespace-nowrap rounded-md px-3 py-2.5 text-sm font-bold outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground">
                {label}{external && <ExternalLink className="size-3.5 shrink-0" aria-label="Abre en otra pestaña" />}
              </DropdownMenu.LinkItem>
            ))}
          </DropdownMenu.Popup>
        </DropdownMenu.Positioner>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

type MegaLink = NavigationLink & { description: string; icon: LucideIcon };

const shopColumns: { title: string; links: MegaLink[] }[] = [
  {
    title: "Productos",
    links: [
      { href: productCatalogs["juegos-de-mesa"].href, label: "Juegos de mesa", description: "Familiares, party y estrategia", icon: Dice5 },
      { href: productCatalogs.magic.href, label: "Magic: The Gathering", description: "Sobres, cajas y preventas", icon: Swords },
      { href: productCatalogs.pokemon.href, label: "Pokémon TCG", description: "Sobres y colecciones", icon: Sparkles },
      { href: "/preventas", label: "Preventas", description: "Reserva los próximos lanzamientos", icon: CalendarDays },
    ],
  },
  {
    title: "Singles y accesorios",
    links: [
      { href: pokemonSinglesPath, label: "Singles Pokémon", description: "Cartas sueltas en stock", icon: Layers },
      { href: magicSinglesUrl, label: "Singles Magic", description: "Nuestra tienda en Scry", icon: Layers, external: true },
      { href: productCatalogs.accesorios.href, label: "Accesorios TCG", description: "Fundas, carpetas y dados", icon: Shield },
      { href: productCatalogs.imprimantes.href, label: "Imprimantes", description: "Accesorios de impresión", icon: Shield },
    ],
  },
];

function DesktopMegaMenu() {
  const mousePress = useRef(false);

  return (
    <DropdownMenu.Root modal={false} onOpenChange={(_, details) => {
      if (details.reason === "trigger-press" && mousePress.current
        && details.event instanceof MouseEvent && details.event.detail > 0) {
        details.cancel();
      }
    }}>
      <DropdownMenu.Trigger openOnHover closeDelay={150}
        onPointerDown={event => { mousePress.current = event.pointerType === "mouse"; }}
        className={`group inline-flex items-center gap-1.5 rounded-md px-1 py-2 focus-visible:ring-2 focus-visible:ring-ring ${desktopLink}`}>
        Tienda
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 group-data-[popup-open]:rotate-180" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Positioner align="start" sideOffset={12} className="z-50">
          <DropdownMenu.Popup className="pdh-mega-menu grid w-[min(52rem,calc(100vw-2rem))] grid-cols-[1fr_1fr_15rem] gap-2 rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-2xl outline-none">
            {shopColumns.map(column => (
              <DropdownMenu.Group key={column.title} className="grid content-start gap-0.5">
                <DropdownMenu.GroupLabel className="px-3 pb-1 pt-2 text-[0.7rem] font-bold uppercase tracking-[0.14em] text-muted-foreground">{column.title}</DropdownMenu.GroupLabel>
                {column.links.map(({ href, label, description, icon: Icon, external }) => (
                  <DropdownMenu.LinkItem key={href} closeOnClick
                    render={external ? <a href={href} target="_blank" rel="noopener noreferrer" /> : <Link href={href} prefetch={false} />}
                    className="flex items-start gap-3 rounded-lg px-3 py-2.5 outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground">
                    <span className="grid size-9 shrink-0 place-items-center rounded-md bg-secondary text-ornament"><Icon className="size-4" strokeWidth={1.75} aria-hidden="true" /></span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 text-sm font-bold">{label}{external && <ExternalLink className="size-3.5 shrink-0" aria-label="Abre en otra pestaña" />}</span>
                      <span className="block text-xs text-muted-foreground">{description}</span>
                    </span>
                  </DropdownMenu.LinkItem>
                ))}
              </DropdownMenu.Group>
            ))}
            <DropdownMenu.LinkItem closeOnClick render={<Link href="/#calendario" />}
              className="pdh-art pdh-starfield relative flex flex-col justify-end overflow-hidden rounded-lg border border-white/10 p-4 outline-none data-[highlighted]:border-brand-lavender">
              <CalendarDays className="mb-auto size-7 text-brand-gold" strokeWidth={1.5} aria-hidden="true" />
              <span className="mt-6 font-display text-base uppercase leading-tight">Torneos cada semana</span>
              <span className="mt-1 text-xs text-brand-parchment/90">Revisa el calendario e inscribe tu mazo.</span>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-brand-lavender">Ver calendario <ArrowRight className="size-3.5" aria-hidden="true" /></span>
            </DropdownMenu.LinkItem>
          </DropdownMenu.Popup>
        </DropdownMenu.Positioner>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function MobileDropdown({ label, links, onNavigate, prefetch }: { label: string; links: readonly NavigationLink[]; onNavigate: () => void; prefetch?: boolean }) {
  return (
    <details className="group">
      <summary className={`flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden ${mobileLink}`}>
        {label}
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 group-open:rotate-180" />
      </summary>
      <div className="ml-4 grid border-l border-border pl-2">
        {links.map(({ href, label, external }) => external ? (
          <a key={href} href={href} target="_blank" rel="noopener noreferrer" onClick={onNavigate} className={`flex items-center justify-between gap-2 ${mobileLink}`}>{label}<ExternalLink className="size-4 shrink-0" aria-label="Abre en otra pestaña" /></a>
        ) : <Link key={href} href={href} prefetch={prefetch} onClick={onNavigate} className={mobileLink}>{label}</Link>)}
      </div>
    </details>
  );
}

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const instagram =
    process.env.NEXT_PUBLIC_INSTAGRAM_URL ??
    "https://www.instagram.com/posada.delhechicero/";

  return (
    <header className="pdh-site-header sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-xl">
      <div className="pdh-container flex h-[5.25rem] items-center justify-between gap-3 xl:gap-5 2xl:max-w-[90rem]">
        <Link href="/" className="group flex items-center gap-3" aria-label="Posada del Hechicero, inicio">
          <BrandMark className="h-[4.6rem] shrink-0" />
          <span className="hidden border-l border-foreground/15 pl-3 text-[0.62rem] font-bold uppercase leading-4 tracking-[0.17em] text-muted-foreground 2xl:block">
            Tienda WPN
            <br />
            Valdivia
          </span>
        </Link>

        <nav className="hidden items-center gap-2.5 xl:flex xl:gap-5" aria-label="Navegación principal">
          <div role="group" aria-label="Catálogos" className="flex items-center gap-2.5 border-r border-foreground/20 pr-2.5 xl:gap-5 xl:pr-5">
            <DesktopMegaMenu />
            <DesktopDropdown label="Preventas" links={preorderLinks} prefetch={false} />
            {catalogs.map(item => <Link key={item.href} href={item.href} className={`hidden 2xl:inline ${desktopLink}`}>{item.label}</Link>)}
          </div>
          <DesktopDropdown label={visitLabel} links={visitLinks} />
          <DesktopDropdown label="Singles" links={singlesLinks} prefetch={false} />
          <Link href="/#calendario" className={desktopLink}>Torneos</Link>
          <Link href="/torneos" className={desktopLink}>Inscribir mazo</Link>
        </nav>

        <div className="hidden shrink-0 items-center gap-2 xl:flex xl:gap-3">
          <a
            href={brand.maps}
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-2 text-xs font-bold text-muted-foreground transition hover:text-foreground 2xl:inline-flex"
          >
            <MapPin className="size-4 text-ornament" />
            Valdivia
          </a>
          <Link href="/buscar" aria-label="Buscar en la tienda" className={iconButton}><Search className="size-5" aria-hidden="true" /></Link>
          <ConsultCartButton />
          <ThemeToggle />
          <Link href="/#contacto" className="pdh-button-secondary px-4"><AtSign className="size-4" /> Contacto</Link>
        </div>

        <div className="flex items-center gap-2 xl:hidden">
          <Link href="/buscar" aria-label="Buscar en la tienda" className={iconButton}><Search className="size-5" aria-hidden="true" /></Link>
          <ConsultCartButton />
          <ThemeToggle />
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger
              aria-label="Abrir menu"
              className="grid size-10 place-items-center rounded-md border border-input bg-card"
            >
              <Menu className="size-5" />
            </SheetTrigger>
            <SheetContent className="w-[88%] overflow-y-auto border-l-foreground/10 bg-background sm:max-w-sm">
              <SheetHeader className="border-b border-foreground/10 p-6 text-left">
                <SheetTitle className="font-display text-2xl">La Posada del Hechicero</SheetTitle>
                <SheetDescription>{brand.address}</SheetDescription>
              </SheetHeader>
              <nav className="grid gap-1 p-4" aria-label="Navegación móvil">
                <div role="group" aria-label="Catálogos" className="mb-2 grid gap-1 border-b border-foreground/20 pb-3">
                  {catalogs.map(item => (
                    <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)} className={mobileLink}>{item.label}</Link>
                  ))}
                  <MobileDropdown label="Preventas" links={preorderLinks} onNavigate={() => setMenuOpen(false)} prefetch={false} />
                  <MobileDropdown label="Accesorios" links={accessoryCatalogLinks} onNavigate={() => setMenuOpen(false)} prefetch={false} />
                </div>
                <MobileDropdown label={visitLabel} links={visitLinks} onNavigate={() => setMenuOpen(false)} />
                <MobileDropdown label="Singles" links={singlesLinks} onNavigate={() => setMenuOpen(false)} prefetch={false} />
                <Link href="/torneos" onClick={() => setMenuOpen(false)} className={mobileLink}>Inscribir mazo</Link>
                <a href={instagram} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center justify-center gap-2 rounded-md bg-primary px-5 py-3 font-bold text-primary-foreground">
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
