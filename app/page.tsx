import { contactSectionBody } from "@/lib/contact";
import { getSiteAppearance } from "@/lib/data/site-appearance";
import { getInstagramPosts } from "@/lib/data/instagram";
import { InstagramFeed } from "@/components/instagram-feed";
import { HeroCarousel } from "@/components/hero-carousel";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  AtSign,
  CalendarDays,
  Clock3,
  ExternalLink,
  Globe2,
  MapPin,
  MessageCircle,
  Search,
  Sparkles,
} from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { ContactForm } from "@/components/contact-form";
import { EventCalendar } from "@/components/events/event-calendar";
import { chileDate, validMonth, type EventOccurrence } from "@/lib/events/calendar";
import { getCalendarMonth } from "@/lib/events/data";
import type { HomeSection, moxfieldLinks } from "@/lib/site-appearance";
import {
  defaultHomeContent,
  getHomeContent,
  type SiteItem,
  type SiteMedia,
  type SiteSection,
  type SiteSectionKey,
} from "@/lib/data/site-content";

export const dynamic = "force-dynamic";

function externalProps(href: string | null) {
  return href ? { href, target: "_blank" as const, rel: "noreferrer" } : { href: "#contacto" };
}

function iconForSocial(item: SiteItem) {
  const value = `${item.title} ${item.href ?? ""}`.toLowerCase();
  if (value.includes("instagram")) return AtSign;
  if (value.includes("facebook")) return AtSign;
  if (value.includes("whatsapp")) return MessageCircle;
  return Globe2;
}

export default async function Home({ searchParams }: { searchParams: Promise<{ mes?: string | string[] }> }) {
  const { mes } = await searchParams;
  // One request-time snapshot keeps the current day consistent during hydration.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const month = typeof mes === "string" && validMonth(mes) ? mes : chileDate(now).slice(0, 7);
  const [content, { activeTemplate, heroMode, orders, singles }] = await Promise.all([getHomeContent(), getSiteAppearance()]);
  const sections = new Map(content.sections.map((section) => [section.key, section]));
  const fallbackHero = defaultHomeContent.sections.find((section) => section.key === "hero")!;
  const hero = sections.get("hero") ?? fallbackHero;

  const section = (key: SiteSectionKey) => sections.get(key);
  const items = (key: SiteSectionKey) => content.items.filter((item) => item.section_key === key);
  const media = (key: SiteSectionKey) => content.media.filter((item) => item.section_key === key);
  const heroPhotos = media("hero");
  const photos = heroMode === "carousel" ? heroPhotos : heroPhotos.slice(0, 1);
  const address = section("address");
  const addressItems = items("address");
  const storeAddress = address && addressItems.find((item) => item.item_type === "address");

  const layout: Record<HomeSection, ReactNode> = {
    hero: activeTemplate === "classic"
      ? <ClassicHero hero={hero} photos={photos} storeAddress={storeAddress} />
      : <TemplateHero hero={hero} photos={photos} storeAddress={storeAddress} />,
    calendar: <CalendarSection month={month} now={now} />,
    singles: singles && <SinglesSection links={singles} />,
    social: <SocialSection section={section("social")} items={items("social")} media={media("social")} />,
    address: <AddressSection section={address} items={addressItems} />,
    hours: <HoursSection section={section("hours")} items={items("hours")} />,
    game_request: <GameRequestSection section={section("game_request")} items={items("game_request")} media={media("game_request")} />,
    contact: <ContactSection section={section("contact")} />,
  };

  return <div className="pdh-home">{orders[activeTemplate].map((key) => <Fragment key={key}>{layout[key]}</Fragment>)}</div>;
}

function HeroPhotography({ photos, background = false }: { photos: SiteMedia[]; background?: boolean }) {
  if (photos.length === 0) return null;
  const sizes = background ? "(max-width: 1280px) 100vw, 1280px" : "(min-width: 1280px) 1160px, 100vw";
  if (photos.length > 1) {
    return <HeroCarousel key={photos.map(photo => photo.id).join(",")} background={background} sizes={sizes}
      photos={photos.map(({ id, image_url, alt_text, caption }) => ({ id, image_url, alt_text, caption }))} />;
  }

  const [photo] = photos;
  const image = <Image src={photo.image_url} alt={photo.alt_text || (background ? "La Posada del Hechicero" : "")}
    fill preload sizes={sizes} className={background ? "object-cover object-center opacity-80" : "object-cover"} />;
  return background ? image : (
    <figure className="pdh-hero-photo">
      {image}
      {photo.caption && <figcaption>{photo.caption}</figcaption>}
    </figure>
  );
}

function ClassicHero({ hero, photos, storeAddress }: { hero: SiteSection; photos: SiteMedia[]; storeAddress?: SiteItem }) {
  return (
      <section id="inicio" className="pdh-container scroll-mt-28 pt-5 sm:pt-8" aria-labelledby="home-title">
        <div className="relative min-h-[680px] overflow-hidden rounded-[1.75rem] bg-[#170d20] text-white shadow-ember sm:min-h-[700px] lg:min-h-[640px]">
          <HeroPhotography photos={photos} background />
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(18,8,26,.98)_0%,rgba(31,13,46,.9)_38%,rgba(35,11,48,.38)_72%,rgba(18,8,26,.28)_100%)]" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_78%_22%,rgba(213,78,157,.22),transparent_30rem)]" />

          <div className={`relative z-10 flex min-h-[680px] max-w-3xl flex-col justify-between p-7 sm:min-h-[700px] sm:p-12 lg:min-h-[640px] lg:p-14 ${photos.length > 1 ? "pb-24 sm:pb-24 lg:pb-24" : ""}`}>
            <div className="flex items-start justify-between gap-5">
              <Image
                src="/images/logo.png"
                alt="La Posada del Hechicero"
                width={236}
                height={210}
                className="h-32 w-auto drop-shadow-[0_12px_28px_rgba(0,0,0,.45)] sm:h-40"
              />
              <div className="hidden w-fit items-center gap-2 rounded-full border border-white/15 bg-black/20 px-4 py-2 text-xs font-bold uppercase tracking-[0.16em] text-white/80 backdrop-blur sm:inline-flex">
                <MapPin className="size-3.5 text-[#f08ac3]" />
                Valdivia
              </div>
            </div>

            <div className="py-10 sm:py-7">
              <p className="mb-5 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#f2a5d0]">
                <Sparkles className="size-4" /> {hero.kicker}
              </p>
              <h1 id="home-title" className="max-w-2xl text-balance font-sans text-5xl font-extrabold leading-[1.02] sm:text-6xl lg:text-7xl">
                {hero.title}
              </h1>
              <p className="mt-6 max-w-xl text-balance text-base leading-7 text-white/72 sm:text-lg">
                {hero.body}
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="#contacto" className="pdh-button-primary bg-[#d64f9d] text-white hover:bg-[#bd3d87]">
                  Contáctanos <ArrowRight className="size-4" />
                </Link>
                <Link href="/torneos" className="pdh-button-secondary border-white/25 bg-white/10 text-white hover:bg-white/15">
                  Inscribir mi mazo
                </Link>
              </div>
            </div>

            <div className="grid max-w-2xl grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              {[
                ["Juegos", "Para todos los gustos"],
                ["Comunidad", "Mesas y eventos"],
                ...(storeAddress ? [[storeAddress.title, storeAddress.body]] : []),
              ].map(([title, detail]) => (
                <div key={title} className="rounded-xl border border-white/12 bg-black/25 p-3 backdrop-blur-sm">
                  <p className="font-bold text-white">{title}</p>
                  <p className="mt-0.5 text-xs text-white/52">{detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
  );
}

function TemplateHero({ hero, photos, storeAddress }: { hero: SiteSection; photos: SiteMedia[]; storeAddress?: SiteItem }) {
  return (
    <section id="inicio" className="pdh-template-hero pdh-container scroll-mt-28" aria-labelledby="home-title">
      <div className="pdh-hero-copy">
        {hero.kicker && <p className="pdh-hero-kicker">{hero.kicker}</p>}
        <h1 id="home-title">{hero.title}</h1>
        <p className="pdh-hero-body">{hero.body}</p>
        <div className="pdh-hero-actions">
          <Link href="#calendario" className="pdh-button-primary">Ver calendario <ArrowRight className="size-4" aria-hidden="true" /></Link>
          <Link href="/torneos" className="pdh-button-secondary">Inscribir mi mazo</Link>
        </div>
      </div>
      <HeroPhotography photos={photos} />
      <div className="pdh-hero-local">
        <MapPin className="size-4 shrink-0" aria-hidden="true" />
        <span>Valdivia</span>
        {storeAddress?.href && <a {...externalProps(storeAddress.href)}>{storeAddress.body || storeAddress.title}</a>}
        {storeAddress && !storeAddress.href && (storeAddress.body || storeAddress.title)}
      </div>
    </section>
  );
}

async function CalendarSection({ month, now }: { month: string; now: number }) {
  let events: EventOccurrence[] = [];
  let calendarError = "";
  try { events = await getCalendarMonth(month); }
  catch { calendarError = "No pudimos cargar las actividades. Inténtalo nuevamente en un momento."; }

  return (
      <section id="calendario" className="pdh-container scroll-mt-28 pb-6 pt-16 sm:pb-8 sm:pt-24" aria-labelledby="calendar-title">
        <div className="pdh-section-heading mb-8 max-w-3xl">
          <p className="pdh-kicker"><CalendarDays className="size-4" /> Agenda de la Posada</p>
          <h2 id="calendar-title" className="mt-4 text-balance text-4xl leading-none sm:text-5xl">Calendario de actividades</h2>
          <p className="mt-5 text-base leading-7 text-muted-foreground">Encuentra nuestros encuentros semanales y fechas especiales. Selecciona un día y descubre qué se viene en la Posada.</p>
        </div>
        {calendarError ? <div className="pdh-panel p-8" role="alert"><p>{calendarError}</p><Link className="pdh-button-primary mt-4" href={`/?mes=${month}#calendario`}>Volver a intentar</Link></div> : <EventCalendar key={month} month={month} events={events} initialNow={now} />}
      </section>
  );
}

function SinglesSection({ links }: { links: NonNullable<ReturnType<typeof moxfieldLinks>> }) {
  return (
    <section id="singles" className="pdh-container pdh-section scroll-mt-28" aria-labelledby="singles-title">
      <div className="pdh-section-heading mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="singles-title" className="text-balance text-4xl leading-none sm:text-5xl">Singles de Magic</h2>
          <p className="mt-3 text-muted-foreground">Explora la lista de cartas individuales de la Posada.</p>
        </div>
        <a href={links.deck} target="_blank" rel="noreferrer" className="pdh-button-secondary">Abrir en Moxfield <ExternalLink className="size-4" aria-hidden="true" /></a>
      </div>
      <div className="pdh-panel overflow-hidden">
        <iframe src={links.embed} title="Lista de Singles de Magic en Moxfield" className="block h-[min(72vh,48rem)] min-h-[420px] w-full border-0" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
      </div>
    </section>
  );
}

async function SocialSection({ section, items, media }: { section?: SiteSection; items: SiteItem[]; media: SiteMedia[] }) {
  if (!section) return null;
  const instagramPosts = await getInstagramPosts();
  return (
    <section id="redes" className="pdh-container scroll-mt-28 pb-12 pt-6 sm:pb-16 sm:pt-8" aria-labelledby="social-title">
      <div className="grid gap-5 lg:grid-cols-[0.75fr_1.25fr] lg:items-stretch">
        <div className="pdh-social-copy flex flex-col justify-between rounded-[1.4rem] bg-primary p-8 text-primary-foreground sm:p-10">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] opacity-70">
              <AtSign className="size-4" /> {section.kicker}
            </p>
            <h2 id="social-title" className="mt-5 text-balance text-4xl leading-none sm:text-5xl">{section.title}</h2>
            <p className="mt-5 text-sm leading-7 opacity-75">{section.body}</p>
          </div>
          <div className="mt-10 grid gap-3">
            {items.map((item) => {
              const Icon = iconForSocial(item);
              return (
                <a key={item.id} {...externalProps(item.href)} className="group flex items-center justify-between gap-4 rounded-xl border border-white/15 bg-white/10 px-4 py-3 font-bold transition hover:bg-white/15">
                  <span className="flex items-center gap-3"><Icon className="size-4" /> <span><span className="block text-sm">{item.title}</span><span className="block text-xs font-medium opacity-65">{item.body}</span></span></span>
                  <ExternalLink className="size-4 opacity-55 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </a>
              );
            })}
          </div>
        </div>

        {instagramPosts.length > 0 ? <InstagramFeed posts={instagramPosts} /> : media.length > 0 && (
          <div className={`grid gap-4 ${media.length === 1 ? "grid-cols-1" : "grid-cols-2 md:grid-cols-3"}`}>
            {media.map((item, index) => (
              <figure key={item.id} className={`group relative min-h-80 overflow-hidden rounded-[1.25rem] bg-muted ${media.length > 1 && index === media.length - 1 && media.length % 3 === 0 ? "col-span-2 md:col-span-1" : ""}`}>
                <Image src={item.image_url} alt={item.alt_text || item.caption || section.title} fill sizes="(max-width: 767px) 50vw, (max-width: 1279px) 33vw, 24vw" className="object-cover transition duration-500 group-hover:scale-[1.03]" />
                {item.caption && <><div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#180b20] to-transparent" /><figcaption className="absolute inset-x-0 bottom-0 p-4 text-sm font-bold text-white">{item.caption}</figcaption></>}
              </figure>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function AddressSection({ section, items }: { section?: SiteSection; items: SiteItem[] }) {
  if (!section) return null;
  return (
    <section id="direccion" className="pdh-address scroll-mt-28 border-y border-white/10 bg-[#1b1025] text-[#faf3fc]" aria-labelledby="address-title">
      <div className="pdh-container grid gap-8 py-10 lg:grid-cols-[1fr_0.9fr] lg:items-center lg:py-12">
        <div className="pdh-address-copy">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#f08ac3]"><MapPin className="size-4" /> {section.kicker}</p>
          <h2 id="address-title" className="mt-4 max-w-2xl text-balance text-4xl leading-none sm:text-5xl">{section.title}</h2>
          <p className="mt-5 max-w-xl text-base leading-7 text-white/62">{section.body}</p>
          <div className="mt-8 grid gap-3">
            {items.map((item) => (
              <a key={item.id} {...externalProps(item.href)} className="group flex max-w-xl items-center gap-4 rounded-xl border border-white/10 bg-white/[0.055] p-4 transition hover:bg-white/10">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#d64f9d]/15 text-[#f3a8d2]"><MapPin className="size-5" /></span>
                <span><span className="block font-bold">{item.title}</span><span className="mt-1 block text-sm text-white/60">{item.body}</span></span>
                <ArrowRight className="ml-auto size-4 shrink-0 text-white/40 transition group-hover:translate-x-1" />
              </a>
            ))}
          </div>
        </div>
        <div className="overflow-hidden rounded-[1.4rem] border border-white/10">
          <iframe
            src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3064.176446798218!2d-73.2425652240182!3d-39.82546147154078!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x9615ee659497088b%3A0xa10729fdd10c8e2b!2sAn%C3%ADbal%20Pinto%201843%2C%20Ofi%203%2C%205110986%20Valdivia%2C%20Los%20R%C3%ADos!5e0!3m2!1sen!2scl!4v1789159717021!5m2!1sen!2scl"
            title="Ubicación de La Posada del Hechicero: Aníbal Pinto 1843, Local 3, Valdivia"
            width="600"
            height="450"
            className="block h-[450px] w-full border-0"
            allowFullScreen
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      </div>
    </section>
  );
}

function HoursSection({ section, items }: { section?: SiteSection; items: SiteItem[] }) {
  if (!section) return null;
  return (
    <section id="horarios" className="pdh-section pdh-container scroll-mt-28" aria-labelledby="hours-title">
      <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
        <div>
          <p className="pdh-kicker"><Clock3 className="size-4" /> {section.kicker}</p>
          <h2 id="hours-title" className="mt-4 text-balance text-4xl leading-none sm:text-5xl">{section.title}</h2>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground">{section.body}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((item) => {
            const content = <><span className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary text-primary"><Clock3 className="size-5" /></span><span><span className="block font-bold">{item.title}</span><span className="mt-1 block text-sm leading-6 text-muted-foreground">{item.body}</span></span>{item.href && <ArrowRight className="ml-auto size-4 shrink-0 text-muted-foreground" />}</>;
            return item.href ? <a key={item.id} {...externalProps(item.href)} className="pdh-panel flex items-center gap-4 p-5 transition hover:-translate-y-0.5 hover:border-copper/40">{content}</a> : <div key={item.id} className="pdh-panel flex items-center gap-4 p-5">{content}</div>;
          })}
        </div>
      </div>
    </section>
  );
}

function GameRequestSection({ section, items, media }: { section?: SiteSection; items: SiteItem[]; media: SiteMedia[] }) {
  if (!section) return null;
  const action = items[0];
  return (
    <section id="buscar-juego" className="pdh-container scroll-mt-28 pb-16 sm:pb-24" aria-labelledby="game-request-title">
      <div className="pdh-game-panel relative overflow-hidden rounded-[1.5rem] bg-[linear-gradient(125deg,#4e2877_0%,#8f326d_100%)] p-8 text-white shadow-ember sm:p-12">
        {media[0] && <Image src={media[0].image_url} alt={media[0].alt_text || ""} fill sizes="100vw" className="object-cover opacity-20 mix-blend-luminosity" />}
        <div className="pdh-game-decoration absolute -right-24 -top-24 size-80 rounded-full border border-white/10" />
        <div className="pdh-game-decoration absolute -bottom-32 right-24 size-72 rounded-full bg-[#d64f9d]/25 blur-3xl" />
        <div className="relative grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#f3b4d7]"><Search className="size-4" /> {section.kicker}</p>
            <h2 id="game-request-title" className="mt-4 max-w-3xl text-balance text-4xl leading-none sm:text-5xl">{section.title}</h2>
            <p className="mt-5 max-w-2xl text-base leading-7 text-white/68">{section.body}</p>
            {action?.body && <p className="mt-3 max-w-2xl text-sm text-white/50">{action.body}</p>}
          </div>
          <a {...externalProps(action?.href ?? null)} className="pdh-game-link inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-bold text-[#4e2877] shadow-lg transition hover:-translate-y-0.5 hover:bg-[#fff7fb]">
            <MessageCircle className="size-4" /> {action?.title || "Contáctanos"}
          </a>
        </div>
      </div>
    </section>
  );
}

function ContactSection({ section }: { section?: SiteSection }) {
  if (!section) return null;
  return (
    <section id="contacto" className="scroll-mt-28 border-t border-foreground/10 bg-card/45" aria-labelledby="contact-title">
      <div className="pdh-container grid gap-10 py-16 lg:grid-cols-[0.72fr_1.28fr] lg:items-start lg:py-24">
        <div className="lg:sticky lg:top-32">
          <p className="pdh-kicker"><MessageCircle className="size-4" /> {section.kicker}</p>
          <h2 id="contact-title" className="mt-4 text-balance text-4xl leading-none sm:text-5xl">{section.title}</h2>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground">{contactSectionBody(section.body)}</p>
        </div>
        <ContactForm />
      </div>
    </section>
  );
}
