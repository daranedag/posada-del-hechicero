"use client";

import { Menu as DropdownMenu } from "@base-ui/react/menu";
import Link from "next/link";
import { useState } from "react";
import { ChevronDown, ExternalLink, Menu, Search, UserRound } from "lucide-react";
import { brand } from "@/lib/brand";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { ConsultCartButton } from "@/components/consult-cart";
import { ShoppingCartButton } from "@/components/shop/cart";
import { preorderLinks } from "@/lib/preorders";
import { productCatalogs } from "@/lib/board-games";
import { magicSinglesUrl, pokemonSinglesPath } from "@/lib/pokemon-singles";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useMiPosada } from "@/components/mi-posada/provider";
import { CustomerAvatar } from "@/components/mi-posada/avatar";
import { HeaderTooltip, headerIconButton as iconButton } from "@/components/header-tooltip";

type NavigationLink = { href: string; label: string; external?: boolean };
type NavigationSection = { title?: string; links: readonly NavigationLink[] };
type NavigationMenu = { label: string; sections: readonly NavigationSection[] };

const navigation: readonly NavigationMenu[] = [
  {
    label: "Tienda",
    sections: [
      {
        title: "Catálogos",
        links: [
          { href: "/#tienda", label: "Ver toda la tienda" },
          { href: productCatalogs["juegos-de-mesa"].href, label: "Juegos de mesa" },
          { href: productCatalogs.magic.href, label: "Magic: The Gathering" },
          { href: productCatalogs.pokemon.href, label: "Pokémon TCG" },
        ],
      },
      {
        title: "Cartas sueltas",
        links: [
          { href: magicSinglesUrl, label: "Singles Magic", external: true },
          { href: pokemonSinglesPath, label: "Singles Pokémon" },
        ],
      },
      {
        title: "Accesorios",
        links: [
          { href: productCatalogs.accesorios.href, label: "Accesorios TCG" },
          { href: productCatalogs.imprimantes.href, label: "Imprimantes" },
        ],
      },
      { title: "Preventas", links: [{ href: "/preventas", label: "Todas las preventas" }, ...preorderLinks] },
    ],
  },
  {
    label: "Comunidad",
    sections: [{
      links: [
        { href: "/calendario", label: "Calendario de eventos" },
        { href: "/torneos", label: "Torneos e inscripción de mazos" },
      ],
    }],
  },
  {
    label: "Nosotros",
    sections: [{
      links: [
        { href: "/nosotros", label: "Quiénes somos" },
        { href: "/nosotros#direccion", label: "Cómo llegar" },
        { href: "/nosotros#horarios", label: "Horarios" },
        { href: "/preguntas-frecuentes", label: "Preguntas frecuentes" },
        { href: "/nosotros#redes", label: "Redes sociales" },
        { href: "/nosotros#contacto", label: "Contacto" },
      ],
    }],
  },
];

const mobileLink = "rounded-lg px-3 py-2.5 text-sm font-semibold transition hover:bg-secondary";
const sectionTitle = "px-3 pb-1 pt-2 text-xs font-semibold text-muted-foreground";

function LinkLabel({ link }: { link: NavigationLink }) {
  return (
    <>
      {link.label}
      {link.external && <ExternalLink className="size-3.5 shrink-0" aria-label="Abre en otra pestaña" />}
    </>
  );
}

function DesktopDropdown({ menu }: { menu: NavigationMenu }) {
  const grouped = menu.sections.length > 1;
  const [open, setOpen] = useState(false);

  return (
    <DropdownMenu.Root modal={false} open={open} onOpenChange={setOpen}>
      <HeaderTooltip label={`Ver opciones de ${menu.label.toLowerCase()}`} disabled={open}>
      <DropdownMenu.Trigger className="group inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-2.5 text-sm font-bold text-foreground transition hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring data-[popup-open]:bg-secondary">
        {menu.label}
        <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground transition group-data-[popup-open]:rotate-180" />
      </DropdownMenu.Trigger>
      </HeaderTooltip>
      <DropdownMenu.Portal>
        <DropdownMenu.Positioner align="start" sideOffset={8} className="z-50">
          <DropdownMenu.Popup className={`pdh-mega-menu rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-xl outline-none ${grouped ? "grid w-max grid-cols-2 gap-2" : "min-w-48"}`}>
            {menu.sections.map(section => (
              <DropdownMenu.Group key={section.title ?? menu.label}>
                {section.title && <DropdownMenu.GroupLabel className={sectionTitle}>{section.title}</DropdownMenu.GroupLabel>}
                {section.links.map(link => (
                  <DropdownMenu.LinkItem key={link.href} closeOnClick
                    render={link.external
                      ? <a href={link.href} target="_blank" rel="noopener noreferrer" />
                      : <Link href={link.href} prefetch={false} />}
                    className="flex items-center justify-between gap-2 whitespace-nowrap rounded-md px-3 py-2.5 text-sm font-semibold outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground">
                    <LinkLabel link={link} />
                  </DropdownMenu.LinkItem>
                ))}
              </DropdownMenu.Group>
            ))}
          </DropdownMenu.Popup>
        </DropdownMenu.Positioner>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function MobileDropdown({ menu, onNavigate }: { menu: NavigationMenu; onNavigate: () => void }) {
  return (
    <details className="group border-b border-border last:border-0">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-3 py-3 text-base font-bold hover:bg-secondary [&::-webkit-details-marker]:hidden">
        {menu.label}
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" />
      </summary>
      <div className="mb-2 ml-3 border-l border-border pl-2">
        {menu.sections.map(section => (
          <div key={section.title ?? menu.label} className="grid">
            {section.title && <p className={sectionTitle}>{section.title}</p>}
            {section.links.map(link => link.external ? (
              <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer" onClick={onNavigate} className={`flex items-center justify-between gap-2 ${mobileLink}`}>
                <LinkLabel link={link} />
              </a>
            ) : <Link key={link.href} href={link.href} prefetch={false} onClick={onNavigate} className={mobileLink}>{link.label}</Link>)}
          </div>
        ))}
      </div>
    </details>
  );
}

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { account } = useMiPosada();

  return (
    <header className="pdh-site-header sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-xl">
      <div className="pdh-container flex h-[4.5rem] items-center justify-between gap-2 lg:h-20">
        <HeaderTooltip label="Volver al inicio"><Link href="/" className="shrink-0 rounded-md focus-visible:ring-2 focus-visible:ring-ring" aria-label="Posada del Hechicero, inicio">
          <BrandMark className="h-14 lg:h-[4.25rem]" />
        </Link></HeaderTooltip>

        <nav className="hidden items-center gap-1.5 lg:flex" aria-label="Navegación principal">
          {navigation.map(menu => <DesktopDropdown key={menu.label} menu={menu} />)}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <HeaderTooltip label="Buscar productos y cartas"><Link href="/buscar" aria-label="Buscar en la tienda" className={iconButton}><Search className="size-5" aria-hidden="true" /></Link></HeaderTooltip>
          <ConsultCartButton className="hidden sm:grid" />
          <ShoppingCartButton />
          <HeaderTooltip label="Mi Posada: cuenta, compras y comunidad"><Link href="/mi-posada" prefetch={false} aria-label="Mi Posada" className={`${iconButton} hidden sm:grid`}>
            {account ? <CustomerAvatar avatar={account.profile.avatar} name={account.profile.displayName} className="!size-7 !text-xs" /> : <UserRound className="size-5" aria-hidden="true" />}
          </Link></HeaderTooltip>
          <ThemeToggle />
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <HeaderTooltip label="Abrir menú de navegación" disabled={menuOpen}><SheetTrigger aria-label="Abrir menú" className={`${iconButton} lg:hidden`}>
              <Menu className="size-5" aria-hidden="true" />
            </SheetTrigger></HeaderTooltip>
            <SheetContent className="w-[88%] overflow-y-auto border-l-foreground/10 bg-background sm:max-w-sm">
              <SheetHeader className="border-b border-border p-5 text-left">
                <SheetTitle className="font-display text-2xl">Menú</SheetTitle>
                <SheetDescription>{brand.address}</SheetDescription>
              </SheetHeader>
              <nav className="px-4 py-3" aria-label="Navegación móvil">
                <div className="mb-2 flex items-center gap-3 sm:hidden"><ConsultCartButton /><span className="text-sm">Mi lista de consultas</span></div>
                <Link href="/compras" onClick={() => setMenuOpen(false)} className="mb-2 block rounded-lg border border-input p-3 text-sm font-bold hover:bg-secondary">Mis pedidos</Link>
                <Link href="/mi-posada" prefetch={false} onClick={() => setMenuOpen(false)} className="mb-2 flex items-center gap-3 rounded-lg border border-input bg-card px-3 py-3 text-sm font-bold hover:bg-secondary">
                  {account ? <CustomerAvatar avatar={account.profile.avatar} name={account.profile.displayName} className="!size-9 !text-sm" /> : <UserRound className="size-5" aria-hidden="true" />}
                  <span>{account ? account.profile.nickname || account.profile.displayName : "Mi Posada"}<span className="block text-xs font-normal text-muted-foreground">{account ? "Mi cuenta, compras y juego" : "Compras, favoritos y comunidad"}</span></span>
                </Link>
                {navigation.map(menu => <MobileDropdown key={menu.label} menu={menu} onNavigate={() => setMenuOpen(false)} />)}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
