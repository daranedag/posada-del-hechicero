import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Clock3, Dice5, Mail, MapPin, Sparkles, Swords, Trophy, Users } from "lucide-react";
import Image from "@/components/site-image";
import { brand } from "@/lib/brand";

export const metadata: Metadata = {
  title: "La Posada",
  description: "Conoce la Posada del Hechicero: tienda WPN de juegos de mesa y TCG en Valdivia, con torneos semanales, ligas y una comunidad que recibe a todos.",
  alternates: { canonical: "/nosotros" },
};

// Contenido basado en «Quiénes somos» del manual de marca v1 (p. 4).
const offer = [
  { icon: Dice5, title: "Juegos de mesa", body: "Para familias, grupos de amigos y quienes recién entran al hobby." },
  { icon: Swords, title: "Cartas coleccionables", body: "Magic: The Gathering, Pokémon TCG y Mitos y Leyendas, con preventas, singles y accesorios." },
  { icon: Trophy, title: "Torneos y ligas", body: "Torneos semanales de TCG y ligas, entre ellas la Liga de Warhammer 40K." },
  { icon: Users, title: "Comunidad", body: "Mesas para jugar, competir y conocer a otros jugadores de Valdivia." },
] as const;

const values = [
  { title: "Acogedores", body: "El mago del logo recibe a todos con los brazos abiertos. Aquí no hay club cerrado." },
  { title: "Mágicos", body: "Fantasía, noche, oro y estrellas: así se siente la Posada." },
  { title: "Comunidad", body: "Torneos, ligas y la mesa compartida son el corazón de la tienda." },
  { title: "Claros", body: "Fecha, hora y precio, sin vueltas ni letra chica." },
] as const;

export default function AboutPage() {
  return (
    <>
      <section className="pdh-container pt-8 sm:pt-12" aria-labelledby="about-title">
        <div className="pdh-art pdh-starfield relative grid overflow-hidden rounded-xl border border-white/10 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="relative z-10 p-6 sm:p-10 lg:p-14">
            <p className="pdh-kicker"><Sparkles className="size-4" aria-hidden="true" /> {brand.seal} · Valdivia</p>
            <h1 id="about-title" className="mt-4 pdh-display-xl">Más que una tienda: una posada</h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-brand-parchment sm:text-lg">
              La Posada del Hechicero es el lugar donde la comunidad de juegos de Valdivia se junta a jugar, competir y comprar.
              Un punto de encuentro con un mago anfitrión que recibe a todos con los brazos abiertos.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/#calendario" className="pdh-button-offer">Ver próximos torneos <ArrowRight className="size-4" aria-hidden="true" /></Link>
              <Link href="/#tienda" className="pdh-button-secondary">Explorar la tienda</Link>
            </div>
          </div>
          <div className="relative min-h-72 lg:min-h-full">
            <Image src="/images/igexport-DMDetjAOfau.jpg" alt="Jugadores compitiendo en las mesas de la Posada del Hechicero" fill preload
              sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-brand-night/70 to-transparent lg:bg-gradient-to-r" />
          </div>
        </div>
      </section>

      <section className="pdh-section pdh-container" aria-labelledby="offer-title">
        <div className="pdh-heading-rule max-w-2xl">
          <p className="pdh-kicker">Qué encontrarás</p>
          <h2 id="offer-title" className="mt-3 pdh-display-lg">Juegos, cartas y mesas para todos</h2>
        </div>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {offer.map(({ icon: Icon, title, body }) => (
            <li key={title} className="pdh-panel p-5 sm:p-6">
              <span className="grid size-11 place-items-center rounded-md bg-secondary text-ornament"><Icon className="size-5" strokeWidth={1.75} aria-hidden="true" /></span>
              <h3 className="mt-4 text-lg">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-y border-border bg-card" aria-labelledby="values-title">
        <div className="pdh-container grid gap-8 py-12 lg:grid-cols-[0.8fr_1.2fr] lg:py-16">
          <div className="pdh-heading-rule">
            <p className="pdh-kicker">Cómo somos</p>
            <h2 id="values-title" className="mt-3 pdh-display-lg">Así nos gusta jugar</h2>
            <p className="mt-5 text-base leading-7 text-muted-foreground">
              Recibimos a jugadores competitivos que vienen a torneos, a familias y grupos de amigos que buscan un juego de mesa, y a quienes recién entran al hobby.
            </p>
          </div>
          <dl className="grid gap-3 sm:grid-cols-2">
            {values.map(value => (
              <div key={value.title} className="rounded-xl border border-border bg-secondary p-5">
                <dt className="font-display text-lg uppercase">{value.title}</dt>
                <dd className="mt-2 text-sm leading-6 text-muted-foreground">{value.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="pdh-section pdh-container" aria-labelledby="visit-title">
        <div className="pdh-panel grid gap-6 p-6 sm:p-10 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <h2 id="visit-title" className="pdh-display-lg">Ven a conocernos</h2>
            <ul className="mt-6 grid gap-3 text-sm sm:text-base">
              <li className="flex items-start gap-3"><MapPin className="mt-0.5 size-5 shrink-0 text-ornament" aria-hidden="true" /><a href={brand.maps} target="_blank" rel="noopener noreferrer" className="text-foreground hover:underline">{brand.address}</a></li>
              <li className="flex items-start gap-3"><Clock3 className="mt-0.5 size-5 shrink-0 text-ornament" aria-hidden="true" /><span className="text-muted-foreground">{brand.hours}</span></li>
              <li className="flex items-start gap-3"><Mail className="mt-0.5 size-5 shrink-0 text-ornament" aria-hidden="true" /><a href={`mailto:${brand.email}`} className="break-all text-foreground hover:underline">{brand.email}</a></li>
            </ul>
          </div>
          <div className="flex flex-col gap-3">
            <a href={brand.maps} target="_blank" rel="noopener noreferrer" className="pdh-button-primary">Cómo llegar</a>
            <Link href="/preguntas-frecuentes" className="pdh-button-secondary">Preguntas frecuentes</Link>
          </div>
        </div>
      </section>
    </>
  );
}
