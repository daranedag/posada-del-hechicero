import Link from "next/link";
import { ArrowRight, AtSign, Clock3, Globe2, Mail, MapPin } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { brand, brandCopy } from "@/lib/brand";

export function SiteFooter({ description }: { description: string }) {
  const year = new Intl.DateTimeFormat("es-CL", { year: "numeric", timeZone: "America/Santiago" }).format(new Date());

  return (
    <footer className="pdh-site-footer border-t border-border bg-card">
      <div className="pdh-container grid gap-8 py-12 md:grid-cols-[1fr_1.15fr] md:gap-12">
        <div className="min-w-0 max-w-md">
          <Link href="/" className="inline-flex items-center gap-6 text-foreground">
            <BrandMark className="h-24 shrink-0" />
            <div className="min-w-0">
              <p className="pdh-display-lg text-xl">{brand.name}</p>
              <p className="mt-2 text-sm font-semibold text-muted-foreground">{brand.seal} · Valdivia</p>
            </div>
          </Link>
          {description && <p className="mt-5 break-words text-sm leading-6 text-muted-foreground">{brandCopy(description)}</p>}
          <Link href="/torneos" className="pdh-button-secondary mt-6">
            Portal de torneos <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
        <div className="min-w-0 border-t border-border pt-8 md:border-l md:border-t-0 md:pl-10 md:pt-0">
          <div className="pdh-heading-rule"><p className="pdh-kicker">Encuéntranos</p></div>
          <address className="mt-5 grid gap-4 text-sm not-italic">
            <a href={brand.maps} target="_blank" rel="noreferrer" className="flex items-start gap-3 leading-6 hover:underline">
              <MapPin className="mt-1 size-5 shrink-0 text-ornament" aria-hidden="true" strokeWidth={1.75} />
              <span>{brand.address}</span>
            </a>
            <p className="flex items-start gap-3 leading-6 text-muted-foreground">
              <Clock3 className="mt-1 size-5 shrink-0 text-ornament" aria-hidden="true" strokeWidth={1.75} />
              <span>{brand.hours}</span>
            </p>
            <a href={`mailto:${brand.email}`} className="flex items-start gap-3 break-all hover:underline"><Mail className="size-5 shrink-0 text-ornament" aria-hidden="true" strokeWidth={1.75} />{brand.email}</a>
            <a href={brand.instagramUrl} target="_blank" rel="noreferrer" className="flex items-start gap-3 break-all hover:underline"><AtSign className="size-5 shrink-0 text-ornament" aria-hidden="true" strokeWidth={1.75} />{brand.instagram}</a>
            <Link href="/" className="flex items-start gap-3 break-all hover:underline"><Globe2 className="size-5 shrink-0 text-ornament" aria-hidden="true" strokeWidth={1.75} />{brand.website}</Link>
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
          <p className="text-center">© {year} {brand.name} · {brand.legalName}</p>
        </div>
      </div>
    </footer>
  );
}
