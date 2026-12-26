import Link from "next/link";
import { AtSign, Clock3, ExternalLink, Globe2, Mail, MapPin, Truck } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { brand, brandCopy } from "@/lib/brand";
import { productCatalogs } from "@/lib/board-games";
import { magicSinglesUrl, pokemonSinglesPath } from "@/lib/pokemon-singles";

const footerColumns = [
  {
    title: "Tienda",
    links: [
      { href: productCatalogs["juegos-de-mesa"].href, label: "Juegos de mesa" },
      { href: productCatalogs.magic.href, label: "Magic: The Gathering" },
      { href: productCatalogs.pokemon.href, label: "Pokémon TCG" },
      { href: "/preventas", label: "Preventas" },
      { href: pokemonSinglesPath, label: "Singles Pokémon" },
      { href: magicSinglesUrl, label: "Singles Magic (Scry)", external: true },
      { href: productCatalogs.accesorios.href, label: "Accesorios TCG" },
      { href: productCatalogs.imprimantes.href, label: "Imprimantes" },
    ],
  },
  {
    title: "Comunidad",
    links: [
      { href: "/calendario", label: "Calendario de actividades" },
      { href: "/torneos", label: "Inscribir mazo" },
      { href: "/mi-posada", label: "Mi Posada" },
      { href: "/nosotros", label: "Conoce la Posada" },
      { href: "/preguntas-frecuentes", label: "Preguntas frecuentes" },
      { href: "/compras", label: "Mis pedidos" },
    ],
  },
] as const;

export function SiteFooter({ description }: { description: string }) {
  const year = new Intl.DateTimeFormat("es-CL", { year: "numeric", timeZone: "America/Santiago" }).format(new Date());

  return (
    <footer className="pdh-site-footer border-t border-border bg-card">
      <div className="pdh-container grid grid-cols-2 gap-x-4 gap-y-7 py-8 lg:grid-cols-[1fr_1.25fr_0.85fr_1.2fr] lg:gap-6 lg:py-10">
        <div className="col-span-2 min-w-0 lg:col-span-1">
          <Link href="/" className="inline-flex items-center gap-3 text-foreground">
            <BrandMark className="h-16 shrink-0" />
            <div className="min-w-0">
              <p className="font-display text-xl font-bold leading-tight">{brand.name}</p>
              <p className="mt-1 text-xs font-semibold text-muted-foreground">{brand.seal} · Valdivia</p>
            </div>
          </Link>
          {description && <p className="mt-3 max-w-sm break-words text-sm leading-6 text-muted-foreground">{brandCopy(description)}</p>}
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <a href={brand.instagramUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-link hover:underline"><AtSign className="size-4" aria-hidden="true" />Instagram <span className="sr-only">(abre en otra pestaña)</span></a>
            <a href={brand.facebookUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-link hover:underline"><Globe2 className="size-4" aria-hidden="true" />Facebook <span className="sr-only">(abre en otra pestaña)</span></a>
          </div>
        </div>
        {footerColumns.map(column => (
          <nav key={column.title} aria-label={column.title} className="min-w-0">
            <h2 className="text-base font-bold">{column.title}</h2>
            <ul className="mt-3 grid gap-x-3 gap-y-2 break-words text-sm">
              {column.links.map(link => (
                <li key={link.href}>
                  {"external" in link
                    ? <a href={link.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground hover:underline">{link.label}<ExternalLink className="size-3 shrink-0" aria-hidden="true" /><span className="sr-only"> (abre en otra pestaña)</span></a>
                    : <Link href={link.href} className="text-muted-foreground transition hover:text-foreground hover:underline">{link.label}</Link>}
                </li>
              ))}
            </ul>
          </nav>
        ))}
        <div className="col-span-2 min-w-0 lg:col-span-1">
          <h2 className="text-base font-bold">Visítanos</h2>
          <address className="mt-3 grid gap-3 text-sm not-italic">
            <a href={brand.maps} target="_blank" rel="noreferrer" className="flex items-start gap-3 leading-6 hover:underline">
              <MapPin className="mt-1 size-5 shrink-0 text-ornament" aria-hidden="true" strokeWidth={1.75} />
              <span>{brand.address}</span>
            </a>
            <p className="flex items-start gap-3 leading-6 text-muted-foreground">
              <Clock3 className="mt-1 size-5 shrink-0 text-ornament" aria-hidden="true" strokeWidth={1.75} />
              <span className="grid gap-1">{brand.schedule.map(day => <span key={day.title}>{day.title}: {day.body}</span>)}</span>
            </p>
            <p className="flex items-start gap-3 leading-6 text-muted-foreground">
              <Truck className="mt-1 size-5 shrink-0 text-ornament" aria-hidden="true" strokeWidth={1.75} />
              <span>{brand.shipping}</span>
            </p>
            <a href={`mailto:${brand.email}`} className="flex items-start gap-3 break-all hover:underline"><Mail className="size-5 shrink-0 text-ornament" aria-hidden="true" strokeWidth={1.75} />{brand.email}</a>
            <Link href="/nosotros#contacto" className="font-semibold text-link hover:underline">Formulario de contacto</Link>
          </address>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="pdh-container flex flex-col items-center justify-between gap-3 py-5 text-xs leading-5 text-muted-foreground sm:flex-row">
          <p className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1">
            <span>De</span>
            <svg viewBox="0 0 24 16" role="img" aria-label="Valdivia" className="inline-block h-3.5 w-[21px] shrink-0 rounded-[1px] ring-1 ring-border">
              <title>Bandera de Valdivia</title>
              <path fill="#fff" d="M0 0h24v16H0z" />
              <path d="m0 0 24 16M24 0 0 16" stroke="#d52b1e" strokeWidth="2" />
            </svg>
            <span>con cariño por</span>
            <a href="https://diegui.dev/" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">diegui.dev</a>
          </p>
          <div className="flex flex-col items-center gap-2 sm:items-end">
            <nav aria-label="Información legal" className="flex flex-wrap justify-center gap-x-4 gap-y-1">
              <Link href="/terminos-y-condiciones" className="hover:text-foreground hover:underline">Términos y condiciones</Link>
              <Link href="/politica-de-privacidad" className="hover:text-foreground hover:underline">Política de privacidad</Link>
            </nav>
            <p className="text-center sm:text-right">© {year} {brand.name} · {brand.legalName} · RUT {brand.rut}</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
