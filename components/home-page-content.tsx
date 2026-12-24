import { brand, brandCopy } from "@/lib/brand";
import { contactSectionBody } from "@/lib/contact";
import { getSiteAppearance } from "@/lib/data/site-appearance";
import { getInstagramPosts } from "@/lib/data/instagram";
import { InstagramFeed } from "@/components/instagram-feed";
import { HeroCarousel } from "@/components/hero-carousel";
import { GoogleReviews, HomeStorefront, UpcomingEvents } from "@/components/home-storefront";
import Image from "@/components/site-image";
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
  Sparkles,
} from "lucide-react";
import { Fragment, Suspense, type ReactNode } from "react";
import { PageLoadingSkeleton, SectionLoadingSkeleton } from "@/components/loading-skeletons";
import { ContactForm } from "@/components/contact-form";
import { EventCalendar } from "@/components/events/event-calendar";
import { chileDate, validMonth, type EventOccurrence } from "@/lib/events/calendar";
import { getUpcomingEvents } from "@/lib/data/store-showcase";
import { getCalendarMonth } from "@/lib/events/data";
import type { HomeSection } from "@/lib/site-appearance";
import {
  defaultHomeContent,
  getHomeContent,
  type SiteItem,
  type SiteMedia,
  type SiteSection,
  type SiteSectionKey,
} from "@/lib/data/site-content";

// H1 descriptivo para buscadores; el lema editable de la portada queda como subtítulo.
const homeHeading = "Tienda de juegos de mesa, Magic y Pokémon en Valdivia";

function externalProps(href: string | null) {
  return href ? { href, target: "_blank" as const, rel: "noreferrer" } : { href: "#contacto" };
}

function iconForSocial(item: Pick<SiteItem, "title" | "href">) {
  const value = `${item.title} ${item.href ?? ""}`.toLowerCase();
  if (value.includes("instagram")) return AtSign;
  if (value.includes("whatsapp")) return MessageCircle;
  return Globe2;
}

export function HomePageContent() {
  return <Suspense fallback={<PageLoadingSkeleton />}><HomeContentPage /></Suspense>;
}

async function HomeContentPage() {
  const [content, { activeTemplate, heroMode }] = await Promise.all([getHomeContent(), getSiteAppearance()]);
  const sections = new Map(content.sections.map((section) => [section.key, { ...section, title: brandCopy(section.title), kicker: brandCopy(section.kicker), body: brandCopy(section.body) }]));
  const fallbackHero = defaultHomeContent.sections.find((section) => section.key === "hero")!;
  const hero = sections.get("hero") ?? fallbackHero;

  const section = (key: SiteSectionKey) => sections.get(key);
  const items = (key: SiteSectionKey) => content.items.filter((item) => item.section_key === key).map(item => ({ ...item, body: item.item_type === "address" ? brand.address : brandCopy(item.body) }));
  const media = (key: SiteSectionKey) => content.media.filter((item) => item.section_key === key);
  const heroPhotos = media("hero");
  const photos = heroMode === "carousel" ? heroPhotos : heroPhotos.slice(0, 1);
  const address = section("address");
  const addressItems = items("address");
  const storeAddress = address && addressItems.find((item) => item.item_type === "address");

  return (
    <div className="pdh-home">
      {activeTemplate === "classic"
        ? <ClassicHero hero={hero} photos={photos} storeAddress={storeAddress} />
        : <TemplateHero hero={hero} photos={photos} storeAddress={storeAddress} />}
      <HomeStorefront />
      {section("social") && <Suspense fallback={<InstagramLoading />}><HomeInstagram items={items("social")} /></Suspense>}
    </div>
  );
}

function InstagramLoading() {
  return <section id="redes" className="pdh-container py-8" aria-label="Cargando Instagram">
    <div className="mb-4 h-7 w-48 rounded bg-muted motion-safe:animate-pulse" aria-hidden="true" />
    <div className="grid gap-3 sm:grid-cols-3" aria-hidden="true">{[0, 1, 2].map(index => <div key={index} className="h-36 rounded-xl bg-muted motion-safe:animate-pulse sm:h-64" />)}</div>
  </section>;
}

async function HomeInstagram({ items }: { items: SiteItem[] }) {
  const posts = (await getInstagramPosts()).slice(0, 3);
  const profile = items.find(item => /^https?:\/\/(?:www\.)?instagram\.com\//i.test(item.href ?? ""));
  return (
    <section id="redes" className="pdh-container scroll-mt-28 pb-10 pt-6" aria-labelledby="instagram-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="instagram-title" className="font-display text-2xl font-bold sm:text-3xl">Últimas publicaciones</h2>
          <p className="mt-1 text-sm text-muted-foreground">{profile?.body || brand.instagram}</p>
        </div>
        <a href={profile?.href || brand.instagramUrl} target="_blank" rel="noopener noreferrer" className="pdh-button-secondary"><AtSign className="size-4" aria-hidden="true" /> Ver Instagram <ExternalLink className="size-4" aria-hidden="true" /><span className="sr-only"> (abre en otra pestaña)</span></a>
      </div>
      {posts.length ? <InstagramFeed posts={posts} /> : <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">Consulta nuestras últimas publicaciones directamente en Instagram.</p>}
    </section>
  );
}
export async function StoreVisitContent() {
  const [content, { activeTemplate, orders }] = await Promise.all([getHomeContent(), getSiteAppearance()]);
  const sections = new Map(content.sections.map(section => [section.key, { ...section, title: brandCopy(section.title), kicker: brandCopy(section.kicker), body: brandCopy(section.body) }]));
  const items = (key: SiteSectionKey) => content.items.filter(item => item.section_key === key).map(item => ({ ...item, body: item.item_type === "address" ? brand.address : brandCopy(item.body) }));
  const media = content.media.filter(item => item.section_key === "social");
  const visit: Partial<Record<HomeSection, ReactNode>> = {
    address: <AddressSection section={sections.get("address")} items={items("address")} />,
    hours: <HoursSection section={sections.get("hours")} items={items("hours")} />,
    social: <Suspense fallback={<SectionLoadingSkeleton kind="social" id="redes" />}><SocialSection section={sections.get("social")} items={items("social")} media={media} /></Suspense>,
    contact: <ContactSection section={sections.get("contact")} />,
  };
  return <>{orders[activeTemplate].map(key => <Fragment key={key}>{visit[key]}</Fragment>)}<GoogleReviews /></>;
}

export function CalendarPageContent({ mes }: { mes?: string | string[] }) {
  // Use the same request-time snapshot as the previous embedded calendar.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const month = typeof mes === "string" && validMonth(mes) ? mes : chileDate(now).slice(0, 7);
  return <><Suspense key={month} fallback={<SectionLoadingSkeleton kind="calendar" id="calendario" />}><CalendarSection month={month} now={now} /></Suspense><Suspense fallback={<SectionLoadingSkeleton kind="events" id="proximos-torneos" />}><CalendarUpcoming /></Suspense></>;
}
async function CalendarUpcoming() {
  return <UpcomingEvents events={await getUpcomingEvents().catch(() => [])} />;
}

function HeroPhotography({ photos, background = false }: { photos: SiteMedia[]; background?: boolean }) {
  if (photos.length === 0) return null;
  const sizes = background ? "(max-width: 1280px) 100vw, 1280px" : "(min-width: 1280px) 1160px, 100vw";
  if (photos.length > 1) {
    return <HeroCarousel key={photos.map(photo => photo.id).join(",")} background={background} sizes={sizes}
      photos={photos.map(({ id, image_url, alt_text, caption }) => ({ id, image_url, alt_text, caption }))} />;
  }

  const [photo] = photos;
  const image = <Image src={photo.image_url} alt={photo.alt_text || (background ? "Posada del Hechicero" : "")}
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
        <div className="pdh-art pdh-home-hero relative min-h-[600px] overflow-hidden rounded-xl shadow-ember sm:min-h-[640px]">
          <HeroPhotography photos={photos} background />
          <div className="pointer-events-none absolute inset-0 pdh-hero-overlay" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_78%_22%,rgba(122,75,175,.22),transparent_30rem)]" />

          <div className={`relative z-10 flex min-h-[600px] max-w-3xl flex-col justify-between p-6 sm:min-h-[640px] sm:p-12 lg:p-14 ${photos.length > 1 ? "pb-24 sm:pb-24 lg:pb-24" : ""}`}>
            <div className="flex items-start justify-between gap-5">
              <Image
                src="/images/logo.png"
                alt={brand.name}
                width={720}
                height={647}
                className="h-32 w-auto object-contain drop-shadow-[0_0_18px_rgba(176,110,255,.4)] sm:h-40"
              />
              <div className="hidden w-fit items-center gap-2 rounded-full border border-white/15 bg-brand-night/80 px-4 py-2 text-xs font-bold uppercase tracking-[0.16em] text-white backdrop-blur sm:inline-flex">
                <MapPin className="size-3.5 text-brand-gold" />
                Valdivia
              </div>
            </div>

            <div className="py-10 sm:py-7">
              <p className="pdh-kicker mb-5">
                <Sparkles className="size-4" /> {hero.kicker}
              </p>
              <h1 id="home-title" className="mb-3 text-sm font-bold uppercase tracking-[0.14em] text-brand-gold">
                {homeHeading}
              </h1>
              <p className="pdh-display-xl max-w-2xl">
                {hero.title}
              </p>
              <p className="mt-6 max-w-xl text-balance text-base leading-7 text-brand-parchment sm:text-lg">
                {hero.body}
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="#tienda" className="pdh-button-offer">
                  Explorar productos <ArrowRight className="size-4" />
                </Link>
                <Link href="/calendario" className="pdh-button-secondary">
                  Ver calendario
                </Link>
              </div>
            </div>

            <div className="grid max-w-2xl grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              {[
                ["Juegos", "Para todos los gustos"],
                ["Comunidad", "Mesas y eventos"],
                ...(storeAddress ? [[storeAddress.title, storeAddress.body]] : []),
              ].map(([title, detail]) => (
                <div key={title} className="rounded-xl border border-white/25 bg-brand-night/90 p-3 backdrop-blur-sm">
                  <p className="font-bold text-white">{title}</p>
                  <p className="mt-0.5 text-xs text-white/90">{detail}</p>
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
        <h1 id="home-title" className="pdh-hero-kicker">{homeHeading}</h1>
        <p className="pdh-hero-title">{hero.title}</p>
        <p className="pdh-hero-body">{hero.body}</p>
        <div className="pdh-hero-actions">
          <Link href="#tienda" className="pdh-button-offer">Explorar productos <ArrowRight className="size-4" aria-hidden="true" /></Link>
          <Link href="/calendario" className="pdh-button-secondary">Ver calendario</Link>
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
      <section id="calendario" className="pdh-container scroll-mt-28 pb-6 pt-16 sm:pb-8 sm:pt-16" aria-labelledby="calendar-title">
        <div className="pdh-section-heading mb-8 max-w-3xl">
          <p className="pdh-kicker"><CalendarDays className="size-4" /> Agenda de la Posada</p>
          <h1 id="calendar-title" className="mt-4 pdh-display-lg">Calendario de actividades</h1>
          <p className="mt-5 text-base leading-7 text-muted-foreground">Encuentra nuestros encuentros semanales y fechas especiales. Selecciona un día y descubre qué se viene en la Posada.</p>
        </div>
        {calendarError ? <div className="pdh-panel p-8" role="alert"><p>{calendarError}</p><Link className="pdh-button-primary mt-4" href={`/calendario?mes=${month}#calendario`}>Volver a intentar</Link></div> : <EventCalendar key={month} month={month} events={events} initialNow={now} />}
      </section>
  );
}

function SocialSection({ section, items, media }: { section?: SiteSection; items: SiteItem[]; media: SiteMedia[] }) {
  if (!section) return null;
  const instagram = items.find(item => /^https?:\/\/(?:www\.)?instagram\.com\//i.test(item.href ?? ""));
  const facebookUrl = "https://www.facebook.com/profile.php?id=61582779470656";
  const facebook = items.find(item => item.href === facebookUrl);
  const links = [
    instagram ?? {
      id: "instagram-profile", title: "Instagram", body: "@posada.delhechicero",
      href: process.env.NEXT_PUBLIC_INSTAGRAM_URL ?? "https://www.instagram.com/posada.delhechicero/",
    },
    facebook ?? {
      id: "facebook-profile", title: "Facebook", body: "Posada del Hechicero",
      href: facebookUrl,
    },
    ...items.filter(item => item !== instagram && item.href !== facebookUrl),
  ];
  return (
    <section id="redes" className="pdh-container scroll-mt-28 pb-12 pt-6 sm:pb-16 sm:pt-8" aria-labelledby="social-title">
      <div className={`grid gap-5 lg:items-stretch ${media.length ? "lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)]" : ""}`}>
        <div className="pdh-social-copy pdh-art flex flex-col justify-between rounded-xl bg-brand-purple p-6 text-brand-parchment sm:p-10">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-parchment">
              <AtSign className="size-4" /> {section.kicker}
            </p>
            <h2 id="social-title" className="mt-5 pdh-display-lg pdh-with-rule">{section.title}</h2>
            <p className="mt-5 text-sm leading-7 text-brand-parchment">{section.body}</p>
          </div>
          <div className="mt-10 grid gap-3">
            {links.map((item) => {
              const Icon = iconForSocial(item);
              return (
                <a key={item.id} {...externalProps(item.href)} className="group flex items-center justify-between gap-4 rounded-lg border border-brand-lavender/80 bg-brand-night/70 px-4 py-3 font-bold text-brand-parchment transition hover:bg-brand-night">
                  <span className="flex items-center gap-3"><Icon className="size-4" /> <span><span className="block text-sm">{item.title}</span><span className="block text-xs font-medium text-brand-parchment">{item.body}</span></span></span>
                  <ExternalLink className="size-4 opacity-55 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </a>
              );
            })}
          </div>
        </div>

        {media.length > 0 && (
          <div className={`grid gap-4 ${media.length === 1 ? "grid-cols-1" : media.length === 2 ? "grid-cols-2" : "grid-cols-2 md:grid-cols-3"}`}>
            {media.map((item, index) => (
              <figure key={item.id} className={`group relative min-h-80 overflow-hidden rounded-[1.25rem] bg-muted ${media.length > 1 && index === media.length - 1 && media.length % 3 === 0 ? "col-span-2 md:col-span-1" : ""}`}>
                <Image src={item.image_url} alt={item.alt_text || item.caption || section.title} fill sizes="(max-width: 767px) 50vw, (max-width: 1279px) 33vw, 24vw" className="object-cover transition duration-500 group-hover:scale-[1.03]" />
                {item.caption && <><div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-brand-night to-transparent" /><figcaption className="absolute inset-x-0 bottom-0 p-4 text-sm font-bold text-white">{item.caption}</figcaption></>}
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
    <section id="direccion" className="pdh-address scroll-mt-28 border-y border-border bg-card text-foreground" aria-labelledby="address-title">
      <div className="pdh-container grid gap-8 py-10 lg:grid-cols-[1fr_0.9fr] lg:items-center lg:py-12">
        <div className="pdh-address-copy pdh-heading-rule">
          <p className="pdh-kicker"><MapPin className="size-4" /> {section.kicker}</p>
          <h2 id="address-title" className="mt-4 max-w-2xl pdh-display-lg">{section.title}</h2>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground">{section.body}</p>
          <div className="mt-8 grid gap-3">
            {items.map((item) => (
              <a key={item.id} {...externalProps(item.href)} className="group flex max-w-xl items-center gap-4 rounded-xl border border-input bg-secondary p-4 text-foreground transition hover:border-ornament">
                <span className="grid size-11 shrink-0 place-items-center rounded-md bg-card text-ornament"><MapPin className="size-5" /></span>
                <span><span className="block font-bold">{item.title}</span><span className="mt-1 block text-sm text-muted-foreground">{item.body}</span></span>
                <ArrowRight className="ml-auto size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-1" />
              </a>
            ))}
          </div>
        </div>
        <div className="overflow-hidden rounded-xl border border-border">
          <iframe
            src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3064.176446798218!2d-73.2425652240182!3d-39.82546147154078!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x9615ee659497088b%3A0xa10729fdd10c8e2b!2sAn%C3%ADbal%20Pinto%201843%2C%20Ofi%203%2C%205110986%20Valdivia%2C%20Los%20R%C3%ADos!5e0!3m2!1sen!2scl!4v1789159717021!5m2!1sen!2scl"
            title="Ubicación de Posada del Hechicero: Aníbal Pinto 1843, Local 3, Valdivia"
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
  const schedule = items.length === 0 || items.every(item => item.title === "Horario actualizado" || item.body === "Consulta el horario de hoy en nuestro Instagram.")
    ? brand.schedule.map((item, index) => ({ ...item, id: String(index), href: null })) : items;
  return (
    <section id="horarios" className="pdh-section pdh-container scroll-mt-28" aria-labelledby="hours-title">
      <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
        <div className="pdh-heading-rule">
          <p className="pdh-kicker"><Clock3 className="size-4" /> {section.kicker}</p>
          <h2 id="hours-title" className="mt-4 pdh-display-lg">{section.title}</h2>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground">{section.body}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {schedule.map((item) => {
            const content = <><span className="grid size-11 shrink-0 place-items-center rounded-md bg-secondary text-ornament"><Clock3 className="size-5" /></span><span><span className="block font-bold">{item.title}</span><span className="mt-1 block text-sm leading-6 text-muted-foreground">{item.body}</span></span>{item.href && <ArrowRight className="ml-auto size-4 shrink-0 text-muted-foreground" />}</>;
            return item.href ? <a key={item.id} {...externalProps(item.href)} className="pdh-panel flex items-center gap-4 p-5 transition hover:-translate-y-0.5 hover:border-copper/40">{content}</a> : <div key={item.id} className="pdh-panel flex items-center gap-4 p-5">{content}</div>;
          })}
        </div>
      </div>
    </section>
  );
}

function ContactSection({ section }: { section?: SiteSection }) {
  if (!section) return null;
  return (
    <section id="contacto" className="scroll-mt-28 border-t border-foreground/10 bg-card/45" aria-labelledby="contact-title">
      <div className="pdh-container grid gap-10 py-16 lg:grid-cols-[0.72fr_1.28fr] lg:items-start">
        <div className="pdh-heading-rule lg:sticky lg:top-32">
          <p className="pdh-kicker"><MessageCircle className="size-4" /> {section.kicker}</p>
          <h2 id="contact-title" className="mt-4 pdh-display-lg">{section.title}</h2>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground">{contactSectionBody(section.body)}</p>
          <a className="mt-4 inline-block break-all text-sm font-semibold hover:underline" href={`mailto:${brand.email}`}>{brand.email}</a>
        </div>
        <ContactForm />
      </div>
    </section>
  );
}
