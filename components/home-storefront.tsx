import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, ArrowUpRight, BadgeCheck, Quote, Star, CalendarDays, Clock3, MessageCircle, Swords, Trophy, Truck } from "lucide-react";
import Image from "@/components/site-image";
import { ProductShelf } from "@/components/product-shelf";
import { ReviewCarousel } from "@/components/review-carousel";
import { SectionLoadingSkeleton } from "@/components/loading-skeletons";
import { JsonLd } from "@/components/json-ld";
import { getStoreShowcase, getUpcomingEvents } from "@/lib/data/store-showcase";
import { eventTime, eventTypeLabels, type EventOccurrence } from "@/lib/events/calendar";
import { eventsJsonLd } from "@/lib/structured-data";
import { formatRating, googleReviews } from "@/lib/reviews";
import { magicSinglesUrl, pokemonSinglesPath } from "@/lib/pokemon-singles";
import type { CategoryTile } from "@/lib/store-showcase";

const trust = [
  { icon: BadgeCheck, title: "Tienda WPN", body: "Eventos oficiales de Magic: The Gathering en Valdivia." },
  { icon: Trophy, title: "Torneos cada semana", body: "Magic, Pokémon y ligas para todos los niveles." },
  { icon: Truck, title: "Envíos a todo Chile", body: "Por pagar vía Starken o Chilexpress, o retira en Valdivia." },
  { icon: MessageCircle, title: "Te asesoramos", body: "Escríbenos por Instagram y te ayudamos a elegir." },
] as const;

export function TrustStrip() {
  return (
    <section aria-label="Por qué comprar en la Posada" className="pdh-container pt-8 sm:pt-10">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {trust.map(({ icon: Icon, title, body }) => (
          <li key={title} className="pdh-panel flex flex-col items-start gap-2 p-3.5 sm:flex-row sm:gap-3 sm:p-5">
            <span className="grid size-9 shrink-0 place-items-center rounded-md bg-secondary text-ornament sm:size-10">
              <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold sm:text-base">{title}</span>
              <span className="mt-0.5 hidden text-xs leading-5 text-muted-foreground sm:block sm:text-sm">{body}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CategoryCard({ tile, featured }: { tile: CategoryTile; featured: boolean }) {
  const content = (
    <>
      {tile.image ? (
        <Image src={tile.image} alt="" fill sizes={featured ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 25vw, 50vw"}
          className="object-contain p-4 pb-20 opacity-95 sm:pb-24 transition duration-500 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
      ) : <span aria-hidden="true" className="pdh-starfield absolute inset-0" />}
      <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-brand-night via-brand-night/70 to-transparent" />
      <span className="relative z-10 mt-auto flex items-end justify-between gap-3">
        <span className="min-w-0">
          <span className={`block font-display uppercase leading-tight text-brand-parchment [text-shadow:var(--sombra-texto-afiche)] ${featured ? "text-2xl sm:text-3xl" : "text-base sm:text-lg"}`}>{tile.title}</span>
          <span className="mt-1 block text-xs leading-5 text-brand-parchment/90 sm:text-sm">{tile.description}</span>
          {tile.count ? <span className="mt-2 block text-xs font-bold text-brand-gold">{tile.count} productos</span> : null}
        </span>
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full border border-brand-lavender/70 bg-brand-night/70 text-brand-parchment transition group-hover:bg-brand-purple">
          {tile.external ? <ArrowUpRight className="size-4" /> : <ArrowRight className="size-4" />}
        </span>
      </span>
    </>
  );
  const className = `pdh-art group relative flex min-h-48 flex-col overflow-hidden rounded-xl border border-white/10 p-4 shadow-[var(--sombra-tarjeta)] transition hover:border-brand-lavender/60 sm:p-5 ${featured ? "col-span-2 min-h-56 sm:min-h-64" : ""}`;
  return tile.external
    ? <a href={tile.href} target="_blank" rel="noopener noreferrer" className={className}>{content}<span className="sr-only"> (abre en otra pestaña)</span></a>
    : <Link href={tile.href} className={className}>{content}</Link>;
}

export function CategoryTiles({ tiles }: { tiles: CategoryTile[] }) {
  return (
    <section id="tienda" className="pdh-container scroll-mt-28 py-10 sm:py-14" aria-labelledby="categories-title">
      <div className="pdh-heading-rule mb-6 max-w-2xl">
        <p className="pdh-kicker">Tienda de la Posada</p>
        <h2 id="categories-title" className="mt-3 pdh-display-lg">Explora por categoría</h2>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {tiles.map((tile, index) => <CategoryCard key={tile.key} tile={tile} featured={index === 0 || index === tiles.length - 1} />)}
      </div>
    </section>
  );
}

export function PromoBanners() {
  return (
    <section aria-label="Destacados de la Posada" className="pdh-container grid gap-4 py-6 md:grid-cols-2">
      <Link href="/#calendario" className="pdh-art pdh-starfield group relative flex min-h-56 flex-col justify-end overflow-hidden rounded-xl border border-white/10 p-6 sm:p-8">
        <span aria-hidden="true" className="absolute -right-10 -top-10 size-56 rounded-full bg-brand-purple/60 blur-3xl" />
        <Swords aria-hidden="true" className="absolute right-6 top-6 size-14 text-brand-gold/80" strokeWidth={1.25} />
        <span className="relative pdh-kicker"><CalendarDays className="size-4" aria-hidden="true" /> Comunidad</span>
        <span className="relative mt-3 font-display text-2xl uppercase leading-tight [text-shadow:var(--sombra-texto-afiche)] sm:text-3xl">Torneos y ligas cada semana</span>
        <span className="relative mt-2 max-w-md text-sm leading-6 text-brand-parchment/90">Revisa el calendario, inscribe tu mazo y ven a jugar a la Posada.</span>
        <span className="relative mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-brand-lavender group-hover:underline">Ver calendario <ArrowRight className="size-4" aria-hidden="true" /></span>
      </Link>
      <a href={magicSinglesUrl} target="_blank" rel="noopener noreferrer" className="pdh-art group relative flex min-h-56 flex-col justify-end overflow-hidden rounded-xl border border-white/10 bg-[var(--marca-morado-sombra)] p-6 sm:p-8">
        <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_85%_15%,rgba(226,184,96,.28),transparent_45%),radial-gradient(circle_at_10%_100%,rgba(20,11,46,.9),transparent_60%)]" />
        <span className="relative pdh-kicker">Singles</span>
        <span className="relative mt-3 font-display text-2xl uppercase leading-tight [text-shadow:var(--sombra-texto-afiche)] sm:text-3xl">¿Buscas esa carta?</span>
        <span className="relative mt-2 max-w-md text-sm leading-6 text-brand-parchment/90">Singles de Magic en nuestra tienda de Scry y de Pokémon aquí en la web.</span>
        <span className="relative mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-bold text-brand-lavender">
          <span className="inline-flex items-center gap-1.5 group-hover:underline">Singles Magic en Scry <ArrowUpRight className="size-4" aria-hidden="true" /></span>
        </span>
        <span className="sr-only"> (abre en otra pestaña)</span>
      </a>
    </section>
  );
}

const weekdayFormat = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", weekday: "long" });
const dateFormat = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", day: "numeric", month: "long" });

export function UpcomingEvents({ events }: { events: EventOccurrence[] }) {
  if (events.length === 0) return null;
  return (
    <section id="proximos-torneos" className="pdh-container scroll-mt-28 py-10 sm:py-12" aria-labelledby="upcoming-title">
      <JsonLd data={eventsJsonLd(events)} />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="pdh-heading-rule max-w-2xl">
          <p className="pdh-kicker">Agenda de la Posada</p>
          <h2 id="upcoming-title" className="mt-3 pdh-display-lg">Próximos torneos</h2>
        </div>
        <Link href="/#calendario" className="inline-flex items-center gap-1.5 text-sm font-bold text-link hover:underline">
          Ver calendario completo <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        {events.map(event => {
          const day = new Date(`${event.occurrence_date}T12:00:00Z`);
          const registration = event.tournament_id ? event.registration_url : null;
          return (
            <li key={event.occurrence_id} className="pdh-panel flex flex-col overflow-hidden">
              <div className="pdh-art pdh-starfield px-5 py-4">
                <p className="font-display text-2xl uppercase leading-none [text-shadow:var(--sombra-texto-afiche)]">{weekdayFormat.format(day)}</p>
                <p className="mt-1 text-sm font-bold text-brand-gold">{dateFormat.format(day)}</p>
              </div>
              <div className="flex flex-1 flex-col gap-2 p-5">
                <div className="flex flex-wrap gap-1.5">
                  <span className="pdh-product-badge bg-secondary text-link">{eventTypeLabels[event.event_type] ?? "Evento"}</span>
                  {event.format_label && <span className="pdh-product-badge bg-brand-plum text-white">{event.format_label}</span>}
                </div>
                <h3 className="break-words text-base">{event.title}</h3>
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Clock3 className="size-4 text-ornament" aria-hidden="true" /> {eventTime(event.starts_at)}{event.ends_at ? ` a ${eventTime(event.ends_at)}` : ""}
                </p>
                <div className="mt-auto pt-3">
                  {registration
                    ? <Link href={registration} className="pdh-button-primary w-full">Inscribirme <ArrowRight className="size-4" aria-hidden="true" /></Link>
                    : <Link href={`/?mes=${event.occurrence_date.slice(0, 7)}#calendario`} className="pdh-button-secondary w-full">Ver detalles</Link>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Stars({ rating, className = "size-5" }: { rating: number; className?: string }) {
  return (
    <span className="flex items-center gap-0.5 text-brand-gold" aria-hidden="true">
      {[1, 2, 3, 4, 5].map(index => (
        <span key={index} className={`relative ${className}`}>
          <Star className={`absolute inset-0 ${className} text-brand-gold/35`} strokeWidth={1.5} />
          <span className="absolute inset-0 overflow-hidden" style={{ width: `${Math.max(0, Math.min(1, rating - index + 1)) * 100}%` }}>
            <Star className={`${className} fill-current`} strokeWidth={1.5} />
          </span>
        </span>
      ))}
    </span>
  );
}

export function GoogleReviews() {
  const { rating, count, url, reviews, checkedAt } = googleReviews;
  return (
    <section className="pdh-container py-10 sm:py-12" aria-labelledby="reviews-title">
      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,2fr)] lg:items-stretch">
        <div className="pdh-art pdh-starfield flex flex-col justify-between gap-6 rounded-xl border border-white/10 p-6 sm:p-8">
          <div>
            <p className="pdh-kicker">Lo que dicen los jugadores</p>
            <h2 id="reviews-title" className="mt-3 font-display text-2xl uppercase leading-tight [text-shadow:var(--sombra-texto-afiche)] sm:text-3xl">Opiniones en Google</h2>
          </div>
          <div>
            <p className="flex items-end gap-3">
              <span className="font-display text-6xl leading-none">{formatRating(rating)}</span>
              <span className="pb-1 text-sm text-brand-parchment/90">de 5</span>
            </p>
            <div className="mt-3"><Stars rating={rating} /></div>
            <p className="mt-2 text-sm text-brand-parchment/90">
              <span className="sr-only">{formatRating(rating)} de 5 estrellas, </span>{count} opiniones en Google · {checkedAt}
            </p>
          </div>
          <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-lavender hover:underline">
            Ver todas las opiniones <ArrowUpRight className="size-4" aria-hidden="true" /><span className="sr-only"> (abre en otra pestaña)</span>
          </a>
        </div>
        <ReviewCarousel count={reviews.length}>
          {reviews.map(review => (
            <li key={review.author} className="pdh-panel relative flex w-full min-w-0 shrink-0 snap-start flex-col gap-4 p-5 sm:w-auto sm:p-6">
              <Quote className="size-7 text-ornament" strokeWidth={1.5} aria-hidden="true" />
              <blockquote className="flex-1 text-sm leading-7 text-foreground">«{review.text}»</blockquote>
              <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
                <p className="text-sm font-bold">{review.author} <span className="font-normal text-muted-foreground">· Google</span></p>
                <span role="img" aria-label="5 de 5 estrellas" className="flex shrink-0 items-center"><Stars rating={5} className="size-3.5" /></span>
              </div>
            </li>
          ))}
        </ReviewCarousel>
      </div>
    </section>
  );
}

/** Storefront blocks shown right after the home hero, inspired by leading game stores. */
type ShowcasePromise = Promise<Awaited<ReturnType<typeof getStoreShowcase>> | null>;

async function UpcomingEventsBlock({ events }: { events: Promise<EventOccurrence[]> }) {
  return <UpcomingEvents events={await events} />;
}

async function CatalogBlocks({ snapshot }: { snapshot: ShowcasePromise }) {
  const showcase = await snapshot;
  if (!showcase) return null;
  return <>
    <CategoryTiles tiles={showcase.categories} />
    <ProductShelf id="destacados" kicker="Recién llegados y preventas" title="Destacados de la tienda"
      description="Preventas, sellado y juegos de mesa disponibles en la Posada."
      items={showcase.products} viewAll={{ href: "/#tienda", label: "Ver categorías" }} />
  </>;
}

async function SinglesBlock({ snapshot }: { snapshot: ShowcasePromise }) {
  const showcase = await snapshot;
  if (!showcase) return null;
  return <ProductShelf id="singles" kicker="Singles Pokémon" title="Cartas destacadas"
    description="Cartas sueltas en stock, revisadas y listas para tu carpeta o tu mazo."
    items={showcase.singles} viewAll={{ href: pokemonSinglesPath, label: "Ver todas las cartas" }} />;
}

export function HomeStorefront() {
  // The two independent requests start together; slow catalog data never blocks the other sections.
  const showcase = getStoreShowcase().catch(() => null);
  const events = getUpcomingEvents().catch(() => [] as EventOccurrence[]);

  return (
    <div className="pdh-storefront">
      <TrustStrip />
      <Suspense fallback={<SectionLoadingSkeleton kind="events" id="proximos-torneos" />}><UpcomingEventsBlock events={events} /></Suspense>
      <Suspense fallback={<SectionLoadingSkeleton kind="catalog" id="tienda" />}><CatalogBlocks snapshot={showcase} /></Suspense>
      <PromoBanners />
      <GoogleReviews />
      <Suspense fallback={<SectionLoadingSkeleton kind="singles" id="singles" />}><SinglesBlock snapshot={showcase} /></Suspense>
    </div>
  );
}
