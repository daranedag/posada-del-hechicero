import Link from "next/link";
import { ChevronDown, MessageCircle } from "lucide-react";
import { RichText } from "@/components/rich-text";
import { formatLegalDate, legalUpdatedAt, type LegalDocument } from "@/lib/legal";
import { PrintReceipt } from "@/components/shop/print-receipt";

const relatedPages = [
  { href: "/preguntas-frecuentes", label: "Preguntas frecuentes" },
  { href: "/terminos-y-condiciones", label: "Términos y condiciones" },
  { href: "/politica-de-privacidad", label: "Política de privacidad" },
];

export function LegalPage({ document: doc, path, contactUrl }: { document: LegalDocument; path: string; contactUrl: string }) {
  const toc = (
    <ol className="grid gap-1.5 text-sm">
      {doc.sections.map((section, index) => (
        <li key={section.id}>
          <a href={`#${section.id}`} className="flex gap-2 rounded-md px-2 py-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground">
            <span className="w-5 shrink-0 text-right font-bold text-ornament">{index + 1}.</span>{section.title}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <section className="pdh-container py-10 sm:py-14" aria-labelledby="legal-title">
      <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:items-start">
        <aside className="grid gap-6 lg:sticky lg:top-32">
          <div className="pdh-heading-rule">
            <p className="pdh-kicker">{doc.kicker}</p>
            <h1 id="legal-title" className="mt-3 pdh-display-lg">{doc.title}</h1>
            <p className="mt-4 text-sm text-muted-foreground">Última actualización: <time dateTime={legalUpdatedAt}>{formatLegalDate(legalUpdatedAt)}</time></p>
          </div>
          <PrintReceipt id={legalUpdatedAt} filename={`${path.replace(/^\//,"")}-${legalUpdatedAt}.txt`} label="Descargar documento" text={[doc.title, `Versión: ${legalUpdatedAt}`, doc.intro, ...doc.sections.flatMap(section => [section.title, ...section.body.flatMap(block => typeof block === "string" ? [block] : block.list)])].join("\n\n")} />
          <details className="pdh-panel group lg:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 font-bold [&::-webkit-details-marker]:hidden">
              Contenido
              <ChevronDown className="size-5 text-ornament transition group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
            </summary>
            <nav aria-label="Contenido del documento" className="border-t border-border p-3">{toc}</nav>
          </details>
          <nav aria-label="Contenido del documento" className="pdh-panel hidden p-4 lg:block">
            <p className="mb-3 px-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">Contenido</p>
            {toc}
          </nav>
        </aside>

        <div className="grid gap-8">
          <p className="text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">{doc.intro}</p>
          {doc.sections.map((section, index) => (
            <article key={section.id} id={section.id} className="scroll-mt-32 border-t border-border pt-6" aria-labelledby={`${section.id}-title`}>
              <h2 id={`${section.id}-title`} className="text-xl font-bold sm:text-2xl">
                <span className="mr-2 text-ornament">{index + 1}.</span>{section.title}
              </h2>
              <div className="mt-4 grid gap-4 text-sm leading-7 text-muted-foreground sm:text-base">
                {section.body.map((block, blockIndex) => typeof block === "string"
                  ? <p key={blockIndex}><RichText value={block} /></p>
                  : (
                    <ul key={blockIndex} className="grid gap-2 pl-5 list-disc marker:text-ornament">
                      {block.list.map(item => <li key={item} className="pl-1"><RichText value={item} /></li>)}
                    </ul>
                  ))}
              </div>
            </article>
          ))}

          <div className="pdh-panel flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <p className="font-bold">¿Tienes dudas sobre este documento?</p>
              <p className="mt-1 text-sm text-muted-foreground">Escríbenos y te respondemos por Instagram.</p>
            </div>
            <a href={contactUrl} target="_blank" rel="noopener noreferrer" className="pdh-button-primary shrink-0">
              <MessageCircle className="size-4" aria-hidden="true" /> Escribir por Instagram
            </a>
          </div>
          <p className="text-sm text-muted-foreground">
            Ver también:{" "}
            {relatedPages.filter(page => page.href !== path).map((page, index) => (
              <span key={page.href}>{index > 0 && " · "}<Link href={page.href} className="font-bold">{page.label}</Link></span>
            ))}
          </p>
        </div>
      </div>
    </section>
  );
}
