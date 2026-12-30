"use client";

import { AdminActionForm } from "@/components/admin-action-form";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ArrowUpRight, BarChart3, Boxes, CalendarDays, ClipboardList, Globe2, HandCoins, Inbox, Layers, LayoutDashboard, LogOut, Menu, PackagePlus, Plug, ScanBarcode, ShoppingCart, Sparkles, Tags, Trophy, UserRound, Wallet } from "lucide-react";
import { logoutAction } from "@/app/admin/login/actions";
import { adminCatalogPath } from "@/lib/board-games";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const groups = [
  { label: "Ventas", links: [
    { label: "Caja", href: "/admin/caja", exact: true, icon: ScanBarcode },
    { label: "Cierres de caja", href: "/admin/caja/cierres", icon: Wallet },
    { label: "Reporte de ventas", href: "/admin/caja/ventas", icon: BarChart3 },
    { label: "Créditos de clientes", href: "/admin/creditos", icon: HandCoins },
    { label: "Vendedores", href: "/admin/vendedores", icon: UserRound, Wallet },
    { label: "Pedidos online", href: "/admin/pedidos", icon: ShoppingCart },
    { label: "Consultas", href: "/admin/consultas", icon: Inbox },
  ] },
  { label: "Inventario", links: [
    { label: "Stock", href: "/admin/stock", icon: Boxes },
    { label: "Llegadas y conteo", href: "/admin/entradas", icon: PackagePlus },
    { label: "Qué reponer", href: "/admin/reposicion", icon: ClipboardList },
    { label: "Etiquetas", href: "/admin/etiquetas", icon: Tags },
    { label: "Catálogos y singles", href: adminCatalogPath, match: [adminCatalogPath, "/admin/singles"], icon: Layers },
  ] },
  { label: "Juego organizado", links: [
    { label: "Eventos", href: "/admin/eventos", icon: CalendarDays },
    { label: "Torneos", href: "/admin/torneos", match: ["/admin/torneos"], icon: Trophy },
    { label: "Experiencia y logros", href: "/admin/progresion", icon: Sparkles },
  ] },
  { label: "Sitio y configuración", links: [
    { label: "Contenido y apariencia", href: "/admin/sitio", icon: Globe2 },
    { label: "Integraciones", href: "/admin/integraciones", icon: Plug },
  ] },
];

function AdminLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const linkStyle = "flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm font-semibold text-foreground hover:bg-secondary";
  return (
    <nav aria-label="Administración" className="grid gap-5 p-3">
      <Link href="/admin" prefetch={false} onClick={onNavigate} aria-current={pathname === "/admin" ? "page" : undefined} className={linkStyle + (pathname === "/admin" ? " bg-primary !text-primary-foreground" : "")}>
        <LayoutDashboard aria-hidden="true" className="size-4 shrink-0" /> Inicio
      </Link>
      {groups.map(group => (
        <div key={group.label}>
          <p className="mb-1 px-3 text-xs font-semibold text-muted-foreground">{group.label}</p>
          <div className="grid gap-1">
            {group.links.map((link: { label: string; href: string; icon: typeof Layers; match?: string[]; exact?: boolean }) => {
              const { label, href, icon: Icon, match, exact } = link;
              const active = exact ? pathname === href : (match ?? [href]).some(path => pathname === path || pathname.startsWith(path + "/"));
              return <Link key={href} href={href} prefetch={false} onClick={onNavigate} aria-current={active ? "page" : undefined} className={linkStyle + (active ? " bg-primary !text-primary-foreground" : "")}>
                <Icon aria-hidden="true" className="size-4 shrink-0" /> {label}
              </Link>;
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function AdminFooter() {
  return <div className="mt-auto grid gap-2 border-t border-border p-3">
    <Link href="/" className="pdh-button-secondary justify-start"><ArrowUpRight aria-hidden="true" className="size-4" /> Ver tienda</Link>
    <AdminActionForm action={logoutAction}><button type="submit" className="pdh-button-secondary w-full justify-start"><LogOut aria-hidden="true" className="size-4" /> Cerrar sesión</button></AdminActionForm>
  </div>;
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  if (pathname === "/admin/login") return <div className="min-h-screen">
    <header className="flex items-center justify-between border-b border-border px-5 py-3">
      <Link href="/" className="flex items-center gap-3 text-sm font-bold text-foreground"><BrandMark className="h-12" /> Volver a la tienda</Link><ThemeToggle />
    </header>
    <main id="contenido-principal" tabIndex={-1} className="min-w-0">{children}</main>
  </div>;

  return <div className="min-h-screen lg:grid lg:grid-cols-[244px_minmax(0,1fr)]">
    <aside className="hidden h-screen flex-col overflow-y-auto border-r border-border bg-card lg:sticky lg:top-0 lg:flex">
      <Link href="/admin" className="flex items-center gap-2 border-b border-border p-4 text-foreground">
        <BrandMark className="h-12" /><span className="text-sm font-bold leading-tight">Posada del Hechicero<span className="mt-1 block text-xs font-medium text-muted-foreground">Administración</span></span>
      </Link>
      <AdminLinks />
      <AdminFooter />
    </aside>
    <div className="min-w-0">
      <header className="flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-4 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger aria-label="Abrir navegación administrativa" className="grid size-11 place-items-center rounded-md border border-input hover:bg-secondary lg:hidden"><Menu aria-hidden="true" className="size-5" /></SheetTrigger>
            <SheetContent side="left" className="flex w-[min(88vw,320px)] flex-col gap-0 overflow-y-auto overscroll-contain">
              <SheetHeader><SheetTitle>Administración</SheetTitle></SheetHeader>
              <AdminLinks onNavigate={() => setOpen(false)} />
              <AdminFooter />
            </SheetContent>
          </Sheet>
          <span className="font-semibold text-muted-foreground">Panel de administración</span>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
        </div>
      </header>
      <main id="contenido-principal" tabIndex={-1} className="min-w-0">{children}</main>
    </div>
  </div>;
}
