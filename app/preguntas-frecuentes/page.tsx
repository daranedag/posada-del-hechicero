import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, FileText, MessageCircle, ShieldCheck } from "lucide-react";
import { JsonLd } from "@/components/json-ld";
import { RichText } from "@/components/rich-text";
import { instagramChatUrl } from "@/lib/contact";
import { faqCategories, faqItems } from "@/lib/faq";
import { magicSinglesUrl, pokemonSinglesPath } from "@/lib/pokemon-singles";
import { faqJsonLd } from "@/lib/structured-data";

export const metadata: Metadata = {
  title: "Preguntas frecuentes",
  description: "Horarios, cómo comprar, medios de pago, envíos a todo Chile, preventas, cambios y devoluciones, singles, torneos y Mi Posada en la Posada del Hechicero, Valdivia.",
  alternates: { canonical: "/preguntas-frecuentes" },
};

const chatUrl = instagramChatUrl(process.env.NEXT_PUBLIC_INSTAGRAM_URL);

export default function FaqPage() {
  return (
    <section className="pdh-container py-10 sm:py-14" aria-labelledby="faq-title">
      <JsonLd data={faqJsonLd(faqItems())} />
      <div className="grid gap-10 lg:grid-cols-[0.75fr_1.25fr] lg:items-start">
        <div className="grid gap-6 lg:sticky lg:top-32">
          <div className="pdh-heading-rule">
            <p className="pdh-kicker">Ayuda</p>
            <h1 id="faq-title" className="mt-3 pdh-display-lg">Preguntas frecuentes</h1>
            <p className="mt-5 text-base leading-7 text-muted-foreground">¿No encuentras tu respuesta? Escríbenos y te respondemos por Instagram.</p>
            <a href={chatUrl} target="_blank" rel="noopener noreferrer" className="pdh-button-primary mt-6">
              <MessageCircle className="size-4" aria-hidden="true" /> Escribir por Instagram
            </a>
          </div>
          <nav aria-label="Información legal" className="pdh-panel grid gap-1 p-3 text-sm">
            <Link href="/terminos-y-condiciones" className="flex items-center gap-3 rounded-md px-2 py-2 font-bold transition hover:bg-secondary">
              <FileText className="size-4 shrink-0 text-ornament" aria-hidden="true" /> Términos y condiciones
            </Link>
            <Link href="/politica-de-privacidad" className="flex items-center gap-3 rounded-md px-2 py-2 font-bold transition hover:bg-secondary">
              <ShieldCheck className="size-4 shrink-0 text-ornament" aria-hidden="true" /> Política de privacidad
            </Link>
          </nav>
        </div>

        <div className="grid gap-8">
          <nav aria-label="Temas" className="flex flex-wrap gap-2">
            {faqCategories.map(category => (
              <a key={category.id} href={`#${category.id}`} className="rounded-full border border-border bg-card px-3.5 py-1.5 text-sm font-semibold transition hover:border-ring hover:bg-secondary">
                {category.title}
              </a>
            ))}
          </nav>

          {faqCategories.map((category, categoryIndex) => (
            <section key={category.id} id={category.id} className="scroll-mt-32" aria-labelledby={`${category.id}-title`}>
              <h2 id={`${category.id}-title`} className="mb-4 text-xl font-bold sm:text-2xl">{category.title}</h2>
              <div className="grid gap-3">
                {category.items.map((faq, index) => (
                  <details key={faq.question} className="pdh-panel group overflow-hidden" open={categoryIndex === 0 && index === 0}>
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 text-base font-bold [&::-webkit-details-marker]:hidden sm:p-6 sm:text-lg">
                      {faq.question}
                      <ChevronDown className="size-5 shrink-0 text-ornament transition group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                    </summary>
                    <p className="border-t border-border px-5 pb-5 pt-4 text-sm leading-7 text-muted-foreground sm:px-6 sm:text-base"><RichText value={faq.answer} /></p>
                  </details>
                ))}
              </div>
            </section>
          ))}

          <p className="text-sm text-muted-foreground">
            Atajos: <Link href={pokemonSinglesPath} className="font-bold">Singles Pokémon</Link> ·{" "}
            <a href={magicSinglesUrl} target="_blank" rel="noopener noreferrer" className="font-bold">Singles Magic en Scry</a> ·{" "}
            <Link href="/#calendario" className="font-bold">Calendario</Link> · <Link href="/torneos" className="font-bold">Inscribir mazo</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
