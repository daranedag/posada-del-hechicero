import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, MessageCircle } from "lucide-react";
import { JsonLd } from "@/components/json-ld";
import { brand } from "@/lib/brand";
import { instagramChatUrl } from "@/lib/contact";
import { magicSinglesUrl, pokemonSinglesPath } from "@/lib/pokemon-singles";
import { faqJsonLd } from "@/lib/structured-data";

export const metadata: Metadata = {
  title: "Preguntas frecuentes",
  description: "Dirección, horarios, medios de pago, envíos a todo Chile, preventas, torneos, singles y cómo consultar productos en la Posada del Hechicero, Valdivia.",
  alternates: { canonical: "/preguntas-frecuentes" },
};

// Solo respuestas respaldadas por el manual de marca, la tienda o el funcionamiento actual del sitio.
const faqs = [
  {
    question: "¿Dónde están y cuál es su horario?",
    answer: `Estamos en ${brand.address}. Atendemos de lunes a viernes de 14:30 a 22:00 y los sábados de 12:00 a 20:00. Los domingos está cerrado.`,
  },
  {
    question: "¿Cómo consulto por un producto?",
    answer: "Cada producto tiene el botón «Consultar por Instagram»: copia un mensaje listo y abre nuestro chat. Si te interesan varios, agrégalos a «Mi consulta» y envíanos una sola consulta con toda la lista.",
  },
  {
    question: "¿Qué medios de pago aceptan?",
    answer: "Aceptamos pago electrónico, transferencia y efectivo. El efectivo es solo para compras presenciales en la tienda.",
  },
  {
    question: "¿Hacen envíos?",
    answer: "Sí, enviamos a todo Chile por pagar, vía Starken o Chilexpress: el costo del envío lo pagas al recibir o retirar en la sucursal. También puedes retirar tu compra en la tienda, en Aníbal Pinto 1843, Local 3, Valdivia.",
  },
  {
    question: "¿Puedo reservar una preventa?",
    answer: "Sí. Escríbenos por Instagram o pasa por la tienda y reservamos la tuya. Las preventas aparecen marcadas con la etiqueta «Preventa» en el catálogo.",
  },
  {
    question: "¿Cómo me inscribo en un torneo?",
    answer: "Revisa el calendario de actividades en la portada. Cuando un torneo tiene inscripción en línea verás el botón «Inscribirme», y desde la sección Inscribir mazo puedes registrar tu lista.",
  },
  {
    question: "¿Dónde encuentro singles?",
    answer: "Los singles de Pokémon están en esta web, en la sección Singles Pokémon. Los singles de Magic: The Gathering están en nuestra tienda de Scry.",
  },
  {
    question: "¿Necesito experiencia para jugar en la Posada?",
    answer: "No. Recibimos tanto a jugadores competitivos como a familias, grupos de amigos y personas que recién entran al hobby.",
  },
  {
    question: "¿Venden productos de Warhammer o de Dungeons & Dragons?",
    answer: "No vendemos productos de Warhammer ni de D&D, y ya no organizamos partidas de D&D. Sí organizamos la Liga de Warhammer 40K.",
  },
] as const;

const chatUrl = instagramChatUrl(process.env.NEXT_PUBLIC_INSTAGRAM_URL);

export default function FaqPage() {
  return (
    <section className="pdh-container py-10 sm:py-14" aria-labelledby="faq-title">
      <JsonLd data={faqJsonLd([...faqs])} />
      <div className="grid gap-10 lg:grid-cols-[0.75fr_1.25fr] lg:items-start">
        <div className="pdh-heading-rule lg:sticky lg:top-32">
          <p className="pdh-kicker">Ayuda</p>
          <h1 id="faq-title" className="mt-3 pdh-display-xl">Preguntas frecuentes</h1>
          <p className="mt-5 text-base leading-7 text-muted-foreground">¿No encuentras tu respuesta? Escríbenos y te respondemos por Instagram.</p>
          <a href={chatUrl} target="_blank" rel="noopener noreferrer" className="pdh-button-primary mt-6">
            <MessageCircle className="size-4" aria-hidden="true" /> Escribir por Instagram
          </a>
        </div>

        <div className="grid gap-3">
          {faqs.map((faq, index) => (
            <details key={faq.question} className="pdh-panel group overflow-hidden" open={index === 0}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 text-base font-bold [&::-webkit-details-marker]:hidden sm:p-6 sm:text-lg">
                {faq.question}
                <ChevronDown className="size-5 shrink-0 text-ornament transition group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
              </summary>
              <p className="border-t border-border px-5 pb-5 pt-4 text-sm leading-7 text-muted-foreground sm:px-6 sm:text-base">{faq.answer}</p>
            </details>
          ))}
          <p className="mt-3 text-sm text-muted-foreground">
            Atajos: <Link href={pokemonSinglesPath} className="font-bold">Singles Pokémon</Link> ·{" "}
            <a href={magicSinglesUrl} target="_blank" rel="noopener noreferrer" className="font-bold">Singles Magic en Scry</a> ·{" "}
            <Link href="/#calendario" className="font-bold">Calendario</Link> · <Link href="/torneos" className="font-bold">Inscribir mazo</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
